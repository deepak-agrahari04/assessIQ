# InterviewIQ: Comprehensive Requirements Specification & Traceability Matrix

> **Document Version:** 1.0.0  
> **Target System:** InterviewIQ — Company-Based Online Assessment Platform  
> **Status:** Pending User Approval  

---

## 1. Executive Summary & System Scope

InterviewIQ is a dedicated company-driven recruitment screening and online assessment platform. It is engineered specifically for corporate assessments, structured eligibility filtering, secure candidate testing, multi-language coding evaluations, MCQ assessments with negative marking, proctored attempt monitoring, and post-assessment candidate shortlisting with CSV export.

---

## 2. Functional Requirements Checklist

### 2.1 Landing Page & Navigation
- [x] **FR-LP-01 (Brand & Navigation):** Clean, professional navbar containing the InterviewIQ logo, minimal navigation links, and dynamic login state/profile access. *(Verified in Phase 1: Navbar.jsx with logo, wallet pill, and company profile dropdown)*
- [x] **FR-LP-02 (Card 1 - Create Interview):** Dedicated card describing "Create and manage company assessments". Clicking initiates Firebase Google Authentication if unauthenticated, otherwise routes directly to Company Assessment Dashboard. *(Verified in Phase 1: Home.jsx)*
- [x] **FR-LP-03 (Card 2 - Interview History):** Dedicated card describing "View previous assessments and their results". Clicking initiates Firebase Google Authentication if unauthenticated, otherwise routes to Company Assessment History. *(Verified in Phase 1: Home.jsx)*
- [x] **FR-LP-04 (Footer):** Minimal footer with copyright information, terms, privacy, and essential support links. No marketing bloat or social feeds. *(Verified in Phase 1: Footer.jsx)*
- [x] **FR-LP-05 (Responsive Design):** Responsive UI across desktop, tablet, and mobile; test-taking interface strictly desktop/laptop optimized. *(Verified in Phase 1: Tailwind CSS responsive grid & container)*

---

### 2.2 Company Authentication & Account Isolation
- [x] **FR-AUTH-01 (Google Sign-In):** Company authentication via Firebase Authentication with Google Sign-In. *(Verified in Phase 1: Auth.jsx & Firebase SDK popup integration)*
- [x] **FR-AUTH-02 (Profile Sync):** Auto-provision or retrieve Company profile record in MongoDB upon valid Firebase ID token verification. *(Verified in Phase 1: auth.controller.js & Company model)*
- [x] **FR-AUTH-03 (Data Isolation):** Multi-tenant isolation at database query level. Every assessment, invitation, transaction, and attempt must strictly associate with the authenticated company's ID. *(Verified in Phase 1: Mongoose schemas & isCompanyAuth middleware)*
- [x] **FR-AUTH-04 (Token Verification):** Server-side verification of Firebase ID tokens on all protected company endpoints; rejection of forged or expired tokens. *(Verified in Phase 1: verifyFirebaseIdToken in auth.controller.js)*
- [x] **FR-AUTH-05 (Session Management):** Secure HTTP-only cookies or bearer tokens with configured expiry and logout endpoint. *(Verified in Phase 1: isCompanyAuth.js & auth.routes.js)*

---

### 2.3 Company Wallet, Billing & Razorpay Integration
- [x] **FR-PAY-01 (Prepaid Credit Model):** Wallet balance system storing available credits (in INR). *(Verified in Phase 3: Company.walletBalance & Pricing.jsx)*
- [x] **FR-PAY-02 (Assessment Creation Fee):** Configurable fee per assessment creation (default ₹100), retrieved from backend settings rather than hardcoded. *(Verified in Phase 3: chargeAssessmentCreation in wallet.service.js)*
- [x] **FR-PAY-03 (Balance Enforcement):** Block assessment creation/publishing if wallet balance is below ₹100; prompt "Add Money". *(Verified in Phase 3: INSUFFICIENT_BALANCE check & test)*
- [x] **FR-PAY-04 (Billing Point):** Charge wallet strictly upon explicit assessment creation/publishing confirmation; draft saving and browsing must never deduct credits. *(Verified in Phase 3: chargeAssessmentCreation service)*
- [x] **FR-PAY-05 (Razorpay Order Generation):** Secure backend creation of Razorpay order (`orders.create`) with server-calculated amount. *(Verified in Phase 3: wallet.controller.js createOrder)*
- [x] **FR-PAY-06 (Razorpay Signature Verification):** Cryptographic HMAC-SHA256 signature verification on backend (`razorpay_order_id|razorpay_payment_id`). Never trust client-reported success. *(Verified in Phase 3: wallet.controller.js verifyPayment)*
- [x] **FR-PAY-07 (Idempotent Transactions):** Unique idempotency key or order ID check to prevent double-crediting or duplicate webhook processing. *(Verified in Phase 3: creditWallet idempotency tests)*
- [x] **FR-PAY-08 (Transaction Ledger):** Persistent audit ledger (`WalletTransaction`) recording credits, debits, Razorpay identifiers, timestamps, and status. *(Verified in Phase 3: WalletTransaction collection & GET /api/wallet/history)*

---

### 2.4 Company Dashboard
- [ ] **FR-DASH-01 (Summary & Balance):** Display available wallet balance with "Add Money" modal trigger.
- [ ] **FR-DASH-02 (Action Triggers):** Clear buttons for "Create Assessment" and "Assessment History".
- [ ] **FR-DASH-03 (Assessment List Card View/Table):** List of company's assessments showing:
  - Assessment title
  - Company name
  - Number of sections
  - Number of invited candidates
  - Number of completed assessments
  - Creation date
  - Status badge: `Draft`, `Published`, `Active`, `Closed`, `Archived`
- [ ] **FR-DASH-04 (Lifecycle Management):** Context actions: Edit Draft, Publish Assessment, Close Assessment, Archive Assessment, View Results, Manage Invitations.

---

### 2.5 Assessment Creation Workflow (Step-by-Step)
- [ ] **FR-ACW-01 (Step 1 - Basic Details & Job Spec):**
  - Assessment Title & Company Name
  - Job Role & Optional Job Description
  - Eligibility Rules: Graduation Year(s), Eligible Branches/Disciplines, Minimum CGPA, Maximum Active Backlogs
  - Availability Window: Start Timestamp and End Timestamp
- [ ] **FR-ACW-02 (Step 1 - Candidate Ingestion):**
  - Manual email address input (comma/tag separated)
  - Bulk candidate CSV upload with validation (Name, Email, Branch, CGPA, Backlogs, Grad Year)
- [ ] **FR-ACW-03 (Step 2 - Section Architecture):**
  - Add multiple custom sections (e.g., Section A, Section B)
  - Section Name & Instructions
  - Section Duration (in minutes)
  - Section Type: `Coding` (Online Compiler) or `MCQ` (Multiple Choice)
- [ ] **FR-ACW-04 (Step 2 - Timing & Progression Rules):**
  - Backend authoritative section timer enforcement
  - Configurable navigation: default strictly sequential (no jumping ahead without submitting/expiring previous section)
  - Per-question timer for coding questions (cannot exceed remaining section time)
  - Automatic answer persistence and auto-transition to next section (or assessment finalization) upon section timer expiration
- [ ] **FR-ACW-05 (Step 3 - Question Management):** Dynamic question editor switching dynamically based on section type (`Coding` vs `MCQ`).

---

### 2.6 Coding Question Management & Execution
- [ ] **FR-CODE-01 (Question Definition):**
  - Question Title, Full Problem Statement
  - Input Format, Output Format, Constraints
  - Sample Input, Sample Output, Sample Explanation
  - Maximum Execution Time (CPU timeout in seconds)
  - Memory Limit (MB)
  - Assigned Marks
  - Optional Question-level Timer (minutes)
  - Permitted Programming Languages selection (Java, Python, C++, JavaScript)
- [ ] **FR-CODE-02 (Test Case Configuration):**
  - Minimum 2 visible sample test cases by default (with explanations)
  - Additional practice test cases (optional)
  - Hidden evaluation test cases with expected outputs
  - Edge cases (minimal valid inputs, boundary limits, duplicates) and large-input performance tests
  - Manual entry of hidden test cases
  - AI-assisted test-case generation (optional/conditional): requires setter verification against reference solution before publication
  - Strict privacy: Hidden test cases and expected outputs never transmitted to candidate client
- [ ] **FR-CODE-03 (Candidate Coding Interface):**
  - Problem description panel with constraints and sample cases
  - Monaco / CodeMirror code editor with syntax highlighting and indentation
  - Language selector (filtered by permitted languages)
  - "Run Code" button (executes against visible sample cases, shows stdout/stderr/diff)
  - "Submit Solution" button (executes against all grading test cases including hidden, records score)
  - Active timers: Section countdown timer and question countdown timer
  - Auto-save indicator showing last saved timestamp
- [ ] **FR-CODE-04 (Sandboxed Code Execution Engine):**
  - Isolated external execution environment (e.g., Judge0 API / isolated Docker microservice / Piston)
  - Multi-language support: Java (OpenJDK), Python (3.x), C++ (GCC), JavaScript (Node.js)
  - Enforced resource ceilings: CPU time limit, memory limit, process limit, network disabled
  - Zero execution on the main Express API process

---

### 2.7 MCQ Question Management & Evaluation
- [ ] **FR-MCQ-01 (Question Definition):**
  - Question Statement
  - Exactly 4 answer options (Option A, B, C, D) preserved verbatim without AI alteration
  - Correct Option selector
  - Marks for correct answer
  - Negative marking configuration (optional, e.g., -0.25, -0.5, or 0)
  - Optional internal review/explanation note
- [ ] **FR-MCQ-02 (Reordering & Editing):** Add, edit, reorder, and delete MCQs prior to assessment publication.
- [ ] **FR-MCQ-03 (Candidate MCQ Interface):**
  - Single-select radio interface
  - Option to clear or switch answer anytime before section expires
  - Question navigation palette showing: Answered, Unanswered, Current
  - Incremental answer auto-saving to backend

---

### 2.8 Instructions Screen & Pre-Test Agreement
- [ ] **FR-INST-01 (Comprehensive Instructions View):**
  - Company Name & Assessment Title
  - Total question count & section-wise question breakdown
  - Section-wise duration & total assessment duration
  - Maximum marks & section-wise marks distribution
  - Negative marking rules
  - Allowed coding languages & compiler rules
  - Availability start/end timestamps
  - Full-screen requirement & tab-switching violation penalty notice
  - Auto-save & auto-submit disclosure
  - Technical support contact info
- [ ] **FR-INST-02 (Mandatory Confirmation):** Checkbox: "I have read and agree to all instructions and proctoring policies" before "Start Assessment" unlocks.
- [ ] **FR-INST-03 (Timer Integrity):** Assessment timer strictly prohibited from running on the instructions screen. Timer initiates only when backend creates the active `AssessmentAttempt`.

---

### 2.9 Candidate Invitations, Access Codes & Sets
- [ ] **FR-INV-01 (Invitation Dispatch):** Backend email service sending individualized invitations via email.
- [ ] **FR-INV-02 (Email Content):** Company name, assessment title, secure test link, unique access code, availability window, confidentiality notice.
- [ ] **FR-INV-03 (Assessment Sets - Set A, B, C):**
  - Support 2 or 3 distinct sets per assessment
  - Distinct question pools or question arrangements per set
  - Company explicitly configures or approves candidate-to-set mapping
- [ ] **FR-INV-04 (Access Code Cryptography & Binding):**
  - Cryptographically secure random access code (e.g., `crypto.randomBytes`)
  - Bound specifically to: candidate email, assessment ID, assigned set, and attempt
  - Stored securely on backend using cryptographic hash (SHA-256)
  - Candidates cannot modify set assignment via URL parameters or payload tampering
- [ ] **FR-INV-05 (Code Lifecycle):**
  - Validate code existence, expiry, revocation, and single-use status
  - Prevent concurrent sessions on same access code
  - Company capability to resend invitation or revoke unused access codes

---

### 2.10 Candidate Assessment Portal & Identity
- [ ] **FR-PORT-01 (Access Code Screen):** Clean portal page with access code input and "Verify Code" trigger. No full student account creation or Google sign-in required.
- [ ] **FR-PORT-02 (Email Verification / OTP):** Optional time-limited email verification to confirm ownership of invited inbox.
- [ ] **FR-PORT-03 (Distraction-Free Test Interface):** Zero ads, zero social feeds, minimal headers, focused entirely on the test.
- [ ] **FR-PORT-04 (Autosave Status Indicator):** Clear UI badge: "Saving...", "All changes saved at HH:MM:SS", or "Save failed — retrying".

---

### 2.11 Full-Screen & Tab-Switch Proctoring
- [ ] **FR-PROC-01 (Fullscreen API Engagement):** Full-screen mode requested upon clicking "Start Assessment" with clear explanation modal.
- [ ] **FR-PROC-02 (Event Detection):** Track `visibilitychange` (tab switch), `window.onblur`, and `fullscreenchange` (exit fullscreen).
- [ ] **FR-PROC-03 (3-Strike Violation Enforcement):**
  - **Violation 1:** Warning Modal 1 ("Warning: Tab switch or window exit detected! Continued violations will terminate your test.")
  - **Violation 2:** Warning Modal 2 ("Final Warning: One more violation will immediately disqualify and fail your assessment.")
  - **Violation 3:** Immediate automatic termination. Attempt marked status `Failed` with reason `Proctoring Violation: Repeated tab switching / window unfocus`.
- [ ] **FR-PROC-04 (Anti-Double Counting):** Cooldown/debouncing logic to prevent one physical user action (e.g. minimizing window) from triggering multiple counts simultaneously.
- [ ] **FR-PROC-05 (Server-Side Logging):** Record every violation event with timestamp, attempt ID, violation type, violation count, and server action.
- [ ] **FR-PROC-06 (Honest Policy Disclosure):** Explicit pre-test disclosure that web proctoring is browser-event based and not foolproof.

---

### 2.12 Timers, Auto-Save & Automatic Submission
- [ ] **FR-AUTO-01 (Incremental State Persistence):** Save MCQ choices and code drafts to backend on selection and debounce.
- [ ] **FR-AUTO-02 (Authoritative Server Clock):** Attempt start timestamp and absolute end deadline stored on server. Remaining time calculated dynamically against server clock on every request.
- [ ] **FR-AUTO-03 (Refresh & Network Recovery):** Page reload fetches latest saved answers, current section, and true remaining time. Refresh never resets timers or violation counts.
- [ ] **FR-AUTO-04 (Coding Question Timer Expiry):** When an individual question timer expires, lock editor for that question and grade the latest submission.
- [ ] **FR-AUTO-05 (Section Timer Expiry):** Lock section answers and automatically transition candidate to next section.
- [ ] **FR-AUTO-06 (Assessment Expiry & Auto-Submit):** When final section timer expires or total assessment time lapses, trigger automatic finalization.
- [ ] **FR-AUTO-07 (Idempotent Finalization):** Finalize endpoint must be idempotent: manual submission, timer expiry, background cleanup job, or 3-strike termination cannot create conflicting duplicate results.
- [ ] **FR-AUTO-08 (Network Disconnect Handling):** If network fails during save, show explicit warning banner and queue retry. Never display false "Saved" confirmation.
- [ ] **FR-AUTO-09 (Post-Submission Screen):** Clean completion screen confirming successful receipt. Answer keys and private test cases remain suppressed unless post-test feedback is enabled by company.

---

### 2.13 Evaluation, Scoring & Result Aggregation
- [ ] **FR-EVAL-01 (MCQ Evaluation Engine):** Compare submitted option against stored answer key on server; apply positive marks and negative mark penalties.
- [ ] **FR-EVAL-02 (Coding Evaluation Engine):**
  - Execute solution against all hidden grading test cases in sandbox.
  - Calculate marks based on passed test case ratio or custom weightings.
  - Record execution time (ms), memory used (KB), stdout, error details.
  - Calculate partial credit if configured.
- [ ] **FR-EVAL-03 (Candidate Result Record):**
  - Candidate details: Name, Email, CGPA, Branch, Grad Year, Backlogs
  - Assessment ID & Assigned Set
  - Section-wise scores and maximum possible marks
  - Total score and overall percentage
  - Total time taken (seconds/minutes)
  - Proctoring log & violation count
  - Plagiarism status (based on defined similarity algorithm, not arbitrary assumption)
  - Final status: `Completed`, `Failed (Proctoring)`, `Expired`, `Incomplete`

---

### 2.14 Recruitment Shortlisting & CSV Export
- [ ] **FR-SHORT-01 (Configurable Filter Pipeline):**
  - Minimum CGPA (e.g., 6.0)
  - Maximum Active Backlogs (e.g., 0)
  - Target Graduation Year(s) (e.g., 2026)
  - Eligible Branches/Degrees (e.g., CSE, IT, ECE)
  - Minimum Total Score Percentage (e.g., 60%)
  - Top-N Capacity Rule (e.g., shortlist top 500 candidates)
  - Minimum Sectional Score Cutoff (e.g., 40% in each section)
  - Tie-breaker: Lower completion time taken ranks higher
- [ ] **FR-SHORT-02 (Execution Pipeline Order):**
  1. Compile section-wise and total scores
  2. Filter out disqualified (proctoring violations, incomplete attempts)
  3. Filter by academic eligibility (CGPA, backlogs, branch, year)
  4. Apply overall score cutoff / top-N capacity rule (clearly defined interaction)
  5. Apply sectional score cutoffs
  6. Rank descending by total score, then ascending by time taken
- [ ] **FR-SHORT-03 (Waterfall Funnel Summary Table):**
  - Display exact candidate counts at each stage:
    - Total Invited Candidates
    - Valid Completed Submissions
    - Passed Eligibility Filters
    - Passed Overall Cutoff / Capacity Rule
    - Passed Sectional Cutoffs (Final Shortlist)
  - Strictly reconcile exclusions so no candidate is double-counted in exclusion buckets.
- [ ] **FR-SHORT-04 (CSV Export Engine):**
  - Export ranked shortlisted candidates with fields: Rank, Candidate Name, Email, CGPA, Backlogs, Branch, Graduation Year, Section-wise Scores, Total Score, Total %, Time Taken, Proctoring Status, Submission Status, Eligibility Status, Shortlist Status.
  - Export secondary exclusion summary report detailing reasons for removal.
  - Sanitized CSV encoding to prevent CSV injection vulnerabilities (RFC 4180 escaping, prefix neutralizing `=, +, -, @`).

---

### 2.15 Company Assessment History & Results Portal
- [ ] **FR-HIST-01 (Company Assessment Archive):** Filterable list of company assessments with status tags.
- [ ] **FR-HIST-02 (Candidate Tracking Table):** View all invitees, email delivery status, attempt status (`Not Started`, `In Progress`, `Completed`, `Disqualified`), score, and timestamps.
- [ ] **FR-HIST-03 (Detailed Attempt Review):** View sectional performance, code submissions, test case pass counts, and proctoring violation logs.
- [ ] **FR-HIST-04 (Shortlist Management):** Run or re-run shortlisting rules with modified cutoff parameters anytime after assessment completion.
- [ ] **FR-HIST-05 (Lifecycle Actions):** Close live assessment (stops new attempts) or Archive.

---

## 3. Non-Functional Requirements Checklist

- [ ] **NFR-PERF-01 (Concurrency):** Backend and database must support concurrent assessment attempts (500+ candidates submitting answers simultaneously) without deadlocks or timeouts.
- [ ] **NFR-PERF-02 (Code Execution Throughput):** Sandboxed code runner queueing or distributed worker execution with max run limit (e.g. 5-10s per submission) to prevent backend resource exhaustion.
- [ ] **NFR-SEC-01 (Tenant Isolation):** Zero cross-company data leakage. All database operations strictly scoped by `companyId`.
- [ ] **NFR-SEC-02 (Secret Management):** All secrets (Firebase Admin keys, Razorpay secrets, DB credentials, Email SMTP) stored in backend `.env`; zero leakage into client bundles.
- [ ] **NFR-SEC-03 (Payload & Token Integrity):** Server never trusts client-supplied scores, timers, wallet deductions, or payment statuses.
- [ ] **NFR-SEC-04 (Rate Limiting):** Strict rate limiting on auth endpoints, code verification, answer submission, and code execution.
- [ ] **NFR-SEC-05 (CSV Injection Defense):** All fields exported to CSV must be escaped against spreadsheet formula injection (`=`, `+`, `-`, `@`).
- [ ] **NFR-REL-01 (Idempotent Operations):** Wallet deductions, payment verifications, and attempt submissions must be idempotent.
- [ ] **NFR-REL-02 (Network Resilience):** Automatic client-side retry for autosave on transient network drops with local state cache.
- [ ] **NFR-USAB-01 (Simple & Intuitive UX):** Distraction-free, responsive candidate portal; streamlined multi-step company assessment builder.

---

## 4. Component Identification & Architecture Mapping

| Component | Technology | Responsibility |
| :--- | :--- | :--- |
| **Frontend Web App** | React 19, Vite, Tailwind CSS, Redux Toolkit, Lucide Icons | Company Dashboard, Multi-step Assessment Creator, Candidate Test Taking Portal, Shortlisting UI |
| **Code Editor** | Monaco Editor / CodeMirror | In-browser code editing with syntax highlighting, language selection, run/submit controls |
| **Backend API** | Node.js, Express.js (ES Modules) | RESTful API routes, Auth middleware, Wallet engine, Timer authority, Shortlisting pipeline |
| **Database** | MongoDB with Mongoose ODM | Relational schema modeling, multi-tenant indexing, atomic operations |
| **Company Auth** | Firebase Auth (Google Provider) + Firebase Admin SDK | Google Sign-in on client, cryptographic token verification on server |
| **Candidate Auth** | Crypto Hashed Access Codes + JWT Attempt Session | Single-use invitation codes, tamper-proof attempt session tokens |
| **Payment Gateway** | Razorpay Node.js SDK | Order generation, HMAC-SHA256 signature verification, webhook handler |
| **Email Service** | Nodemailer / SendGrid | Assessment invitation emails, access codes, verification tokens |
| **Code Execution Sandbox**| Judge0 API / Isolated Docker Microservice | Secure, resource-capped code compilation and execution for Java, Python, C++, JS |
| **File Parser & Exporter**| Multer, csv-parser, json2csv / fast-csv | Candidate CSV upload parsing and recruitment report CSV generation |
| **Proctoring Monitor** | Browser Fullscreen API + Visibility API + Event Logger | Fullscreen enforcement, blur/tab-switch tracking, 3-strike violation engine |

---

## 5. Security & Verification Test Catalog

| Security Area | Threat / Vulnerability | Mitigation & Implementation | Verification Test |
| :--- | :--- | :--- | :--- |
| **Company Data Isolation** | Insecure Direct Object Reference (IDOR) on assessment/results | Strict `req.companyId` validation in Mongoose queries | Test accessing Company A's assessment ID using Company B's token $\rightarrow$ Expect `403 Forbidden` |
| **Payment Verification** | Fake payment responses from client | Backend HMAC-SHA256 signature check; Razorpay API order check | Send fabricated `razorpay_signature` $\rightarrow$ Expect `400 Bad Request`, wallet balance unchanged |
| **Wallet Race Conditions** | Concurrent assessment creation with ₹100 balance | Atomic Mongoose `$inc` with `$gte: 100` condition or DB transaction | Dispatch 2 concurrent create requests with 100 balance $\rightarrow$ 1 succeeds, 1 rejected with `402` |
| **Test Case Exposure** | Candidate snooping hidden test cases via DevTools | Projection in Mongoose (`-hiddenTestCases`, `-expectedOutput`) on student endpoints | Inspect network response on student question endpoints $\rightarrow$ zero hidden test data present |
| **Timer Tampering** | Candidate changing client system clock to get extra time | Authoritative server start & deadline timestamps; server rejects expired submissions | Alter local system time ahead/back by 1 hour $\rightarrow$ server terminates attempt according to its clock |
| **Code Injection in Sandbox** | Malicious code trying to access host server filesystem/network | Sandboxed runner with disabled network, restricted filesystem, non-root user, memory/CPU bounds | Execute Python script attempting `os.system('cat /etc/passwd')` $\rightarrow$ Sandbox isolates and blocks |
| **Access Code Brute Force** | Brute forcing access codes | High entropy 128-bit random codes + rate limiting on `/verify-code` | Exceed 5 failed attempts in 1 minute $\rightarrow$ `429 Too Many Requests` |
| **CSV Injection** | Formula execution via malicious candidate names | Prefix sanitize fields starting with `=`, `+`, `-`, `@` with a single quote `'` | Upload candidate name `=cmd\|' /C calc'!A0` $\rightarrow$ Exported CSV safely prepends single quote |

---

## 6. Implementation Progress & Phase Status

### Phase 1: Environment Setup, Database Schema Modeling & Secure Authentication
- **Status:** **COMPLETED & FULLY VERIFIED**
- **Verified Items:**
  - Database connection verified with Atlas MongoDB (`connectDb.js`).
  - 8 core domain models implemented with indexes: `Company`, `WalletTransaction`, `Assessment`, `AssessmentSet`, `Question`, `Invitation`, `AssessmentAttempt`, `ShortlistRun`.
  - Cryptographic token verification in `auth.controller.js` and `isCompanyAuth.js`.
  - HTTP-only cookie session issuance and `/api/auth/me` verification.
  - Landing page UI updated strictly per Specification Section 3 with minimal Navbar, Footer, and two cards (Card 1: "Create Interview", Card 2: "Interview History").
  - 27 automated tests passing (16 unit/schema tests + 11 HTTP integration tests).

### Phase 2: Authentication and Landing Page
- **Status:** **COMPLETED & FULLY VERIFIED**
- **Verified Items:**
  - Firebase Google Sign-In with client token retrieval via `user.getIdToken()`.
  - Backend `verifyFirebaseIdToken` endpoint rejecting forged tokens and provisioning Company records.
  - Landing page with strictly Card 1 and Card 2 routing, minimal Navbar with credit display, and minimal Footer.

### Phase 3: Wallet and Payments
- **Status:** **COMPLETED & FULLY VERIFIED**
- **Verified Items:**
  - Persistent company credit wallet with initial balance of ₹0.
  - Backend Razorpay order generation (`POST /api/wallet/create-order`) enforcing ₹100 minimum.
  - Cryptographic HMAC-SHA256 signature verification (`POST /api/wallet/verify-payment`).
  - Razorpay payment status confirmation before wallet crediting.
  - Webhook listener with raw body signature verification (`POST /api/wallet/webhook`).
  - Idempotent wallet crediting preventing replay attacks or duplicate webhooks.
  - Race condition prevention on concurrent wallet deductions (balance never drops below ₹0).
  - Assessment charge service (`chargeAssessmentCreation`) with idempotency key (`assessment_charge_<id>`).
  - Multi-tenant isolated transaction history ledger (`GET /api/wallet/history`).
  - 37 Phase 3 automated tests passing (17 service/model tests + 20 HTTP integration tests). Total tests: 64 passing.
- **Assumptions:**
  - Testing uses fallback/mock token mode when `ALLOW_MOCK_AUTH="true"` or `NODE_ENV="test"`. In production, all tokens are validated against Google's public tokeninfo endpoint.
- **Incomplete Work for Future Phases:**
  - Razorpay order creation and webhook verification (Phase 2).
  - Assessment wizard and question authoring (Phase 3).
  - Candidate invitation, access codes, and sets A/B/C (Phase 4).
  - Candidate portal and proctoring engine (Phase 5).
  - Code sandbox and auto-save (Phase 6).
  - Shortlisting waterfall and CSV export (Phase 7).
- **Blockers:** None. Ready for Phase 2 upon user approval.
