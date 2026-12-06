import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import aiInterviewRouter from "../routes/aiInterview.routes.js";
import legacyInterviewRouter from "../routes/interview.route.js";
import AIInterview from "../models/aiInterview.model.js";
import Company from "../models/company.model.js";
import Interview from "../models/interview.model.js";
import InterviewInvitation from "../models/interviewInvitation.model.js";
import InterviewReport from "../models/interviewReport.model.js";
import InterviewSession from "../models/interviewSession.model.js";

test("interview routes enforce invitation and record ownership", async (t) => {
  const sessionId = "000000000000000000000001";
  const invitationId = "000000000000000000000002";
  const companyId = "000000000000000000000003";
  const otherInvitationId = "000000000000000000000004";
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "local-interview-authorization-test";
  t.after(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });

  t.mock.method(InterviewInvitation, "findOne", async ({ invitationToken }) => {
    if (invitationToken === "candidate-a") {
      return { _id: invitationId, interviewId: "interview-a", candidateEmail: "a@example.test" };
    }
    if (invitationToken === "candidate-b") return { _id: otherInvitationId };
    return null;
  });
  t.mock.method(AIInterview, "findById", () => ({
    select: async () => ({ title: "Interview A", status: "Published", maxAttempts: 1 }),
  }));
  t.mock.method(InterviewSession, "exists", async (filter) =>
    filter._id === sessionId && filter.invitationId === invitationId);
  t.mock.method(InterviewReport, "exists", async () => ({ _id: "report-a" }));
  t.mock.method(Company, "findById", async () => ({ _id: companyId }));
  const legacyLookup = t.mock.method(Interview, "findOne", async () => null);

  const app = express();
  app.use(express.json());
  app.use("/ai", aiInterviewRouter);
  app.use("/legacy", legacyInterviewRouter);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => new Promise((resolve, reject) => server.close((err) => err ? reject(err) : resolve())));
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = (path, token, body) => fetch(base + path, {
    method: body ? "POST" : "GET",
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(body && { "Content-Type": "application/json" }),
    },
    body: body && JSON.stringify(body),
  });

  assert.equal((await request("/ai/candidate/dashboard?email=a@example.test")).status, 401);
  const dashboard = await request("/ai/candidate/dashboard", "candidate-a");
  assert.equal(dashboard.status, 200);
  const { interviews } = await dashboard.json();
  assert.deepEqual(interviews.map(({ _id }) => _id), [invitationId]);

  const statusPath = `/ai/session/${sessionId}/report-status`;
  assert.equal((await request(statusPath)).status, 401);
  assert.equal((await request(statusPath, "candidate-b")).status, 404);
  assert.deepEqual(await (await request(statusPath, "candidate-a")).json(), { success: true, ready: true });

  for (const action of ["first-question", "next-question", "turn", "response", "event", "end"]) {
    const path = `/ai/session/${action}`;
    assert.equal((await request(path, undefined, { sessionId })).status, 401);
    assert.equal((await request(path, "candidate-b", { sessionId })).status, 404);
  }

  const companyToken = jwt.sign({ companyId }, process.env.JWT_SECRET);
  assert.equal((await request(`/legacy/report/${sessionId}`, companyToken)).status, 404);
  assert.equal((await request("/legacy/submit-answer", companyToken, { interviewId: sessionId })).status, 404);
  assert.equal((await request("/legacy/finish", companyToken, { interviewId: sessionId })).status, 404);
  assert.deepEqual(legacyLookup.mock.calls.map(({ arguments: args }) => args), [
    [{ _id: sessionId, userId: companyId }],
    [{ _id: sessionId, userId: companyId }],
    [{ _id: sessionId, userId: companyId }],
  ]);
});
