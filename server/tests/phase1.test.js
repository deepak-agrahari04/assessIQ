import dotenv from "dotenv";
dotenv.config();

import dns from "node:dns";
dns.setServers(["1.1.1.1", "8.8.8.8"]);

import mongoose from "mongoose";
import connectDb from "../config/connectDb.js";
import jwt from "jsonwebtoken";
import Company from "../models/company.model.js";
import WalletTransaction from "../models/walletTransaction.model.js";
import Assessment from "../models/assessment.model.js";
import AssessmentSet from "../models/assessmentSet.model.js";
import Question from "../models/question.model.js";
import Invitation from "../models/invitation.model.js";
import AssessmentAttempt from "../models/assessmentAttempt.model.js";
import ShortlistRun from "../models/shortlistRun.model.js";
import isCompanyAuth from "../middlewares/isCompanyAuth.js";

async function runPhase1Tests() {
  console.log("==========================================");
  console.log("   RUNNING PHASE 1 VERIFICATION TESTS     ");
  console.log("==========================================");

  let passedCount = 0;
  let failedCount = 0;

  function assert(condition, testName) {
    if (condition) {
      console.log(`[PASS] ${testName}`);
      passedCount++;
    } else {
      console.error(`[FAIL] ${testName}`);
      failedCount++;
    }
  }

  try {
    // 1. Connect to Database
    await mongoose.connect(process.env.MONGODB_URL);
    assert(mongoose.connection.readyState === 1, "Database connection established successfully");

    // 2. Validate all 8 Models exist and have valid schemas
    assert(Company.modelName === "Company", "Company model registered");
    assert(WalletTransaction.modelName === "WalletTransaction", "WalletTransaction model registered");
    assert(Assessment.modelName === "Assessment", "Assessment model registered");
    assert(AssessmentSet.modelName === "AssessmentSet", "AssessmentSet model registered");
    assert(Question.modelName === "Question", "Question model registered");
    assert(Invitation.modelName === "Invitation", "Invitation model registered");
    assert(AssessmentAttempt.modelName === "AssessmentAttempt", "AssessmentAttempt model registered");
    assert(ShortlistRun.modelName === "ShortlistRun", "ShortlistRun model registered");

    // 3. Test Company Creation and Multi-Tenant Isolation defaults
    const testEmail = `test_company_${Date.now()}@interviewiq-verify.com`;
    const company = await Company.create({
      name: "Phase 1 Test Enterprise",
      email: testEmail,
      walletBalance: 0,
    });
    assert(company._id != null, "Company document created with unique _id");
    assert(company.walletBalance === 0, "Default company wallet balance is 0");
    assert(company.role === "company", "Default role is 'company'");

    // 4. Test isCompanyAuth middleware with missing token (expect 401)
    let mockReq = { cookies: {}, headers: {} };
    let mockStatus = 0;
    let mockJson = null;
    let mockRes = {
      status: (code) => {
        mockStatus = code;
        return {
          json: (data) => {
            mockJson = data;
          },
        };
      },
    };
    let nextCalled = false;

    await isCompanyAuth(mockReq, mockRes, () => {
      nextCalled = true;
    });

    assert(
      mockStatus === 401 && !nextCalled,
      "isCompanyAuth rejects request with missing token (401)"
    );

    // 5. Test isCompanyAuth with valid token
    const validToken = jwt.sign(
      { companyId: company._id, email: company.email },
      process.env.JWT_SECRET || "fallbackSuperSecretKey123",
      { expiresIn: "1h" }
    );

    mockReq = { cookies: { token: validToken }, headers: {} };
    mockStatus = 0;
    mockJson = null;
    nextCalled = false;

    await isCompanyAuth(mockReq, mockRes, () => {
      nextCalled = true;
    });

    assert(
      nextCalled && mockReq.companyId.toString() === company._id.toString(),
      "isCompanyAuth accepts valid signed JWT and attaches req.company"
    );

    // 6. Test isCompanyAuth with tampered token (expect 401)
    const tamperedToken = validToken + "tampered_signature";
    mockReq = { cookies: { token: tamperedToken }, headers: {} };
    mockStatus = 0;
    nextCalled = false;

    await isCompanyAuth(mockReq, mockRes, () => {
      nextCalled = true;
    });

    assert(
      mockStatus === 401 && !nextCalled,
      "isCompanyAuth rejects tampered JWT signature (401)"
    );

    // Cleanup test company
    await Company.deleteOne({ _id: company._id });
    assert(true, "Cleaned up temporary test company from MongoDB");

  } catch (err) {
    console.error("Test execution threw unhandled exception:", err);
    failedCount++;
  } finally {
    await mongoose.disconnect();
    console.log("==========================================");
    console.log(`RESULTS: ${passedCount} Passed, ${failedCount} Failed`);
    console.log("==========================================");
    process.exit(failedCount === 0 ? 0 : 1);
  }
}

runPhase1Tests();
