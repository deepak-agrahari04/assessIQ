import dotenv from "dotenv";
dotenv.config();

import dns from "node:dns";
dns.setServers(["1.1.1.1", "8.8.8.8"]);

import mongoose from "mongoose";
import express from "express";
import cookieParser from "cookie-parser";
import authRouter from "../routes/auth.routes.js";
import userRouter from "../routes/user.route.js";
import Company from "../models/company.model.js";

async function runHttpTests() {
  console.log("==========================================");
  console.log("  RUNNING PHASE 1 HTTP ENDPOINT TESTS     ");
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

  process.env.ALLOW_MOCK_AUTH = "true";

  // Connect to DB
  await mongoose.connect(process.env.MONGODB_URL);

  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use("/api/auth", authRouter);
  app.use("/api/user", userRouter);

  const server = app.listen(0);
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const testEmail = `http_test_${Date.now()}@company-e2e.com`;

  try {
    // 1. Missing token on POST /api/auth/google -> 400
    const res1 = await fetch(`${baseUrl}/api/auth/google`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert(res1.status === 400, "POST /api/auth/google without token returns 400 Bad Request");

    // 2. Successful mock auth in test environment -> 200 and set-cookie
    const res2 = await fetch(`${baseUrl}/api/auth/google`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idToken: `mock_token_${testEmail}::EnterpriseTest`,
      }),
    });
    assert(res2.status === 200, "POST /api/auth/google with valid token returns 200 OK");
    const data2 = await res2.json();
    assert(data2.company?.email === testEmail, "Returns correct company profile");
    assert(data2.company?.walletBalance === 0, "Initial wallet balance is 0");

    const cookieHeader = res2.headers.get("set-cookie");
    assert(cookieHeader != null && cookieHeader.includes("token="), "Sets HTTP-only session cookie");

    const rawCookie = cookieHeader.split(";")[0];

    // 3. GET /api/auth/me with cookie -> 200
    const res3 = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: rawCookie },
    });
    assert(res3.status === 200, "GET /api/auth/me with session cookie returns 200 OK");
    const data3 = await res3.json();
    assert(data3.company?.email === testEmail, "GET /api/auth/me loads correct company");

    // 4. GET /api/auth/me without cookie -> 401
    const res4 = await fetch(`${baseUrl}/api/auth/me`);
    assert(res4.status === 401, "GET /api/auth/me without cookie returns 401 Unauthorized");

    // 5. GET /api/user/current-user (legacy compatibility) -> 200
    const res5 = await fetch(`${baseUrl}/api/user/current-user`, {
      headers: { Cookie: rawCookie },
    });
    assert(res5.status === 200, "GET /api/user/current-user returns 200 OK for backward compatibility");

    // 6. GET /api/auth/logout -> 200
    const res6 = await fetch(`${baseUrl}/api/auth/logout`);
    assert(res6.status === 200, "GET /api/auth/logout returns 200 OK");

    // Cleanup
    await Company.deleteOne({ email: testEmail });
    assert(true, "Test company record cleaned up");
  } catch (err) {
    console.error("HTTP test error:", err);
    failed++;
  } finally {
    server.close();
    await mongoose.disconnect();
    console.log("==========================================");
    console.log(`RESULTS: ${passed} Passed, ${failed} Failed`);
    console.log("==========================================");
    process.exit(failed === 0 ? 0 : 1);
  }
}

runHttpTests();
