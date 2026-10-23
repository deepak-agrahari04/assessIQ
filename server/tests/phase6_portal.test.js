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
import AssessmentSet from "../models/assessmentSet.model.js";
import Question from "../models/question.model.js";
import Invitation from "../models/invitation.model.js";
import AssessmentAttempt from "../models/assessmentAttempt.model.js";

async function runPhase6Tests() {
  console.log("==========================================");
  console.log("   RUNNING PHASE 6 PORTAL & PROCTOR TESTS ");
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
  let draftAssessment = null;
  let validInvitation = null;
  let revokedInvitation = null;
  let expiredInvitation = null;

  const rawValidCode = `IQ-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  const rawRevokedCode = `IQ-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  const rawExpiredCode = `IQ-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

  try {
    // ----------------------------------------------------
    // Fixtures Setup: Company, Assessments, Questions, Invitations
    // ----------------------------------------------------
    testCompany = await Company.create({
      name: "Global Tech Innovations",
      email: `company_p6_${timestamp}@test.com`,
      walletBalance: 1000,
    });

    publishedAssessment = await Assessment.create({
      companyId: testCompany._id,
      title: "Senior Full Stack Screening 2026",
      jobRole: "Senior Engineer",
      jobDescription: "Evaluation of algorithms and systems design.",
      status: "Published",
      totalDurationMinutes: 60,
      totalMarks: 100,
      sections: [
        {
          name: "Section 1 - Aptitude & Core MCQs",
          instructions: "Select the single best answer",
          durationMinutes: 20,
          answerType: "MCQ",
          order: 0,
        },
        {
          name: "Section 2 - Algorithm Coding",
          instructions: "Write optimal algorithms",
          durationMinutes: 40,
          answerType: "Coding",
          order: 1,
        },
      ],
      availabilityWindow: {
        startTime: new Date(Date.now() - 24 * 60 * 60 * 1000), // active now
        endTime: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    draftAssessment = await Assessment.create({
      companyId: testCompany._id,
      title: "Unpublished Draft Test",
      jobRole: "Intern",
      status: "Draft",
      totalDurationMinutes: 30,
      totalMarks: 20,
    });

    // Create MCQ Question with hidden correctOptionIndex
    const sec1 = publishedAssessment.sections[0];
    const mcqQ = await Question.create({
      assessmentId: publishedAssessment._id,
      sectionId: sec1._id,
      type: "MCQ",
      title: "JavaScript Event Loop Order",
      statement: "What is the execution order of microtasks versus macrotasks in Node.js?",
      marks: 5,
      mcqData: {
        options: [
          "Macrotasks execute before all pending microtasks",
          "Microtasks execute before the next macrotask runs",
          "They execute concurrently in parallel worker threads",
          "The order is non-deterministic based on CPU load",
        ],
        correctOptionIndex: 1, // MUST BE REDACTED FOR CANDIDATES
        negativeMarks: 1,
        explanation: "Microtask queue processes to exhaustion before yielding.", // MUST BE REDACTED
      },
    });

    // Create Coding Question with hidden test cases
    const sec2 = publishedAssessment.sections[1];
    const codingQ = await Question.create({
      assessmentId: publishedAssessment._id,
      sectionId: sec2._id,
      type: "Coding",
      title: "Longest Palindromic Substring",
      statement: "Given string s, return the longest palindromic substring.",
      marks: 20,
      codingData: {
        inputFormat: "Single string s",
        outputFormat: "Longest palindrome string",
        constraints: "1 <= s.length <= 1000",
        sampleCases: [
          { input: "babad", output: "bab", explanation: "'aba' is also valid" },
          { input: "cbbd", output: "bb", explanation: "Two character palindrome" },
        ],
        visibleCases: [
          { input: "a", output: "a" },
        ],
        hiddenTestCases: [
          { input: "racecar", output: "racecar" }, // MUST BE REDACTED FOR CANDIDATES
          { input: "forgeeksskeegfor", output: "geeksskeeg" },
        ],
        timeLimitSeconds: 2,
        memoryLimitMB: 256,
        allowedLanguages: ["python", "javascript", "java", "cpp"],
      },
    });

    // Valid Active Invitation
    validInvitation = await Invitation.create({
      assessmentId: publishedAssessment._id,
      candidateEmail: `candidate_p6_${timestamp}@test.com`,
      candidateName: "Jane Doe",
      assignedSet: "Set A",
      accessCodeHash: crypto.createHash("sha256").update(rawValidCode).digest("hex"),
      status: "Invited",
      expiresAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
    });

    // Revoked Invitation
    revokedInvitation = await Invitation.create({
      assessmentId: publishedAssessment._id,
      candidateEmail: `revoked_${timestamp}@test.com`,
      candidateName: "Revoked User",
      assignedSet: "Set A",
      accessCodeHash: crypto.createHash("sha256").update(rawRevokedCode).digest("hex"),
      status: "Revoked",
      expiresAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
    });

    // Expired Invitation
    expiredInvitation = await Invitation.create({
      assessmentId: publishedAssessment._id,
      candidateEmail: `expired_${timestamp}@test.com`,
      candidateName: "Expired User",
      assignedSet: "Set A",
      accessCodeHash: crypto.createHash("sha256").update(rawExpiredCode).digest("hex"),
      status: "Expired",
      expiresAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
    });

    // ----------------------------------------------------
    // TEST 1: Access Code Verification - Valid Code
    // ----------------------------------------------------
    const verifyRes = await fetch(`${baseUrl}/api/candidate/verify-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accessCode: rawValidCode }),
    });
    const verifyJson = await verifyRes.json();

    assert(verifyRes.status === 200, "TEST 1: Valid access code verified successfully (HTTP 200)");
    assert(typeof verifyJson.candidateToken === "string", "TEST 1b: Server returned signed candidateToken");
    assert(verifyJson.candidate.email === validInvitation.candidateEmail, "TEST 1c: Returned candidate profile info");
    assert(verifyJson.assessment.title === publishedAssessment.title, "TEST 1d: Returned assessment instructions meta");

    // FR-INST-03: Timer Integrity check
    const attemptCheck = await AssessmentAttempt.findOne({ invitationId: validInvitation._id });
    assert(attemptCheck === null, "TEST 1e: Timer Integrity: Access code verification does NOT initialize attempt or timer");

    // ----------------------------------------------------
    // TEST 2: Access Code Verification - Error Cases
    // ----------------------------------------------------
    // Invalid code
    const invalidRes = await fetch(`${baseUrl}/api/candidate/verify-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accessCode: "IQ-00000000" }),
    });
    assert(invalidRes.status === 404, "TEST 2a: Non-existent access code rejected with 404 Not Found");

    // Revoked code
    const revokedRes = await fetch(`${baseUrl}/api/candidate/verify-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accessCode: rawRevokedCode }),
    });
    assert(revokedRes.status === 403, "TEST 2b: Revoked access code rejected with 403 Forbidden");

    // Expired code
    const expiredRes = await fetch(`${baseUrl}/api/candidate/verify-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accessCode: rawExpiredCode }),
    });
    assert(expiredRes.status === 403, "TEST 2c: Expired access code rejected with 403 Forbidden");

    const candidateToken = verifyJson.candidateToken;
    const authHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${candidateToken}`,
    };

    // ----------------------------------------------------
    // TEST 3: Pre-Test Agreement Requirement (FR-INST-02)
    // ----------------------------------------------------
    const noAgreementRes = await fetch(`${baseUrl}/api/candidate/start-attempt`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ agreeToTerms: false }),
    });
    assert(noAgreementRes.status === 400, "TEST 3: Starting attempt without accepting terms rejected (HTTP 400)");

    // ----------------------------------------------------
    // TEST 4: Start Attempt & Authoritative Countdown Timer (FR-INST-03)
    // ----------------------------------------------------
    const startRes = await fetch(`${baseUrl}/api/candidate/start-attempt`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ agreeToTerms: true }),
    });
    const startJson = await startRes.json();

    assert(startRes.status === 200, "TEST 4: Start attempt with agreed terms succeeds (HTTP 200)");
    assert(typeof startJson.attemptId === "string", "TEST 4b: Returned attempt ID");
    assert(startJson.remainingSeconds > 3500 && startJson.remainingSeconds <= 3600, "TEST 4c: Authoritative timer initialized to ~3600s");

    const updatedInv = await Invitation.findById(validInvitation._id);
    assert(updatedInv.status === "Attempted", "TEST 4d: Invitation status updated to 'Attempted'");

    // ----------------------------------------------------
    // TEST 5: Question Data Security & Secret Redaction (NFR-SEC-03)
    // ----------------------------------------------------
    const mcqReturned = startJson.questions.find((q) => q.type === "MCQ");
    const codingReturned = startJson.questions.find((q) => q.type === "Coding");

    assert(mcqReturned !== undefined, "TEST 5a: MCQ question returned in attempt payload");
    assert(
      mcqReturned.mcqData.correctOptionIndex === undefined,
      "TEST 5b: mcqData.correctOptionIndex is strictly REDACTED / undefined for candidate"
    );
    assert(
      mcqReturned.mcqData.explanation === undefined,
      "TEST 5c: mcqData.explanation is strictly REDACTED / undefined for candidate"
    );

    assert(codingReturned !== undefined, "TEST 5d: Coding question returned in attempt payload");
    assert(
      codingReturned.codingData.hiddenTestCases === undefined,
      "TEST 5e: codingData.hiddenTestCases is strictly REDACTED / undefined for candidate"
    );
    assert(
      codingReturned.codingData.sampleCases?.length === 2,
      "TEST 5f: Sample cases remain visible for candidate reference"
    );

    // ----------------------------------------------------
    // TEST 6: Refresh / Resume Attempt State Recovery (FR-AUTO-03)
    // ----------------------------------------------------
    const resumeRes = await fetch(`${baseUrl}/api/candidate/get-attempt-state`, {
      method: "GET",
      headers: authHeaders,
    });
    // Fallback to /attempt-state
    const stateRes = await fetch(`${baseUrl}/api/candidate/attempt-state`, {
      method: "GET",
      headers: authHeaders,
    });
    const stateJson = await stateRes.json();

    assert(stateRes.status === 200, "TEST 6a: Fetch attempt state returns 200 OK");
    assert(stateJson.status === "In Progress", "TEST 6b: Attempt status is 'In Progress'");
    assert(
      stateJson.remainingSeconds > 0 && stateJson.remainingSeconds <= startJson.remainingSeconds,
      "TEST 6c: Authoritative clock continues running dynamically without resetting"
    );

    // ----------------------------------------------------
    // TEST 7: Proctoring Strike 1 - First Violation (FR-PROC-03)
    // ----------------------------------------------------
    const strike1Res = await fetch(`${baseUrl}/api/candidate/violation`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ violationType: "tab_switch" }),
    });
    const strike1Json = await strike1Res.json();

    assert(strike1Res.status === 200, "TEST 7a: Recorded tab switch violation (HTTP 200)");
    assert(strike1Json.violationCount === 1, "TEST 7b: Proctoring strike counter incremented to 1");
    assert(strike1Json.action === "warning_1", "TEST 7c: Action is 'warning_1'");
    assert(strike1Json.terminated === false, "TEST 7d: Test is NOT terminated on strike 1");

    // ----------------------------------------------------
    // TEST 8: Proctoring Anti-Double-Counting Debounce (FR-PROC-04)
    // ----------------------------------------------------
    // Immediate subsequent violation (< 1500ms)
    const debounceRes = await fetch(`${baseUrl}/api/candidate/violation`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ violationType: "window_blur" }),
    });
    const debounceJson = await debounceRes.json();

    assert(debounceJson.debounced === true, "TEST 8a: Immediate consecutive violation (<1.5s) is debounced");
    assert(debounceJson.violationCount === 1, "TEST 8b: Strike count remains 1 (no double counting)");

    // ----------------------------------------------------
    // TEST 9: Proctoring Strike 2 - Final Warning (FR-PROC-03)
    // ----------------------------------------------------
    // Wait 1.6s to clear debounce window
    await new Promise((resolve) => setTimeout(resolve, 1600));

    const strike2Res = await fetch(`${baseUrl}/api/candidate/violation`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ violationType: "fullscreen_exit" }),
    });
    const strike2Json = await strike2Res.json();

    assert(strike2Json.violationCount === 2, "TEST 9a: Strike counter incremented to 2 after cooldown");
    assert(strike2Json.action === "warning_2", "TEST 9b: Action is 'warning_2' (Final Warning)");
    assert(strike2Json.terminated === false, "TEST 9c: Test is NOT terminated on strike 2");

    // ----------------------------------------------------
    // TEST 10: Proctoring Strike 3 - Immediate Termination (FR-PROC-03)
    // ----------------------------------------------------
    // Wait 1.6s to clear debounce window
    await new Promise((resolve) => setTimeout(resolve, 1600));

    const strike3Res = await fetch(`${baseUrl}/api/candidate/violation`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ violationType: "tab_switch" }),
    });
    const strike3Json = await strike3Res.json();

    assert(strike3Json.violationCount === 3, "TEST 10a: Strike counter reached 3");
    assert(strike3Json.action === "terminated", "TEST 10b: Action is 'terminated'");
    assert(strike3Json.terminated === true, "TEST 10c: Test flagged as terminated");

    // Verify DB update
    const failedAttempt = await AssessmentAttempt.findById(startJson.attemptId);
    assert(failedAttempt.status === "Failed", "TEST 10d: Attempt status updated to 'Failed' in MongoDB");
    assert(
      failedAttempt.failureReason.includes("3 strikes"),
      `TEST 10e: Failure reason recorded: ${failedAttempt.failureReason}`
    );

    // ----------------------------------------------------
    // TEST 11: Terminated Candidate Cannot Re-Enter or Continue Test
    // ----------------------------------------------------
    const reVerifyRes = await fetch(`${baseUrl}/api/candidate/verify-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accessCode: rawValidCode }),
    });
    assert(reVerifyRes.status === 403, "TEST 11a: Disqualified candidate entering access code is blocked (HTTP 403)");

    const reStartRes = await fetch(`${baseUrl}/api/candidate/start-attempt`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ agreeToTerms: true }),
    });
    assert(reStartRes.status === 403, "TEST 11b: Disqualified candidate starting attempt is blocked (HTTP 403)");

  } catch (err) {
    console.error("Test execution exception:", err);
    failed++;
  } finally {
    // Cleanup fixtures
    if (validInvitation || revokedInvitation || expiredInvitation) {
      await Invitation.deleteMany({
        _id: { $in: [validInvitation?._id, revokedInvitation?._id, expiredInvitation?._id].filter(Boolean) },
      });
      await AssessmentAttempt.deleteMany({
        invitationId: { $in: [validInvitation?._id, revokedInvitation?._id, expiredInvitation?._id].filter(Boolean) },
      });
    }
    if (publishedAssessment || draftAssessment) {
      await Question.deleteMany({
        assessmentId: { $in: [publishedAssessment?._id, draftAssessment?._id].filter(Boolean) },
      });
      await Assessment.deleteMany({
        _id: { $in: [publishedAssessment?._id, draftAssessment?._id].filter(Boolean) },
      });
    }
    if (testCompany) {
      await Company.deleteOne({ _id: testCompany._id });
    }

    server.close();
    await mongoose.disconnect();

    console.log("==========================================");
    console.log(`PHASE 6 TEST RESULTS: ${passed} Passed, ${failed} Failed`);
    console.log("==========================================");

    process.exit(failed > 0 ? 1 : 0);
  }
}

runPhase6Tests();
