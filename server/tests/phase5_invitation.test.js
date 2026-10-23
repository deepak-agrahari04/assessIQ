import dotenv from "dotenv";
dotenv.config();
if (!process.env.MONGODB_URL) {
  dotenv.config({ path: "server/.env" });
}

process.env.NODE_ENV = "test";

import dns from "node:dns";
dns.setServers(["1.1.1.1", "8.8.8.8"]);

import crypto from "crypto";
import mongoose from "mongoose";
import express from "express";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";
import assessmentRouter from "../routes/assessment.routes.js";
import Company from "../models/company.model.js";
import Assessment from "../models/assessment.model.js";
import AssessmentSet from "../models/assessmentSet.model.js";
import Question from "../models/question.model.js";
import Invitation from "../models/invitation.model.js";
import { parseCandidateCSV } from "../controllers/invitation.controller.js";
import { emailDispatchLog } from "../services/email.service.js";

async function runPhase5Tests() {
  console.log("==========================================");
  console.log("   RUNNING PHASE 5 INVITATION & SETS TESTS");
  console.log("==========================================");

  let passed = 0;
  let failed = 0;

  function assert(cond, msg) {
    if (cond) {
      console.log(`[PASS] ${msg}`);
      passed++;
    } else {
      console.error(`[FAIL] ${msg}`);
      failed++;
    }
  }

  await mongoose.connect(process.env.MONGODB_URL);

  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use("/api/assessment", assessmentRouter);

  const server = app.listen(0);
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const timestamp = Date.now();

  // Company A
  const testCompanyA = await Company.create({
    name: "Enterprise Alpha Corp",
    email: `alpha_inv_${timestamp}@test.com`,
    walletBalance: 500,
  });

  // Company B (for multi-tenant isolation)
  const testCompanyB = await Company.create({
    name: "Enterprise Beta Corp",
    email: `beta_inv_${timestamp}@test.com`,
    walletBalance: 500,
  });

  const tokenA = jwt.sign(
    { companyId: testCompanyA._id, email: testCompanyA.email },
    process.env.JWT_SECRET || "fallbackSuperSecretKey123",
    { expiresIn: "1h" }
  );

  const tokenB = jwt.sign(
    { companyId: testCompanyB._id, email: testCompanyB.email },
    process.env.JWT_SECRET || "fallbackSuperSecretKey123",
    { expiresIn: "1h" }
  );

  const authHeaderA = {
    Cookie: `token=${tokenA}`,
    "Content-Type": "application/json",
  };

  const authHeaderB = {
    Cookie: `token=${tokenB}`,
    "Content-Type": "application/json",
  };

  let draftAssessmentId = null;
  let publishedAssessmentId = null;

  try {
    // ----------------------------------------------------
    // TEST 1: CSV Candidate Parsing Utility
    // ----------------------------------------------------
    const sampleCsv = `Name,Email,CGPA,Branch,GradYear,Backlogs,Set
John Doe,john.doe@example.com,8.5,Computer Science,2026,0,Set A
Jane Smith,jane.smith@example.com,9.1,Information Technology,2025,0,Set B
Invalid Row Without Email,invalid,7.0,ECE,2026,1,
Bob Vance,bob.vance@example.com,7.4,Mechanical,2026,0,
`;
    const parsedCandidates = parseCandidateCSV(sampleCsv);
    assert(parsedCandidates.length === 3, "TEST 1: CSV Parser extracts exactly 3 valid candidates, ignoring invalid row");
    assert(parsedCandidates[0].email === "john.doe@example.com", "TEST 1b: Email lowercased and extracted properly");
    assert(parsedCandidates[0].cgpa === 8.5 && parsedCandidates[0].gradYear === 2026, "TEST 1c: Numeric CGPA and GradYear correctly parsed");
    assert(parsedCandidates[1].assignedSet === "Set B", "TEST 1d: Explicit set assignment correctly extracted");

    // ----------------------------------------------------
    // Create Draft Assessment & Published Assessment for Testing
    // ----------------------------------------------------
    const draft = await Assessment.create({
      companyId: testCompanyA._id,
      title: "Draft Screening Assessment",
      jobRole: "Backend Engineer",
      status: "Draft",
      totalDurationMinutes: 60,
      totalMarks: 50,
      candidateCount: 0,
    });
    draftAssessmentId = draft._id;

    const published = await Assessment.create({
      companyId: testCompanyA._id,
      title: "Campus Hiring 2026 Assessment",
      jobRole: "Software Development Engineer",
      status: "Published",
      totalDurationMinutes: 90,
      totalMarks: 100,
      candidateCount: 0,
      sections: [
        { name: "Aptitude & Technical MCQs", durationMinutes: 30, answerType: "MCQ", order: 0 },
        { name: "Core Coding Challenges", durationMinutes: 60, answerType: "Coding", order: 1 },
      ],
      availabilityWindow: {
        startTime: new Date(),
        endTime: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });
    publishedAssessmentId = published._id;

    // ----------------------------------------------------
    // TEST 2: Rejection of Invitations for Draft Assessment
    // ----------------------------------------------------
    const draftInviteRes = await fetch(`${baseUrl}/api/assessment/${draftAssessmentId}/invite`, {
      method: "POST",
      headers: authHeaderA,
      body: JSON.stringify({
        email: "candidate.draft@example.com",
        name: "Draft Candidate",
      }),
    });
    const draftInviteJson = await draftInviteRes.json();
    assert(
      draftInviteRes.status === 400 && draftInviteJson.success === false,
      "TEST 2: Cannot invite candidates to an unpublished Draft assessment (HTTP 400)"
    );

    // ----------------------------------------------------
    // TEST 3: Configure Assessment Sets (Set A, Set B, Set C)
    // ----------------------------------------------------
    const setsPayload = {
      sets: [
        { setIdentifier: "Set A", sectionQuestionMapping: [] },
        { setIdentifier: "Set B", sectionQuestionMapping: [] },
        { setIdentifier: "Set C", sectionQuestionMapping: [] },
      ],
    };
    const setRes = await fetch(`${baseUrl}/api/assessment/${publishedAssessmentId}/sets`, {
      method: "POST",
      headers: authHeaderA,
      body: JSON.stringify(setsPayload),
    });
    const setJson = await setRes.json();
    assert(setRes.status === 200 && setJson.sets?.length === 3, "TEST 3: Successfully configured Set A, Set B, and Set C");

    const getSetsRes = await fetch(`${baseUrl}/api/assessment/${publishedAssessmentId}/sets`, {
      method: "GET",
      headers: authHeaderA,
    });
    const getSetsJson = await getSetsRes.json();
    assert(getSetsRes.status === 200 && getSetsJson.sets?.length === 3, "TEST 3b: Retrieved 3 configured assessment sets");

    // ----------------------------------------------------
    // TEST 4: Invite Candidate Batch with Round-Robin Sets
    // ----------------------------------------------------
    emailDispatchLog.length = 0; // Clear test log
    const candidatesBatch = [
      { email: "alice.cooper@example.com", name: "Alice Cooper", cgpa: 8.9, branch: "CSE", gradYear: 2026 },
      { email: "bob.ross@example.com", name: "Bob Ross", cgpa: 7.8, branch: "ECE", gradYear: 2026 },
      { email: "charlie.brown@example.com", name: "Charlie Brown", cgpa: 9.2, branch: "IT", gradYear: 2025 },
      { email: "diana.prince@example.com", name: "Diana Prince", cgpa: 8.5, branch: "MECH", gradYear: 2026 },
    ];

    const batchRes = await fetch(`${baseUrl}/api/assessment/${publishedAssessmentId}/invite`, {
      method: "POST",
      headers: authHeaderA,
      body: JSON.stringify({ candidates: candidatesBatch }),
    });
    const batchJson = await batchRes.json();

    assert(batchRes.status === 200 && batchJson.invitedCount === 4, "TEST 4: Successfully invited batch of 4 candidates");

    // Verify round-robin set assignment across Set A, Set B, Set C
    assert(batchJson.invitations[0].assignedSet === "Set A", "TEST 4b: Candidate 1 assigned Set A");
    assert(batchJson.invitations[1].assignedSet === "Set B", "TEST 4c: Candidate 2 assigned Set B");
    assert(batchJson.invitations[2].assignedSet === "Set C", "TEST 4d: Candidate 3 assigned Set C");
    assert(batchJson.invitations[3].assignedSet === "Set A", "TEST 4e: Candidate 4 wraps round-robin back to Set A");

    // ----------------------------------------------------
    // TEST 5: Cryptographic Access Code Format & Hashed Storage
    // ----------------------------------------------------
    const firstInvite = batchJson.invitations[0];
    assert(
      /^IQ-[0-9A-F]{8}$/.test(firstInvite.accessCode),
      `TEST 5: Generated access code matches format 'IQ-XXXXXXXX': ${firstInvite.accessCode}`
    );

    // Directly inspect database document in MongoDB
    const dbInvitation = await Invitation.findById(firstInvite._id);
    const expectedHash = crypto.createHash("sha256").update(firstInvite.accessCode).digest("hex");
    assert(
      dbInvitation.accessCodeHash === expectedHash,
      "TEST 5b: SHA-256 hash in MongoDB matches the hash of returned plaintext code"
    );
    assert(
      dbInvitation.toObject().accessCode === undefined,
      "TEST 5c: Plaintext access code is NEVER persisted in MongoDB document"
    );

    // ----------------------------------------------------
    // TEST 6: Email Dispatch Logging & Content Verification
    // ----------------------------------------------------
    assert(emailDispatchLog.length === 4, "TEST 6: Email dispatcher dispatched exactly 4 invitation emails");
    const sentEmailAlice = emailDispatchLog.find((e) => e.to === "alice.cooper@example.com");
    assert(
      sentEmailAlice !== undefined &&
      sentEmailAlice.accessCode === firstInvite.accessCode &&
      sentEmailAlice.companyName === "Enterprise Alpha Corp" &&
      sentEmailAlice.assessmentTitle === "Campus Hiring 2026 Assessment",
      "TEST 6b: Email includes recipient, access code, company name, and assessment title"
    );

    // ----------------------------------------------------
    // TEST 7: Duplicate Candidate Invitation Rejection
    // ----------------------------------------------------
    const duplicateRes = await fetch(`${baseUrl}/api/assessment/${publishedAssessmentId}/invite`, {
      method: "POST",
      headers: authHeaderA,
      body: JSON.stringify({
        candidates: [
          { email: "alice.cooper@example.com", name: "Alice Duplicate" },
          { email: "evan.wright@example.com", name: "Evan Wright" },
        ],
      }),
    });
    const duplicateJson = await duplicateRes.json();
    assert(
      duplicateRes.status === 200 &&
      duplicateJson.invitedCount === 1 &&
      duplicateJson.skippedCount === 1,
      "TEST 7: Rejects duplicate candidate for same assessment while permitting new candidate"
    );
    assert(
      duplicateJson.skipped[0].email === "alice.cooper@example.com",
      "TEST 7b: Skipped record explicitly flags the duplicate email"
    );

    // ----------------------------------------------------
    // TEST 8: Fetch Invitations List & Security Redaction
    // ----------------------------------------------------
    const listRes = await fetch(`${baseUrl}/api/assessment/${publishedAssessmentId}/invitations`, {
      method: "GET",
      headers: authHeaderA,
    });
    const listJson = await listRes.json();
    assert(listRes.status === 200 && listJson.total === 5, "TEST 8: Lists all 5 active candidate invitations");
    assert(
      listJson.invitations.every((inv) => inv.accessCodeHash === undefined),
      "TEST 8b: accessCodeHash is strictly stripped/redacted from all returned invitation records"
    );

    // ----------------------------------------------------
    // TEST 9: Resend Invitation with Fresh Access Code
    // ----------------------------------------------------
    const targetInvId = firstInvite._id;
    const oldCode = firstInvite.accessCode;

    const resendRes = await fetch(
      `${baseUrl}/api/assessment/${publishedAssessmentId}/invitations/${targetInvId}/resend`,
      {
        method: "POST",
        headers: authHeaderA,
      }
    );
    const resendJson = await resendRes.json();
    assert(resendRes.status === 200 && resendJson.success === true, "TEST 9: Resend endpoint returns success");
    assert(
      resendJson.accessCode !== oldCode,
      `TEST 9b: Freshly regenerated code (${resendJson.accessCode}) differs from old code (${oldCode})`
    );

    const updatedDbInv = await Invitation.findById(targetInvId);
    const newExpectedHash = crypto.createHash("sha256").update(resendJson.accessCode).digest("hex");
    assert(
      updatedDbInv.accessCodeHash === newExpectedHash,
      "TEST 9c: Database accessCodeHash updated to match new code"
    );

    // ----------------------------------------------------
    // TEST 10: Revoke Invitation
    // ----------------------------------------------------
    const revokeRes = await fetch(
      `${baseUrl}/api/assessment/${publishedAssessmentId}/invitations/${targetInvId}/revoke`,
      {
        method: "PATCH",
        headers: authHeaderA,
      }
    );
    const revokeJson = await revokeRes.json();
    assert(revokeRes.status === 200 && revokeJson.invitation.status === "Revoked", "TEST 10: Revoked invitation status set to 'Revoked'");

    const revokedDb = await Invitation.findById(targetInvId);
    assert(revokedDb.status === "Revoked", "TEST 10b: MongoDB record persists 'Revoked' status");

    // ----------------------------------------------------
    // TEST 11: Multi-Tenant Authorization Isolation
    // ----------------------------------------------------
    // Company B attempts to access Company A's invitations
    const crossTenantGet = await fetch(
      `${baseUrl}/api/assessment/${publishedAssessmentId}/invitations`,
      {
        method: "GET",
        headers: authHeaderB,
      }
    );
    assert(crossTenantGet.status === 404, "TEST 11: Company B cannot view Company A's invitations (HTTP 404)");

    // Company B attempts to invite candidates to Company A's assessment
    const crossTenantInvite = await fetch(
      `${baseUrl}/api/assessment/${publishedAssessmentId}/invite`,
      {
        method: "POST",
        headers: authHeaderB,
        body: JSON.stringify({ email: "hacker@test.com" }),
      }
    );
    assert(crossTenantInvite.status === 404, "TEST 11b: Company B cannot invite candidates to Company A's assessment (HTTP 404)");

    // Company B attempts to revoke Company A's invitation
    const crossTenantRevoke = await fetch(
      `${baseUrl}/api/assessment/${publishedAssessmentId}/invitations/${targetInvId}/revoke`,
      {
        method: "PATCH",
        headers: authHeaderB,
      }
    );
    assert(crossTenantRevoke.status === 404, "TEST 11c: Company B cannot revoke Company A's invitation (HTTP 404)");

    // ----------------------------------------------------
    // TEST 12: Assessment candidateCount Tracking
    // ----------------------------------------------------
    const finalAssessment = await Assessment.findById(publishedAssessmentId);
    assert(
      finalAssessment.candidateCount === 5,
      `TEST 12: Assessment candidateCount incremented accurately to 5 (actual: ${finalAssessment.candidateCount})`
    );

  } catch (err) {
    console.error("Test execution exception:", err);
    failed++;
  } finally {
    // Cleanup created test records
    await Invitation.deleteMany({ assessmentId: { $in: [draftAssessmentId, publishedAssessmentId] } });
    await AssessmentSet.deleteMany({ assessmentId: { $in: [draftAssessmentId, publishedAssessmentId] } });
    await Assessment.deleteMany({ _id: { $in: [draftAssessmentId, publishedAssessmentId] } });
    await Company.deleteMany({ _id: { $in: [testCompanyA._id, testCompanyB._id] } });

    server.close();
    await mongoose.disconnect();

    console.log("==========================================");
    console.log(`PHASE 5 TEST RESULTS: ${passed} Passed, ${failed} Failed`);
    console.log("==========================================");

    process.exit(failed > 0 ? 1 : 0);
  }
}

runPhase5Tests();
