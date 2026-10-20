# InterviewIQ: Project Status & Phase Verification Log

> **Current Target:** InterviewIQ — Company-Based Online Assessment Platform  
> **Last Verified At:** Phase 3 Completion  
> **Overall Test Suite Status:** 64 Passing, 0 Failing  

---

## 1. Phase Progress & Completion Matrix

| Phase | Description | Status | Verification Evidence |
| :--- | :--- | :--- | :--- |
| **Phase 1** | Project Foundation & Database Modeling | **COMPLETED** | MongoDB Atlas connected; all 8 domain schemas active and indexed; `server/tests/phase1.test.js` (16/16 passed). |
| **Phase 2** | Authentication & Landing Page | **COMPLETED** | Firebase Google auth; cryptographic token verification; multi-tenant `isCompanyAuth`; landing page with Card 1 & Card 2; `server/tests/phase1_http.test.js` (11/11 passed). |
| **Phase 3** | Wallet & Payments (Razorpay) | **COMPLETED** | Initial balance ₹0; server-generated orders; HMAC-SHA256 signature verification; webhook handler; atomic deductions; replay attack defense; `server/tests/phase3_wallet.test.js` (17/17 passed) & `server/tests/phase3_http.test.js` (20/20 passed). |
| **Phase 4** | Assessment Creation Wizard | *Pending Approval* | Will implement multi-step creator (Basic Info, Sections, MCQ & Coding questions) and wire assessment charge. |
| **Phase 5** | Candidate Invitations, Sets & Access Codes | *Upcoming* | Candidate CSV upload, Sets A/B/C mapping, hashed access codes, email dispatch. |
| **Phase 6** | Student Portal & Proctoring Engine | *Upcoming* | Access code verification, fullscreen enforcement, 3-strike tab-switch termination. |
| **Phase 7** | Sandboxed Execution, Auto-Save & Scoring | *Upcoming* | Isolated code runner (Java, Python, C++, JS), incremental answer persistence, scoring. |
| **Phase 8** | Recruitment Shortlisting & CSV Export | *Upcoming* | Configurable multi-stage filter pipeline, waterfall counts, formula-sanitized CSV export. |

---

## 2. Phase 3 Verification Details (Wallet & Payments)

### Verified Capabilities:
1. **Initial Wallet Balance:** Company documents initialize with exactly ₹0 (`min: 0`).
2. **Server-Side Order Generation (`POST /api/wallet/create-order`):**
   - Validates amount $\ge 100$ INR and currency `INR`.
   - Creates order with Razorpay SDK; records pending `created` transaction.
3. **Cryptographic Signature Verification (`POST /api/wallet/verify-payment`):**
   - Official Razorpay HMAC-SHA256 calculation: `crypto.createHmac("sha256", secret).update(order_id + "|" + payment_id).digest("hex")`.
   - Rejects tampered/forged signatures with `400 Bad Request`.
4. **Payment Status Confirmation:** Confirms `captured` status with Razorpay API before crediting.
5. **Replay & Idempotency Protection:**
   - Replaying the same order ID / payment ID does not credit the balance a second time.
   - Identified as `alreadyProcessed: true`.
6. **Webhook Signature Verification (`POST /api/wallet/webhook`):**
   - Express raw body capture (`req.rawBody`) enabled in `server/index.js`.
   - Validates `x-razorpay-signature` against webhook payload.
   - Idempotently credits wallet on `payment.captured` / `order.paid`.
7. **Race Condition Prevention on Concurrent Deductions:**
   - Atomic conditional update: `Company.findOneAndUpdate({ _id: companyId, walletBalance: { $gte: 100 } }, { $inc: { walletBalance: -100 } })`.
   - If balance is 100 and two concurrent requests arrive, exactly 1 succeeds and 1 fails with `402 Insufficient Balance`. Final balance is exactly 0, never negative.
8. **Assessment Creation Charge Service (`chargeAssessmentCreation`):**
   - Idempotent charge keyed by `idempotencyKey: assessment_charge_<assessmentId>`.
   - Charging the same assessment creation twice returns `alreadyCharged: true` and does not deduct funds twice.
9. **Tenant Isolation:**
   - Company A cannot access Company B's transaction history ledger (`getCompanyTransactions` strictly filters by `companyId: req.companyId`).

---

## 3. Test Suite Execution Summary

```bash
# Phase 1: Models & Middleware
cd server && node tests/phase1.test.js
# Result: 16 Passed, 0 Failed

# Phase 2: Auth & HTTP Endpoints
cd server && node tests/phase1_http.test.js
# Result: 11 Passed, 0 Failed

# Phase 3: Wallet Services, Race Conditions & Idempotency
cd server && node tests/phase3_wallet.test.js
# Result: 17 Passed, 0 Failed

# Phase 3: Wallet HTTP Endpoints, Webhook & Razorpay Verification
cd server && node tests/phase3_http.test.js
# Result: 20 Passed, 0 Failed

# Client Build Verification
cd client && npm run build
# Result: Built in 724ms, 0 errors
```
**Total Verified Tests: 64 Passing, 0 Failing.**
