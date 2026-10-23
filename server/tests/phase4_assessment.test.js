import dotenv from "dotenv";
dotenv.config();

process.env.NODE_ENV = "test";

import dns from "node:dns";
dns.setServers(["1.1.1.1", "8.8.8.8"]);

import mongoose from "mongoose";
import express from "express";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";
import assessmentRouter from "../routes/assessment.routes.js";
import Company from "../models/company.model.js";
import Assessment from "../models/assessment.model.js";
import Question from "../models/question.model.js";
import WalletTransaction from "../models/walletTransaction.model.js";

async function runPhase4Tests() {
  console.log("==========================================");
  console.log("   RUNNING PHASE 4 ASSESSMENT TESTS       ");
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

  // Company A (starts with 0 balance)
  const testCompanyA = await Company.create({
    name: "Enterprise Alpha Corp",
    email: `alpha_assess_${timestamp}@test.com`,
    walletBalance: 0,
  });

  // Company B (for multi-tenant isolation tests)
  const testCompanyB = await Company.create({
    name: "Enterprise Beta Corp",
    email: `beta_assess_${timestamp}@test.com`,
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

  let createdDraftId = null;

  try {
    // ----------------------------------------------------
    // TEST 1: Save Draft with ₹0 balance (Completely Free)
    // ----------------------------------------------------
    const draftPayload = {
      title: "Full Stack Engineer 2026",
      jobRole: "Full Stack Developer",
      jobDescription: "Evaluation of React and Node.js skills.",
      eligibility: {
        minCgpa: 6.5,
        maxBacklogs: 0,
        graduationYears: [2025, 2026],
        branches: ["CSE", "IT"],
      },
      sections: [
        {
          name: "Section 1 - Technical MCQs",
          instructions: "Select the correct option",
          durationMinutes: 30,
          answerType: "MCQ",
          order: 0,
        },
        {
          name: "Section 2 - Algorithm Coding",
          instructions: "Solve the DSA problem",
          durationMinutes: 45,
          answerType: "Coding",
          order: 1,
        },
      ],
      questions: [
        {
          sectionIndex: 0,
          type: "MCQ",
          title: "Array Complexity",
          statement: "What is the time complexity of lookup in a hash map?",
          marks: 1,
          mcqData: {
            options: ["O(1)", "O(n)", "O(log n)", "O(n^2)"],
            correctOptionIndex: 0,
            negativeMarks: 0.25,
            explanation: "Hash maps offer average O(1) lookups.",
          },
        },
        {
          sectionIndex: 1,
          type: "Coding",
          title: "Two Sum",
          statement: "Find indices of two numbers that add up to target.",
          marks: 10,
          codingData: {
            inputFormat: "N integers followed by target",
            outputFormat: "Two space-separated indices",
            constraints: "2 <= N <= 10^5",
            sampleCases: [
              { input: "4 2 7 11 15 9", output: "0 1", explanation: "2 + 7 = 9" },
              { input: "3 3 2 4 6", output: "1 2", explanation: "2 + 4 = 6" },
            ],
            hiddenTestCases: [
              { input: "5 1 2 3 4 5 9", output: "3 4" },
              { input: "2 3 3 6", output: "0 1" },
            ],
            timeLimitSeconds: 2,
            memoryLimitMB: 256,
            questionTimerMinutes: 20,
            allowedLanguages: ["java", "python", "cpp", "javascript"],
          },
        },
      ],
    };

    const res1 = await fetch(`${baseUrl}/api/assessment/draft`, {
      method: "POST",
      headers: authHeaderA,
      body: JSON.stringify(draftPayload),
    });

    assert(res1.status === 200, "Test 1: Saving draft with ₹0 balance returns 200 OK");
    const data1 = await res1.json();
    assert(data1.assessment?.status === "Draft", "Test 1b: Assessment status is 'Draft'");
    assert(data1.questions?.length === 2, "Test 1c: Stored both questions linked to assessment");

    createdDraftId = data1.assessment._id;

    // Verify company balance remains 0
    const companyA = await Company.findById(testCompanyA._id);
    assert(companyA.walletBalance === 0, "Test 1d: Wallet balance is strictly ₹0 (no charge for draft)");

    // ----------------------------------------------------
    // TEST 2: Attempt to Publish with Insufficient Balance (< ₹100)
    // ----------------------------------------------------
    const res2 = await fetch(`${baseUrl}/api/assessment/${createdDraftId}/publish`, {
      method: "POST",
      headers: authHeaderA,
    });

    assert(res2.status === 402, "Test 2: Publishing with ₹0 balance returns 402 Payment Required");
    const data2 = await res2.json();
    assert(data2.code === "INSUFFICIENT_BALANCE", "Test 2b: Error code is INSUFFICIENT_BALANCE");

    const assessmentAfterBlock = await Assessment.findById(createdDraftId);
    assert(assessmentAfterBlock.status === "Draft", "Test 2c: Assessment remains in 'Draft' status");

    // ----------------------------------------------------
    // TEST 3: Validation on Incomplete Questions
    // ----------------------------------------------------
    // Create draft with incomplete coding question (< 2 sample cases)
    const invalidDraftRes = await fetch(`${baseUrl}/api/assessment/draft`, {
      method: "POST",
      headers: authHeaderA,
      body: JSON.stringify({
        title: "Invalid Question Assessment",
        jobRole: "Tester",
        sections: [{ name: "Sec 1", durationMinutes: 10, answerType: "Coding" }],
        questions: [
          {
            sectionIndex: 0,
            type: "Coding",
            title: "Flawed Problem",
            statement: "Missing test cases",
            codingData: {
              sampleCases: [{ input: "1", output: "1" }], // Only 1 sample case!
              hiddenTestCases: [], // No hidden cases!
            },
          },
        ],
      }),
    });
    const invalidDraftData = await invalidDraftRes.json();
    const invalidId = invalidDraftData.assessment._id;

    // Temporarily give company A ₹100 to test question validation
    await Company.findByIdAndUpdate(testCompanyA._id, { walletBalance: 100 });

    const publishInvalidRes = await fetch(`${baseUrl}/api/assessment/${invalidId}/publish`, {
      method: "POST",
      headers: authHeaderA,
    });
    assert(publishInvalidRes.status === 400, "Test 3: Publish fails (400) if coding question has < 2 sample cases or no hidden cases");

    // ----------------------------------------------------
    // TEST 4: Successful Publish with ₹100 Deduction
    // ----------------------------------------------------
    // Company A now has ₹100. Let's publish the valid draft `createdDraftId`!
    const res4 = await fetch(`${baseUrl}/api/assessment/${createdDraftId}/publish`, {
      method: "POST",
      headers: authHeaderA,
    });

    assert(res4.status === 200, "Test 4: Publishing valid assessment with ₹100 balance succeeds (200 OK)");
    const data4 = await res4.json();
    assert(data4.assessment?.status === "Published", "Test 4b: Status updated to 'Published'");
    assert(data4.assessment?.pricingRecord?.isPaid === true, "Test 4c: pricingRecord.isPaid is true");

    const companyAAfterPublish = await Company.findById(testCompanyA._id);
    assert(companyAAfterPublish.walletBalance === 0, "Test 4d: Wallet balance deducted by exactly ₹100 (now 0)");

    // ----------------------------------------------------
    // TEST 5: Publish Idempotency (Already Published)
    // ----------------------------------------------------
    // Give Company A ₹100 again and try publishing the same assessment a second time
    await Company.findByIdAndUpdate(testCompanyA._id, { walletBalance: 100 });

    const res5 = await fetch(`${baseUrl}/api/assessment/${createdDraftId}/publish`, {
      method: "POST",
      headers: authHeaderA,
    });

    assert(res5.status === 200, "Test 5: Re-publishing returns 200");
    const data5 = await res5.json();
    assert(data5.message.includes("already published"), "Test 5b: Returns 'already published' message");

    const companyAAfterRePublish = await Company.findById(testCompanyA._id);
    assert(companyAAfterRePublish.walletBalance === 100, "Test 5c: Balance NOT deducted a second time (remains ₹100)");

    // ----------------------------------------------------
    // TEST 6: Multi-Tenant Data Isolation
    // ----------------------------------------------------
    // Company B attempts to retrieve Company A's assessment
    const res6 = await fetch(`${baseUrl}/api/assessment/${createdDraftId}`, {
      headers: authHeaderB,
    });
    assert(res6.status === 404, "Test 6: Company B cannot access Company A's assessment (404 Not Found)");

    // Company B attempts to update status of Company A's assessment
    const res6b = await fetch(`${baseUrl}/api/assessment/${createdDraftId}/status`, {
      method: "PATCH",
      headers: authHeaderB,
      body: JSON.stringify({ status: "Closed" }),
    });
    assert(res6b.status === 404, "Test 6b: Company B cannot modify Company A's assessment (404 Not Found)");

    // ----------------------------------------------------
    // TEST 7: Status Transitions (Active, Closed, Archived)
    // ----------------------------------------------------
    const res7 = await fetch(`${baseUrl}/api/assessment/${createdDraftId}/status`, {
      method: "PATCH",
      headers: authHeaderA,
      body: JSON.stringify({ status: "Active" }),
    });
    assert(res7.status === 200, "Test 7: Company A updates status to 'Active'");
    const data7 = await res7.json();
    assert(data7.assessment?.status === "Active", "Test 7b: Status successfully updated to Active");

    // ----------------------------------------------------
    // TEST 8: List Assessments Scoped to Authenticated Company
    // ----------------------------------------------------
    const res8 = await fetch(`${baseUrl}/api/assessment`, {
      headers: authHeaderA,
    });
    assert(res8.status === 200, "Test 8: GET /api/assessment returns 200");
    const data8 = await res8.json();
    assert(
      data8.assessments.every((a) => a.companyId.toString() === testCompanyA._id.toString()),
      "Test 8b: List strictly contains only assessments owned by Company A"
    );

  } catch (err) {
    console.error("Phase 4 test error:", err);
    failed++;
  } finally {
    server.close();
    // Cleanup
    await Company.deleteMany({ _id: { $in: [testCompanyA._id, testCompanyB._id] } });
    await Assessment.deleteMany({ companyId: { $in: [testCompanyA._id, testCompanyB._id] } });
    await Question.deleteMany({ assessmentId: { $in: [createdDraftId] } });
    await WalletTransaction.deleteMany({ companyId: { $in: [testCompanyA._id, testCompanyB._id] } });
    await mongoose.disconnect();

    console.log("==========================================");
    console.log(`RESULTS: ${passed} Passed, ${failed} Failed`);
    console.log("==========================================");
    process.exit(failed === 0 ? 0 : 1);
  }
}

runPhase4Tests();
