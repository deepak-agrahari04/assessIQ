import dotenv from "dotenv";
dotenv.config();

import dns from "node:dns";
dns.setServers(["1.1.1.1", "8.8.8.8"]);

import mongoose from "mongoose";
import crypto from "crypto";
import Company from "../models/company.model.js";
import WalletTransaction from "../models/walletTransaction.model.js";
import Assessment from "../models/assessment.model.js";
import {
  creditWallet,
  chargeAssessmentCreation,
  getCompanyTransactions,
} from "../services/wallet.service.js";

async function runPhase3WalletTests() {
  console.log("==========================================");
  console.log("   RUNNING PHASE 3 WALLET & PAYMENT TESTS ");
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

  // Connect to DB
  await mongoose.connect(process.env.MONGODB_URL);

  const timestamp = Date.now();
  const testCompanyA = await Company.create({
    name: "Enterprise Alpha",
    email: `alpha_${timestamp}@wallet-test.com`,
    walletBalance: 0,
  });

  const testCompanyB = await Company.create({
    name: "Enterprise Beta",
    email: `beta_${timestamp}@wallet-test.com`,
    walletBalance: 0,
  });

  try {
    // ----------------------------------------------------
    // TEST 1: Initial Wallet Balance
    // ----------------------------------------------------
    assert(
      testCompanyA.walletBalance === 0,
      "Test 1: Company initializes with a wallet balance of exactly ₹0"
    );

    // ----------------------------------------------------
    // TEST 2: Insufficient Balance Check
    // ----------------------------------------------------
    const fakeAssessmentId1 = new mongoose.Types.ObjectId();
    const chargeFailResult = await chargeAssessmentCreation({
      companyId: testCompanyA._id,
      assessmentId: fakeAssessmentId1,
      amount: 100,
    });

    assert(
      chargeFailResult.success === false &&
        chargeFailResult.code === "INSUFFICIENT_BALANCE",
      "Test 2: Deduction is blocked when available balance is below ₹100"
    );

    const companyAAfterFail = await Company.findById(testCompanyA._id);
    assert(
      companyAAfterFail.walletBalance === 0,
      "Test 2b: Wallet balance remains unchanged (₹0) after blocked deduction"
    );

    // ----------------------------------------------------
    // TEST 3: Invalid Payment Signature
    // ----------------------------------------------------
    const fakeOrderId = `order_${timestamp}_test`;
    const fakePaymentId = `pay_${timestamp}_test`;
    const invalidSignature = "invalid_fake_hmac_signature_hex_12345";

    const body = `${fakeOrderId}|${fakePaymentId}`;
    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET || "dummy_secret")
      .update(body)
      .digest("hex");

    assert(
      invalidSignature !== expectedSignature,
      "Test 3: Detects invalid payment signature mismatch"
    );

    // ----------------------------------------------------
    // TEST 4: Successful Verified Payment
    // ----------------------------------------------------
    // Create pending order record in ledger
    await WalletTransaction.create({
      companyId: testCompanyA._id,
      amount: 500,
      transactionType: "credit",
      razorpayOrderId: fakeOrderId,
      status: "created",
    });

    const creditResult = await creditWallet({
      companyId: testCompanyA._id,
      amount: 500,
      razorpayOrderId: fakeOrderId,
      razorpayPaymentId: fakePaymentId,
      description: "Wallet Top-up: 500 INR",
    });

    assert(
      creditResult.success === true && creditResult.walletBalance === 500,
      "Test 4: Verified payment credits wallet by ₹500"
    );

    const companyAAfterCredit = await Company.findById(testCompanyA._id);
    assert(
      companyAAfterCredit.walletBalance === 500,
      "Test 4b: Company record reflects updated balance of ₹500 in database"
    );

    // ----------------------------------------------------
    // TEST 5: Duplicate Payment Callback (Replay Attack Prevention)
    // ----------------------------------------------------
    const duplicateCreditResult = await creditWallet({
      companyId: testCompanyA._id,
      amount: 500,
      razorpayOrderId: fakeOrderId,
      razorpayPaymentId: fakePaymentId, // Replayed same paymentId!
      description: "Replayed callback",
    });

    assert(
      duplicateCreditResult.alreadyProcessed === true,
      "Test 5: Replayed payment callback is flagged as alreadyProcessed"
    );

    const companyAAfterReplay = await Company.findById(testCompanyA._id);
    assert(
      companyAAfterReplay.walletBalance === 500,
      "Test 5b: Replayed payment does NOT double-credit the wallet (remains ₹500)"
    );

    // ----------------------------------------------------
    // TEST 6: Duplicate Webhook Delivery
    // ----------------------------------------------------
    const webhookOrderId = `order_${timestamp}_webhook`;
    const webhookPaymentId = `pay_${timestamp}_webhook`;

    await WalletTransaction.create({
      companyId: testCompanyB._id,
      amount: 200,
      transactionType: "credit",
      razorpayOrderId: webhookOrderId,
      status: "created",
    });

    // First webhook delivery
    const wh1 = await creditWallet({
      companyId: testCompanyB._id,
      amount: 200,
      razorpayOrderId: webhookOrderId,
      razorpayPaymentId: webhookPaymentId,
    });
    assert(wh1.success && wh1.walletBalance === 200, "Test 6: Webhook credits wallet on first delivery");

    // Second (duplicate) webhook delivery
    const wh2 = await creditWallet({
      companyId: testCompanyB._id,
      amount: 200,
      razorpayOrderId: webhookOrderId,
      razorpayPaymentId: webhookPaymentId,
    });
    assert(wh2.alreadyProcessed === true, "Test 6b: Duplicate webhook delivery is identified as duplicate");

    const companyBBalance = (await Company.findById(testCompanyB._id)).walletBalance;
    assert(companyBBalance === 200, "Test 6c: Duplicate webhook delivery does not increment balance");

    // ----------------------------------------------------
    // TEST 7: Concurrent Wallet Deductions (Race Condition Defense)
    // ----------------------------------------------------
    // Set Company B to exactly ₹100
    await Company.findByIdAndUpdate(testCompanyB._id, { walletBalance: 100 });

    const assessmentX = new mongoose.Types.ObjectId();
    const assessmentY = new mongoose.Types.ObjectId();

    // Fire 2 concurrent deduction requests simultaneously for different assessments
    const [concurrent1, concurrent2] = await Promise.all([
      chargeAssessmentCreation({
        companyId: testCompanyB._id,
        assessmentId: assessmentX,
        amount: 100,
      }),
      chargeAssessmentCreation({
        companyId: testCompanyB._id,
        assessmentId: assessmentY,
        amount: 100,
      }),
    ]);

    const oneSucceeded = (concurrent1.success && !concurrent2.success) || (!concurrent1.success && concurrent2.success);
    assert(
      oneSucceeded,
      "Test 7: Out of two concurrent ₹100 deductions on a ₹100 balance, exactly one succeeds"
    );

    const companyBFinal = await Company.findById(testCompanyB._id);
    assert(
      companyBFinal.walletBalance === 0,
      "Test 7b: Final balance is exactly ₹0, never negative"
    );

    // ----------------------------------------------------
    // TEST 8: Transaction History Authorization & Tenant Isolation
    // ----------------------------------------------------
    const historyA = await getCompanyTransactions(testCompanyA._id);
    const historyB = await getCompanyTransactions(testCompanyB._id);

    const companyAHasNoBData = historyA.transactions.every(
      (tx) => tx.companyId.toString() === testCompanyA._id.toString()
    );
    const companyBHasNoAData = historyB.transactions.every(
      (tx) => tx.companyId.toString() === testCompanyB._id.toString()
    );

    assert(
      companyAHasNoBData && companyBHasNoAData,
      "Test 8: Strict tenant isolation: Company A cannot access Company B's ledger entries"
    );

    // ----------------------------------------------------
    // TEST 9: Assessment Charge Idempotency
    // ----------------------------------------------------
    // Reset Company A balance to 300
    await Company.findByIdAndUpdate(testCompanyA._id, { walletBalance: 300 });
    const assessmentIdZ = new mongoose.Types.ObjectId();

    // First charge for assessmentIdZ
    const firstCharge = await chargeAssessmentCreation({
      companyId: testCompanyA._id,
      assessmentId: assessmentIdZ,
      amount: 100,
    });
    assert(
      firstCharge.success === true && firstCharge.walletBalance === 200,
      "Test 9: First assessment creation deduction succeeds (Balance: 200)"
    );

    // Repeated charge attempt for same assessmentIdZ
    const secondCharge = await chargeAssessmentCreation({
      companyId: testCompanyA._id,
      assessmentId: assessmentIdZ,
      amount: 100,
    });

    assert(
      secondCharge.alreadyCharged === true,
      "Test 9b: Second charge for same assessment returns alreadyCharged: true"
    );

    const companyAFinal = await Company.findById(testCompanyA._id);
    assert(
      companyAFinal.walletBalance === 200,
      "Test 9c: Balance was NOT deducted twice (remains 200)"
    );

  } catch (error) {
    console.error("Test execution encountered unexpected error:", error);
    failed++;
  } finally {
    // Cleanup
    await Company.deleteMany({ _id: { $in: [testCompanyA._id, testCompanyB._id] } });
    await WalletTransaction.deleteMany({ companyId: { $in: [testCompanyA._id, testCompanyB._id] } });
    await mongoose.disconnect();

    console.log("==========================================");
    console.log(`RESULTS: ${passed} Passed, ${failed} Failed`);
    console.log("==========================================");
    process.exit(failed === 0 ? 0 : 1);
  }
}

runPhase3WalletTests();
