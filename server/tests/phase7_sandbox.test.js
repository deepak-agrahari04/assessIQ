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
import candidateRouter from "../routes/candidate.routes.js";
import Company from "../models/company.model.js";
import Assessment from "../models/assessment.model.js";
import Question from "../models/question.model.js";
import Invitation from "../models/invitation.model.js";
import AssessmentAttempt from "../models/assessmentAttempt.model.js";

async function runPhase7Tests() {
  console.log("==========================================");
  console.log("   RUNNING PHASE 7 SANDBOX & SCORING TESTS");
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
  app.use("/api/candidate", candidateRouter);

  const server = app.listen(0);
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const timestamp = Date.now();

  let testCompany = null;
  let publishedAssessment = null;
  let mcqQ1 = null;
  let mcqQ2 = null;
  let codingQ = null;
  let validInvitation = null;
  let candidateToken = null;
  let attemptId = null;

  const rawAccessCode = `IQ-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

  try {
    // ----------------------------------------------------
    // Fixtures Setup: Company, Assessment, Questions
    // ----------------------------------------------------
    testCompany = await Company.create({
      name: "Acme Tech Innovations",
      email: `acme_p7_${timestamp}@test.com`,
      walletBalance: 1000,
    });

    publishedAssessment = await Assessment.create({
      companyId: testCompany._id,
      title: "Full Stack Engineer Evaluation",
      jobRole: "Full Stack Developer",
      status: "Published",
      totalDurationMinutes: 60,
      totalMarks: 35,
      sections: [
        {
          name: "Section 1 - MCQs",
          durationMinutes: 20,
          answerType: "MCQ",
          order: 0,
        },
        {
          name: "Section 2 - Coding",
          durationMinutes: 40,
          answerType: "Coding",
          order: 1,
        },
      ],
      availabilityWindow: {
        startTime: new Date(Date.now() - 10000),
        endTime: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    // MCQ 1: Marks = 5, Correct = 2, Negative = 1
    mcqQ1 = await Question.create({
      assessmentId: publishedAssessment._id,
      sectionId: publishedAssessment.sections[0]._id,
      type: "MCQ",
      title: "Data Types",
      statement: "What is typeof NaN in JavaScript?",
      marks: 5,
      mcqData: {
        options: ["undefined", "NaN", "number", "object"],
        correctOptionIndex: 2, // 'number'
        negativeMarks: 1,
      },
    });

    // MCQ 2: Marks = 10, Correct = 0, Negative = 2
    mcqQ2 = await Question.create({
      assessmentId: publishedAssessment._id,
      sectionId: publishedAssessment.sections[0]._id,
      type: "MCQ",
      title: "HTTP Status",
      statement: "Which status indicates success?",
      marks: 10,
      mcqData: {
        options: ["200", "404", "500", "301"],
        correctOptionIndex: 0, // '200'
        negativeMarks: 2,
      },
    });

    // Coding Question: Marks = 20, 2 hidden test cases
    codingQ = await Question.create({
      assessmentId: publishedAssessment._id,
      sectionId: publishedAssessment.sections[1]._id,
      type: "Coding",
      title: "Sum of Array",
      statement: "Calculate the sum of all elements.",
      marks: 20,
      codingData: {
        sampleCases: [{ input: "1 2 3", output: "6" }],
        visibleCases: [{ input: "5 5", output: "10" }],
        hiddenTestCases: [
          { input: "10 20 30", output: "60" },
          { input: "-1 1", output: "0" },
        ],
        timeLimitSeconds: 2,
        memoryLimitMB: 256,
        allowedLanguages: ["python", "javascript"],
      },
    });

    // Invitation
    validInvitation = await Invitation.create({
      assessmentId: publishedAssessment._id,
      candidateEmail: `candidate_p7_${timestamp}@test.com`,
      candidateName: "John Coder",
      assignedSet: "Set A",
      accessCodeHash: crypto.createHash("sha256").update(rawAccessCode).digest("hex"),
      status: "Invited",
      expiresAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
    });

    // ----------------------------------------------------
    // Step 1: Verify Code & Start Attempt
    // ----------------------------------------------------
    const verifyRes = await fetch(`${baseUrl}/api/candidate/verify-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accessCode: rawAccessCode }),
    });
    const verifyJson = await verifyRes.json();
    assert(verifyRes.status === 200, "TEST 1: Candidate verifies access code");
    candidateToken = verifyJson.candidateToken;

    const startRes = await fetch(`${baseUrl}/api/candidate/start-attempt`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${candidateToken}`,
      },
      body: JSON.stringify({ agreeToTerms: true }),
    });
    const startJson = await startRes.json();
    assert(startRes.status === 200, "TEST 2: Candidate starts attempt");
    attemptId = startJson.attemptId;

    const authHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${candidateToken}`,
    };

    // ----------------------------------------------------
    // TEST 3: Auto-Save MCQ Answers (FR-AUTO-01)
    // ----------------------------------------------------
    // Answer MCQ 1 correctly (option 2)
    const saveMcq1 = await fetch(`${baseUrl}/api/candidate/save-mcq`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({
        questionId: mcqQ1._id,
        selectedOptionIndex: 2,
      }),
    });
    const saveMcq1Json = await saveMcq1.json();
    assert(saveMcq1.status === 200 && saveMcq1Json.success === true, "TEST 3a: Auto-save MCQ 1 answer succeeds");

    // Answer MCQ 2 incorrectly (option 1 instead of 0) to verify negative marking
    const saveMcq2 = await fetch(`${baseUrl}/api/candidate/save-mcq`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({
        questionId: mcqQ2._id,
        selectedOptionIndex: 1,
      }),
    });
    assert(saveMcq2.status === 200, "TEST 3b: Auto-save MCQ 2 answer succeeds");

    // Verify DB persistence of mcqAnswers
    let dbAttempt = await AssessmentAttempt.findById(attemptId);
    assert(dbAttempt.mcqAnswers.length === 2, "TEST 3c: Attempt document stores both MCQ answers in MongoDB");

    // Test overwrite (idempotency)
    await fetch(`${baseUrl}/api/candidate/save-mcq`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({
        questionId: mcqQ1._id,
        selectedOptionIndex: 2,
      }),
    });
    dbAttempt = await AssessmentAttempt.findById(attemptId);
    assert(dbAttempt.mcqAnswers.length === 2, "TEST 3d: Re-saving same question overwrites without duplicate entries");

    // ----------------------------------------------------
    // TEST 4: Auto-Save Code Draft (FR-AUTO-01)
    // ----------------------------------------------------
    const pythonCode = "import sys\nlines = sys.stdin.read().split()\nprint(sum(map(int, lines)))";
    const saveCodeRes = await fetch(`${baseUrl}/api/candidate/save-code`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({
        questionId: codingQ._id,
        code: pythonCode,
        language: "python",
      }),
    });
    const saveCodeJson = await saveCodeRes.json();
    assert(saveCodeRes.status === 200 && saveCodeJson.success === true, "TEST 4a: Auto-save code draft succeeds");

    dbAttempt = await AssessmentAttempt.findById(attemptId);
    assert(
      dbAttempt.codeSubmissions.length === 1 && dbAttempt.codeSubmissions[0].code === pythonCode,
      "TEST 4b: Code draft is stored in DB with correct source text"
    );

    // ----------------------------------------------------
    // TEST 5: Run Code Endpoint (Visible Cases Only)
    // ----------------------------------------------------
    const runRes = await fetch(`${baseUrl}/api/candidate/run-code`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({
        questionId: codingQ._id,
        code: pythonCode,
        language: "python",
      }),
    });
    const runJson = await runRes.json();
    assert(runRes.status === 200, "TEST 5a: Run code endpoint responds 200 OK");
    assert(
      Array.isArray(runJson.results),
      "TEST 5b: Run code returns array of test results for visible sample cases"
    );
    // Verifies hidden test cases are NEVER exposed
    assert(
      runJson.results.length <= 2,
      "TEST 5c: Run code only executed against visible/sample cases, not hidden cases"
    );

    // ----------------------------------------------------
    // TEST 6: Submit Solution Endpoint (Hidden Cases & Scoring)
    // ----------------------------------------------------
    const submitCodeRes = await fetch(`${baseUrl}/api/candidate/submit-code`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({
        questionId: codingQ._id,
        code: pythonCode,
        language: "python",
      }),
    });
    const submitCodeJson = await submitCodeRes.json();
    assert(submitCodeRes.status === 200, "TEST 6a: Submit code endpoint responds 200 OK");
    assert(submitCodeJson.maxMarks === 20, "TEST 6b: Coding maxMarks is 20");
    // Ensure hidden test cases inputs/outputs are NOT in the response
    assert(
      submitCodeJson.hiddenTestCases === undefined,
      "TEST 6c: Hidden test case details are strictly omitted from submit response"
    );

    // ----------------------------------------------------
    // TEST 7: Finalize Attempt & Server-Side Scoring (FR-AUTO-07 & FR-EVAL-01)
    // ----------------------------------------------------
    const finalizeRes = await fetch(`${baseUrl}/api/candidate/finalize`, {
      method: "POST",
      headers: authHeaders,
    });
    const finalizeJson = await finalizeRes.json();
    assert(finalizeRes.status === 200, "TEST 7a: Finalize attempt endpoint responds 200 OK");
    assert(finalizeJson.status === "Completed", "TEST 7b: Status updated to 'Completed'");
    assert(finalizeJson.alreadyFinalized === false, "TEST 7c: First finalization has alreadyFinalized = false");

    // Verify Score Calculation:
    // MCQ 1: +5 marks (correct)
    // MCQ 2: -2 marks (incorrect, negative mark = 2)
    // MCQ net: 5 - 2 = 3 marks
    const mcqSectionScore = finalizeJson.scoreSummary.sectionScores.find(
      (s) => s.sectionName === "Section 1 - MCQs"
    );
    assert(
      mcqSectionScore !== undefined && mcqSectionScore.score === 3,
      `TEST 7d: MCQ scoring handles positive (+5) and negative (-2) marks correctly. Score = ${mcqSectionScore?.score} (expected 3)`
    );

    // ----------------------------------------------------
    // TEST 8: Idempotent Finalization (FR-AUTO-07)
    // ----------------------------------------------------
    const secondFinalizeRes = await fetch(`${baseUrl}/api/candidate/finalize`, {
      method: "POST",
      headers: authHeaders,
    });
    const secondFinalizeJson = await secondFinalizeRes.json();
    assert(secondFinalizeRes.status === 200, "TEST 8a: Repeated finalize call responds 200 OK");
    assert(
      secondFinalizeJson.alreadyFinalized === true,
      "TEST 8b: Idempotency: Second finalize returns alreadyFinalized = true"
    );

    // ----------------------------------------------------
    // TEST 9: Disallowed Modifications on Completed Attempt
    // ----------------------------------------------------
    const postFinalizeSave = await fetch(`${baseUrl}/api/candidate/save-mcq`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({
        questionId: mcqQ1._id,
        selectedOptionIndex: 0,
      }),
    });
    assert(
      postFinalizeSave.status === 400,
      "TEST 9: Modifying answers after completion is strictly rejected (HTTP 400)"
    );

    // ----------------------------------------------------
    // TEST 10: Sandbox Health Check Endpoint
    // ----------------------------------------------------
    const healthRes = await fetch(`${baseUrl}/api/candidate/sandbox-health`);
    assert(
      healthRes.status === 200 || healthRes.status === 503,
      `TEST 10: Sandbox health endpoint returns valid status (${healthRes.status})`
    );

  } catch (err) {
    console.error("Test execution exception:", err);
    failed++;
  } finally {
    // Cleanup
    if (validInvitation) await Invitation.deleteOne({ _id: validInvitation._id });
    if (attemptId) await AssessmentAttempt.deleteOne({ _id: attemptId });
    if (publishedAssessment) {
      await Question.deleteMany({ assessmentId: publishedAssessment._id });
      await Assessment.deleteOne({ _id: publishedAssessment._id });
    }
    if (testCompany) await Company.deleteOne({ _id: testCompany._id });

    server.close();
    await mongoose.disconnect();

    console.log("==========================================");
    console.log(`PHASE 7 TEST RESULTS: ${passed} Passed, ${failed} Failed`);
    console.log("==========================================");

    process.exit(failed > 0 ? 1 : 0);
  }
}

runPhase7Tests();
