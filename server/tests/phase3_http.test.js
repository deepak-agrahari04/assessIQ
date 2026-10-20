import dotenv from "dotenv";
dotenv.config();

process.env.NODE_ENV = "test";
process.env.ALLOW_MOCK_PAYMENT = "true";

import dns from "node:dns";
dns.setServers(["1.1.1.1", "8.8.8.8"]);

import mongoose from "mongoose";
import express from "express";
import cookieParser from "cookie-parser";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import walletRouter from "../routes/wallet.routes.js";
import Company from "../models/company.model.js";
import WalletTransaction from "../models/walletTransaction.model.js";

async function runWalletHttpTests() {
  console.log("==========================================");
  console.log("  RUNNING PHASE 3 WALLET HTTP TESTS       ");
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
  app.use(
    express.json({
      verify: (req, res, buf) => {
        req.rawBody = buf;
      },
    })
  );
  app.use(cookieParser());
  app.use("/api/wallet", walletRouter);

  const server = app.listen(0);
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const timestamp = Date.now();
  const testCompany = await Company.create({
    name: "HTTP Wallet Enterprise",
    email: `http_wallet_${timestamp}@test.com`,
    walletBalance: 0,
  });

  const sessionToken = jwt.sign(
    { companyId: testCompany._id, email: testCompany.email },
    process.env.JWT_SECRET || "fallbackSuperSecretKey123",
    { expiresIn: "1h" }
  );

  const authHeader = {
    Cookie: `token=${sessionToken}`,
    "Content-Type": "application/json",
  };

  try {
    // 1. Unauthenticated request to /api/wallet/create-order -> 401
    const res1 = await fetch(`${baseUrl}/api/wallet/create-order`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: 200 }),
    });
    assert(res1.status === 401, "Test 1: Unauthenticated create-order is rejected with 401");

    // 2. Authenticated request with amount < 100 -> 400
    const res2 = await fetch(`${baseUrl}/api/wallet/create-order`, {
      method: "POST",
      headers: authHeader,
      body: JSON.stringify({ amount: 50 }),
    });
    assert(res2.status === 400, "Test 2: Amount < 100 is rejected with 400 Bad Request");

    // 3. Authenticated request with valid amount -> 200
    const res3 = await fetch(`${baseUrl}/api/wallet/create-order`, {
      method: "POST",
      headers: authHeader,
      body: JSON.stringify({ amount: 500 }),
    });
    assert(res3.status === 200, "Test 3: Valid top-up amount creates Razorpay order (200 OK)");
    const data3 = await res3.json();
    assert(data3.order?.id != null, "Test 3b: Response contains Razorpay order ID");
    const orderId = data3.order.id;

    // 4. Verify payment with forged signature -> 400
    const paymentId = `pay_mock_${timestamp}`;
    const forgedSignature = "forged_signature_12345";
    const res4 = await fetch(`${baseUrl}/api/wallet/verify-payment`, {
      method: "POST",
      headers: authHeader,
      body: JSON.stringify({
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: forgedSignature,
      }),
    });
    assert(res4.status === 400, "Test 4: Tampered signature is rejected with 400");

    // 5. Verify payment with valid HMAC signature -> 200
    const validBody = `${orderId}|${paymentId}`;
    const validSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(validBody)
      .digest("hex");

    const res5 = await fetch(`${baseUrl}/api/wallet/verify-payment`, {
      method: "POST",
      headers: authHeader,
      body: JSON.stringify({
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSignature,
        isMockTest: true,
      }),
    });
    assert(res5.status === 200, "Test 5: Valid HMAC signature verified and credited (200 OK)");
    const data5 = await res5.json();
    assert(data5.walletBalance === 500, "Test 5b: Returned balance is updated to ₹500");

    // 6. Replay same payment verification -> 200, but already processed
    const res6 = await fetch(`${baseUrl}/api/wallet/verify-payment`, {
      method: "POST",
      headers: authHeader,
      body: JSON.stringify({
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSignature,
        isMockTest: true,
      }),
    });
    assert(res6.status === 200, "Test 6: Replayed payment returns 200");
    const data6 = await res6.json();
    assert(data6.walletBalance === 500, "Test 6b: Balance does NOT double-credit on replay");

    // 7. GET /api/wallet/balance -> 200
    const res7 = await fetch(`${baseUrl}/api/wallet/balance`, {
      headers: authHeader,
    });
    assert(res7.status === 200, "Test 7: GET /api/wallet/balance returns 200");
    const data7 = await res7.json();
    assert(data7.walletBalance === 500, "Test 7b: Correct balance returned (₹500)");

    // 8. GET /api/wallet/history -> 200
    const res8 = await fetch(`${baseUrl}/api/wallet/history`, {
      headers: authHeader,
    });
    assert(res8.status === 200, "Test 8: GET /api/wallet/history returns 200");
    const data8 = await res8.json();
    assert(data8.transactions.length >= 1, "Test 8b: History contains ledger transactions");

    // 9. Webhook with invalid signature -> 400
    const webhookPayload = JSON.stringify({ event: "payment.captured" });
    const res9 = await fetch(`${baseUrl}/api/wallet/webhook`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": "bad_signature",
      },
      body: webhookPayload,
    });
    assert(res9.status === 400, "Test 9: Webhook with invalid signature returns 400");

    // 10. Webhook with valid signature -> 200
    const webhookSecret =
      process.env.RAZORPAY_WEBHOOK_SECRET || process.env.RAZORPAY_KEY_SECRET;
    const validWhSig = crypto
      .createHmac("sha256", webhookSecret)
      .update(webhookPayload)
      .digest("hex");

    const res10 = await fetch(`${baseUrl}/api/wallet/webhook`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": validWhSig,
      },
      body: webhookPayload,
    });
    assert(res10.status === 200, "Test 10: Webhook with valid HMAC signature returns 200 OK");

    // 11. Deduct assessment charge when balance is sufficient (500 -> 400)
    const assessmentId1 = new mongoose.Types.ObjectId();
    const res11 = await fetch(`${baseUrl}/api/wallet/charge-assessment`, {
      method: "POST",
      headers: authHeader,
      body: JSON.stringify({ assessmentId: assessmentId1 }),
    });
    assert(res11.status === 200, "Test 11: Assessment fee deduction of ₹100 succeeds (200 OK)");
    const data11 = await res11.json();
    assert(data11.walletBalance === 400, "Test 11b: Balance reduced from 500 to 400");

    // 12. Assessment charge idempotency via API
    const res12 = await fetch(`${baseUrl}/api/wallet/charge-assessment`, {
      method: "POST",
      headers: authHeader,
      body: JSON.stringify({ assessmentId: assessmentId1 }),
    });
    assert(res12.status === 200, "Test 12: Repeated assessment fee deduction returns 200");
    const data12 = await res12.json();
    assert(data12.alreadyCharged === true, "Test 12b: Flagged as alreadyCharged");
    assert(data12.walletBalance === 400, "Test 12c: Balance remains ₹400 (not deducted twice)");

  } catch (err) {
    console.error("HTTP test error:", err);
    failed++;
  } finally {
    server.close();
    await Company.deleteOne({ _id: testCompany._id });
    await WalletTransaction.deleteMany({ companyId: testCompany._id });
    await mongoose.disconnect();

    console.log("==========================================");
    console.log(`RESULTS: ${passed} Passed, ${failed} Failed`);
    console.log("==========================================");
    process.exit(failed === 0 ? 0 : 1);
  }
}

runWalletHttpTests();
