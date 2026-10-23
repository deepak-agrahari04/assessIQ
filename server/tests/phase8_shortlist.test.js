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
import Invitation from "../models/invitation.model.js";
import AssessmentAttempt from "../models/assessmentAttempt.model.js";
import ShortlistRun from "../models/shortlistRun.model.js";
import { sanitizeCsvCell } from "../controllers/shortlist.controller.js";

async function runPhase8Tests() {
  console.log("==========================================");
  console.log("   RUNNING PHASE 8 SHORTLIST & CSV TESTS  ");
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

  let companyA = null;
  let companyB = null;
  let assessmentA = null;
  let tokenA = null;
  let tokenB = null;

  try {
    // ----------------------------------------------------
    // TEST 1: CSV Formula Injection Defense (Unit Test)
    // ----------------------------------------------------
    assert(sanitizeCsvCell("Normal Name") === '"Normal Name"', "TEST 1a: Normal string wrapped in quotes");
    assert(sanitizeCsvCell("=SUM(1+1)") === `"'=SUM(1+1)"`, "TEST 1b: Leading '=' sanitized with leading apostrophe");
    assert(sanitizeCsvCell("+cmd|' /C calc'!A0") === `"'+cmd|' /C calc'!A0"`, "TEST 1c: Leading '+' sanitized with leading apostrophe");
    assert(sanitizeCsvCell("-100") === `"'-100"`, "TEST 1d: Leading '-' sanitized with leading apostrophe");
    assert(sanitizeCsvCell("@SUM(A1:A5)") === `"'@SUM(A1:A5)"`, "TEST 1e: Leading '@' sanitized with leading apostrophe");
    assert(sanitizeCsvCell('He said "Hello"') === '"He said ""Hello"""', "TEST 1f: Double quotes escaped per RFC 4180");

    // ----------------------------------------------------
    // Fixtures Setup: Companies, Assessment, Candidates & Attempts
    // ----------------------------------------------------
    companyA = await Company.create({
      name: "Global Search Corp",
      email: `search_a_${timestamp}@test.com`,
      walletBalance: 1000,
    });

    companyB = await Company.create({
      name: "Competitor Corp",
      email: `search_b_${timestamp}@test.com`,
      walletBalance: 1000,
    });

    tokenA = jwt.sign(
      { companyId: companyA._id, email: companyA.email },
      process.env.JWT_SECRET || "fallbackSuperSecretKey123",
      { expiresIn: "1h" }
    );

    tokenB = jwt.sign(
      { companyId: companyB._id, email: companyB.email },
      process.env.JWT_SECRET || "fallbackSuperSecretKey123",
      { expiresIn: "1h" }
    );

    const authHeadersA = {
      "Content-Type": "application/json",
      Cookie: `token=${tokenA}`,
    };

    const authHeadersB = {
      "Content-Type": "application/json",
      Cookie: `token=${tokenB}`,
    };

    assessmentA = await Assessment.create({
      companyId: companyA._id,
      title: "2026 SDE Campus Recruitment",
      jobRole: "Software Engineer",
      status: "Active",
      totalDurationMinutes: 60,
      totalMarks: 100,
      candidateCount: 5,
    });

    // 5 Candidates with controlled criteria:
    // Cand 1: CGPA 8.5, Backlogs 0, Branch CSE, Total 90%, Time 1800s, Status Completed -> Should be Rank 1
    // Cand 2: CGPA 8.0, Backlogs 0, Branch CSE, Total 90%, Time 2400s, Status Completed -> Rank 2 (Tie-break by time)
    // Cand 3: CGPA 5.5 (Low CGPA < 6.0), Backlogs 0, Total 80%, Completed -> Failed Academic Filter
    // Cand 4: CGPA 7.5, Backlogs 0, Branch CSE, Total 45% (< 60% cutoff), Completed -> Failed Overall Cutoff
    // Cand 5: CGPA 9.0, Proctoring Disqualified (status = Failed) -> Excluded at Stage 1
    const candidateData = [
      { email: `cand1_${timestamp}@univ.edu`, name: "Candidate One", cgpa: 8.5, backlogs: 0, branch: "CSE", gradYear: 2026, status: "Completed", score: 90, pct: 90, time: 1800 },
      { email: `cand2_${timestamp}@univ.edu`, name: "Candidate Two", cgpa: 8.0, backlogs: 0, branch: "CSE", gradYear: 2026, status: "Completed", score: 90, pct: 90, time: 2400 },
      { email: `cand3_${timestamp}@univ.edu`, name: "Candidate Three", cgpa: 5.5, backlogs: 0, branch: "CSE", gradYear: 2026, status: "Completed", score: 80, pct: 80, time: 2000 },
      { email: `cand4_${timestamp}@univ.edu`, name: "Candidate Four", cgpa: 7.5, backlogs: 0, branch: "CSE", gradYear: 2026, status: "Completed", score: 45, pct: 45, time: 2100 },
      { email: `cand5_${timestamp}@univ.edu`, name: "Candidate Five", cgpa: 9.0, backlogs: 0, branch: "CSE", gradYear: 2026, status: "Failed", score: 95, pct: 95, time: 1200, reason: "Proctoring 3 strikes" },
    ];

    for (const c of candidateData) {
      const inv = await Invitation.create({
        assessmentId: assessmentA._id,
        candidateEmail: c.email,
        candidateName: c.name,
        candidateDetails: {
          cgpa: c.cgpa,
          backlogs: c.backlogs,
          branch: c.branch,
          gradYear: c.gradYear,
        },
        assignedSet: "Set A",
        accessCodeHash: crypto.createHash("sha256").update(c.email).digest("hex"),
        status: c.status === "Completed" ? "Attempted" : "Invited",
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      });

      await AssessmentAttempt.create({
        assessmentId: assessmentA._id,
        invitationId: inv._id,
        candidateEmail: c.email,
        assignedSet: "Set A",
        startTime: new Date(Date.now() - 3600000),
        deadline: new Date(Date.now() + 3600000),
        status: c.status,
        failureReason: c.reason || "",
        timeTakenSeconds: c.time,
        scoreSummary: {
          sectionScores: [{ sectionName: "Core Tech", score: c.score, maxMarks: 100 }],
          totalScore: c.score,
          totalMaxMarks: 100,
          percentage: c.pct,
        },
      });
    }

    // ----------------------------------------------------
    // TEST 2: Run Shortlist Pipeline (FR-SHORT-01 & FR-SHORT-02)
    // ----------------------------------------------------
    const shortlistRes = await fetch(`${baseUrl}/api/assessment/${assessmentA._id}/shortlist`, {
      method: "POST",
      headers: authHeadersA,
      body: JSON.stringify({
        minCgpa: 6.0,
        maxBacklogs: 0,
        minTotalScorePercentage: 60,
        minSectionalPercentage: 40,
      }),
    });
    const shortlistJson = await shortlistRes.json();

    assert(shortlistRes.status === 200, "TEST 2a: Shortlist pipeline responds 200 OK");
    assert(shortlistJson.shortlistRunId !== undefined, "TEST 2b: Created ShortlistRun document");
    assert(shortlistJson.waterfall.totalInvited === 5, "TEST 2c: Waterfall total invited = 5");
    assert(shortlistJson.waterfall.validCompleted === 4, "TEST 2d: Waterfall valid completed = 4 (Cand 5 disqualified excluded)");
    assert(shortlistJson.waterfall.passedEligibility === 3, "TEST 2e: Waterfall passed academic eligibility = 3 (Cand 3 CGPA 5.5 excluded)");
    assert(shortlistJson.waterfall.passedOverallCutoff === 2, "TEST 2f: Waterfall passed overall cutoff = 2 (Cand 4 score 45% excluded)");
    assert(shortlistJson.waterfall.finalShortlisted === 2, "TEST 2g: Final shortlist count = 2");

    // ----------------------------------------------------
    // TEST 3: Tie-Breaker Ranking (Higher Score -> Lower Time Taken)
    // ----------------------------------------------------
    const rank1 = shortlistJson.shortlisted[0];
    const rank2 = shortlistJson.shortlisted[1];

    assert(
      rank1.candidateEmail.includes("cand1") && rank1.rank === 1,
      "TEST 3a: Candidate 1 ranks #1 with lower time taken (1800s vs 2400s)"
    );
    assert(
      rank2.candidateEmail.includes("cand2") && rank2.rank === 2,
      "TEST 3b: Candidate 2 ranks #2 on tie-breaker"
    );

    // ----------------------------------------------------
    // TEST 4: Top-N Capacity Limit Rule
    // ----------------------------------------------------
    const capacityRes = await fetch(`${baseUrl}/api/assessment/${assessmentA._id}/shortlist`, {
      method: "POST",
      headers: authHeadersA,
      body: JSON.stringify({
        minCgpa: 6.0,
        maxBacklogs: 0,
        minTotalScorePercentage: 60,
        topNCapacity: 1, // Only admit top 1 candidate
      }),
    });
    const capacityJson = await capacityRes.json();

    assert(capacityJson.waterfall.finalShortlisted === 1, "TEST 4a: Top-N capacity of 1 leaves exactly 1 candidate shortlisted");
    const waitlisted = capacityJson.allCandidates.find((c) => c.candidateEmail.includes("cand2"));
    assert(
      waitlisted && waitlisted.shortlistStatus === "Waitlisted",
      "TEST 4b: Candidate 2 is marked 'Waitlisted' due to capacity rule"
    );

    // ----------------------------------------------------
    // TEST 5: CSV Export with RFC-4180 Formula Sanitization (FR-SHORT-04)
    // ----------------------------------------------------
    const exportRes = await fetch(`${baseUrl}/api/assessment/${assessmentA._id}/shortlist/export`, {
      method: "GET",
      headers: authHeadersA,
    });
    const csvText = await exportRes.text();

    assert(exportRes.status === 200, "TEST 5a: CSV export responds 200 OK");
    assert(
      exportRes.headers.get("content-type").includes("text/csv"),
      "TEST 5b: Content-Type is text/csv"
    );
    assert(
      csvText.includes('"Rank","Candidate Name","Candidate Email"'),
      "TEST 5c: CSV contains expected RFC-4180 headers"
    );
    assert(
      csvText.includes('"Candidate One"'),
      "TEST 5d: CSV contains shortlisted candidate data"
    );

    // ----------------------------------------------------
    // TEST 6: Multi-Tenant Data Isolation
    // ----------------------------------------------------
    const crossTenantShortlist = await fetch(`${baseUrl}/api/assessment/${assessmentA._id}/shortlist`, {
      method: "POST",
      headers: authHeadersB, // Company B attempting to shortlist Company A's assessment
      body: JSON.stringify({ minCgpa: 6.0 }),
    });
    assert(
      crossTenantShortlist.status === 404,
      "TEST 6a: Company B cannot trigger shortlist on Company A's assessment (HTTP 404)"
    );

    const crossTenantExport = await fetch(`${baseUrl}/api/assessment/${assessmentA._id}/shortlist/export`, {
      method: "GET",
      headers: authHeadersB,
    });
    assert(
      crossTenantExport.status === 404,
      "TEST 6b: Company B cannot export Company A's shortlist CSV (HTTP 404)"
    );

  } catch (err) {
    console.error("Test execution exception:", err);
    failed++;
  } finally {
    // Cleanup fixtures
    if (assessmentA) {
      const invs = await Invitation.find({ assessmentId: assessmentA._id });
      const invIds = invs.map((i) => i._id);
      await AssessmentAttempt.deleteMany({ invitationId: { $in: invIds } });
      await Invitation.deleteMany({ assessmentId: assessmentA._id });
      await ShortlistRun.deleteMany({ assessmentId: assessmentA._id });
      await Assessment.deleteOne({ _id: assessmentA._id });
    }
    if (companyA) await Company.deleteOne({ _id: companyA._id });
    if (companyB) await Company.deleteOne({ _id: companyB._id });

    server.close();
    await mongoose.disconnect();

    console.log("==========================================");
    console.log(`PHASE 8 TEST RESULTS: ${passed} Passed, ${failed} Failed`);
    console.log("==========================================");

    process.exit(failed > 0 ? 1 : 0);
  }
}

runPhase8Tests();
