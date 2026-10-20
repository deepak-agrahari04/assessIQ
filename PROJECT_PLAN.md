# InterviewIQ: Detailed Implementation Plan & Architecture Blueprint

> **Target Platform:** InterviewIQ — Company-Based Online Assessment Platform  
> **Document:** PROJECT_PLAN.md  
> **Version:** 1.0.0  
> **Status:** Pending User Approval  

---

## 1. System Architecture & High-Level Flow

InterviewIQ is architected as a decoupled, multi-tenant assessment platform comprising a React frontend and an Express/Node.js backend, backed by MongoDB and integrated with Razorpay, Firebase Authentication, an external sandboxed code execution service, and an email delivery service.

```mermaid
flowchart TD
    subgraph Frontend [Client Web Application (React + Vite)]
        LP[Landing Page]
        CD[Company Dashboard & Assessment Builder]
        CP[Candidate Portal & Assessment Engine]
        SR[Shortlisting & Analytics UI]
    end

    subgraph Backend [Backend API (Node.js + Express)]
        AuthMid[Auth & Tenant Isolation Middleware]
        PayCtrl[Wallet & Razorpay Controller]
        AssessCtrl[Assessment & Sets Controller]
        AttemptCtrl[Candidate Session & Auto-Save Controller]
        ProctorCtrl[Proctoring Violation Monitor]
        ShortlistCtrl[Shortlisting & CSV Exporter]
        JudgeAdapter[Code Execution Sandbox Adapter]
    end

    subgraph External [External Services & Infrastructure]
        Firebase[Firebase Auth / Google Sign-In]
        Razorpay[Razorpay Gateway]
        Sandbox[Sandboxed Code Runner (Judge0 / Isolated Sandbox)]
        EmailSvc[SMTP / Nodemailer Email Service]
        Mongo[(MongoDB Database)]
    end

    LP -->|Google Sign-In| Firebase
    Firebase -->|ID Token| AuthMid
    CD --> PayCtrl
    PayCtrl --> Razorpay
    CD --> AssessCtrl
    AssessCtrl --> Mongo
    AssessCtrl -->|Email Invites| EmailSvc
    CP -->|Access Code| AttemptCtrl
    CP -->|Heartbeat / Autosave| AttemptCtrl
    CP -->|Run Code / Submit| JudgeAdapter
    JudgeAdapter --> Sandbox
    CP -->|Violations| ProctorCtrl
    SR --> ShortlistCtrl
    ShortlistCtrl --> Mongo
```

---

## 2. Existing Codebase Analysis & Reusability Audit

We have examined the existing `interviewIQ` repository (`c:\Users\dell\Desktop\interviewIQ`). Below is the reusability audit:

### 2.1 Reusable Components & Libraries
1. **Frontend Styling & Core Tooling:**
   - React 19, Vite 8, Tailwind CSS, Redux Toolkit, React Router v7.
   - `client/src/utils/firebase.js`: Working Firebase client configuration with Google Auth provider.
   - Recharts & Progress Bars: Can be repurposed for dashboard candidate analytics and shortlisting score funnels.
2. **Backend Infrastructure:**
   - Express 5.x, Mongoose 9.x, cookie-parser, cors, dotenv.
   - `server/config/connectDb.js`: Established MongoDB connection logic.
   - `server/config/token.js`: JWT token generator.
   - `server/services/razorpay.service.js`: Configured Razorpay instance.
   - `server/controllers/payment.controller.js`: Base order creation and HMAC verification.

### 2.2 Modifications & Enhancements Required
1. **Multi-Tenant Company Auth (`server/controllers/auth.controller.js`):**
   - Must transition from trusting unverified client body `{name, email}` to verifying Firebase ID tokens server-side via `firebase-admin` (or Google public key token verification).
   - Ensure User / Company model has explicit company fields and wallet balance tracking.
2. **Payment & Wallet Controller (`server/controllers/payment.controller.js`):**
   - Currently increments hardcoded credits. Must be refactored into an authoritative **Wallet Ledger** with idempotent transaction processing, configurable assessment creation fee (default ₹100), and atomic balance deductions.
3. **Assessment Model & Controller:**
   - Existing model is tailored to AI mock interviews. Must be replaced with the full Assessment domain model: Sections, MCQ/Coding questions, Sets (Set A, B, C), candidate invitations, and proctored attempts.
4. **Code Execution Service:**
   - Must add an isolated code execution adapter (supporting Java, Python, C++, and JavaScript) with CPU, memory, and timeout constraints.

---

## 3. Target Folder Structure

```
company_portal/
├── client/
│   ├── public/
│   ├── src/
│   │   ├── api/                     # Centralized Axios API instances (Company & Candidate)
│   │   │   ├── companyApi.js
│   │   │   └── candidateApi.js
│   │   ├── assets/                  # Logos and clean icons
│   │   ├── components/
│   │   │   ├── common/              # Navbar, Footer, Modal, Button, Badge, Loader
│   │   │   ├── company/             # AddMoneyModal, AssessmentCard, QuestionBuilder
│   │   │   │   ├── Step1BasicInfo.jsx
│   │   │   │   ├── Step2Sections.jsx
│   │   │   │   ├── Step3QuestionEditor.jsx
│   │   │   │   └── QuestionEditors/ (CodingEditor.jsx, MCQEditor.jsx)
│   │   │   ├── candidate/           # CodeEditor, MCQSelector, QuestionPalette, TimerBanner
│   │   │   │   ├── InstructionsView.jsx
│   │   │   │   ├── ProctorWarningModal.jsx
│   │   │   │   ├── SectionHeader.jsx
│   │   │   │   └── CodeWorkspace.jsx
│   │   │   └── shortlisting/        # FilterControls, WaterfallChart, CandidateTable
│   │   ├── pages/
│   │   │   ├── LandingPage.jsx       # 2 Prominent Cards (Create Interview / History)
│   │   │   ├── CompanyDashboard.jsx  # Assessments list, wallet balance, actions
│   │   │   ├── AssessmentCreator.jsx # Step-by-step assessment wizard
│   │   │   ├── AssessmentHistory.jsx # List of previous assessments
│   │   │   ├── AssessmentDetail.jsx  # Candidate status, invitations, results
│   │   │   ├── ShortlistingPage.jsx  # Shortlist filter engine, counts, CSV export
│   │   │   ├── CandidatePortal.jsx   # Access code input & verification
│   │   │   ├── CandidateTest.jsx     # Proctored full-screen test environment
│   │   │   └── TestSubmitted.jsx     # Post-submission confirmation
│   │   ├── hooks/                   # useFullscreen, useProctoring, useTimer, useAutosave
│   │   ├── redux/                   # store, companySlice, assessmentSlice, attemptSlice
│   │   ├── utils/                   # firebase.js, formatters, csvHelpers
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── package.json
│   └── vite.config.js
│
├── server/
│   ├── src/
│   │   ├── config/                  # connectDb.js, firebaseAdmin.js, constants.js
│   │   ├── controllers/
│   │   │   ├── auth.controller.js
│   │   │   ├── wallet.controller.js
│   │   │   ├── assessment.controller.js
│   │   │   ├── invitation.controller.js
│   │   │   ├── candidate.controller.js
│   │   │   ├── proctoring.controller.js
│   │   │   ├── execution.controller.js
│   │   │   └── shortlisting.controller.js
│   │   ├── middlewares/
│   │   │   ├── isCompanyAuth.js     # Validates Firebase ID token & sets req.company
│   │   │   ├── isCandidateAuth.js   # Validates attempt session JWT
│   │   │   ├── rateLimiter.js       # Express rate-limiting rules
│   │   │   └── validateRequest.js   # Request schema validator (Zod or Joi)
│   │   ├── models/
│   │   │   ├── company.model.js
│   │   │   ├── walletTransaction.model.js
│   │   │   ├── assessment.model.js
│   │   │   ├── assessmentSet.model.js
│   │   │   ├── question.model.js
│   │   │   ├── invitation.model.js
│   │   │   ├── assessmentAttempt.model.js
│   │   │   └── shortlistRun.model.js
│   │   ├── routes/
│   │   │   ├── auth.routes.js
│   │   │   ├── wallet.routes.js
│   │   │   ├── assessment.routes.js
│   │   │   ├── invitation.routes.js
│   │   │   ├── candidate.routes.js
│   │   │   ├── execution.routes.js
│   │   │   └── shortlisting.routes.js
│   │   ├── services/
│   │   │   ├── razorpay.service.js
│   │   │   ├── email.service.js
│   │   │   ├── codeRunner.service.js  # Judge0 / Docker sandbox execution adapter
│   │   │   ├── evaluation.service.js  # Scoring for MCQs and Code test cases
│   │   │   └── csv.service.js         # RFC-compliant sanitized CSV generator & parser
│   │   └── index.js
│   ├── tests/                       # Unit & integration test suites
│   ├── package.json
│   └── .env.example
├── REQUIREMENTS.md
└── PROJECT_PLAN.md
```

---

## 4. Phased Implementation Roadmap

```mermaid
gantt
    title InterviewIQ Implementation Schedule
    dateFormat  X
    axisFormat Phase %X
    section Foundation
    Phase 1 : Setup, Models & Auth        :p1, 0, 1
    Phase 2 : Wallet & Razorpay           :p2, 1, 2
    section Assessment Core
    Phase 3 : Assessment Wizard & Questions:p3, 2, 3
    Phase 4 : Invitations, Sets & Email   :p4, 3, 4
    section Candidate Engine
    Phase 5 : Student Portal & Proctoring :p5, 4, 5
    Phase 6 : Execution Sandbox & Grading :p6, 5, 6
    section Analytics & Launch
    Phase 7 : Shortlisting & CSV Export   :p7, 6, 7
    Phase 8 : Hardening, Testing & Deploy :p8, 7, 8
```

---

### Phase 1: Environment Setup, Database Schema Modeling & Secure Authentication
- **Scope:** Initialize project structure, establish robust Mongoose data models, and implement secure Firebase Google Authentication on both frontend and backend.
- **Key Deliverables:**
  - Database connection with indexes for multi-tenant querying.
  - Mongoose models: `Company`, `WalletTransaction`, `Assessment`, `AssessmentSet`, `Question`, `Invitation`, `AssessmentAttempt`, `ShortlistRun`.
  - Firebase token verification middleware (`isCompanyAuth.js`) preventing unauthenticated or spoofed access.
  - Clean Landing Page with minimal Navbar, Footer, and the two required cards: "Create Interview" and "Interview History".
- **Acceptance Criteria:**
  - Company can authenticate with Google via Firebase popup.
  - Server verifies the Firebase ID token cryptographically, auto-provisions or retrieves the Company in MongoDB, and issues a secure HTTP-only session.
  - Clicking either Landing Page card opens auth if unlogged, or routes to Dashboard / History if logged in.
  - Attempting to query company resources without a valid token returns `401 Unauthorized`.
- **Dependencies:** Firebase project keys and MongoDB instance.
- **Technical Risks:** Firebase Admin SDK configuration in Node.js ES modules. *Mitigation:* Use verified service account credentials or standard Google public key JWT verification.

---

### Phase 2: Prepaid Wallet System & Razorpay Payment Integration
- **Scope:** Create a resilient, idempotent credit balance system that supports adding funds via Razorpay and charging for assessment creations.
- **Key Deliverables:**
  - Backend configuration for assessment creation cost (`ASSESSMENT_COST_INR = 100`).
  - Razorpay order creation endpoint (`/api/wallet/create-order`) and cryptographic HMAC-SHA256 signature verification endpoint (`/api/wallet/verify-payment`).
  - Idempotent transaction processing to ensure double webhooks or repeated requests do not duplicate balance.
  - Atomic wallet deduction logic (`$inc: { walletBalance: -100 }` with condition `$gte: 100`).
  - Frontend "Add Money" modal with predefined/custom top-up amounts and Razorpay checkout script integration.
- **Acceptance Criteria:**
  - Opening dashboard or viewing history does not trigger any debit.
  - If balance is below ₹100, assessment creation shows "Insufficient balance (₹100 required) - Add Money".
  - Completing Razorpay test payment increases wallet balance accurately and records a `WalletTransaction` entry.
  - Tampered signatures or unconfirmed orders are rejected with `400 Bad Request`.
- **Dependencies:** Phase 1 (Company Auth).
- **Technical Risks:** Double-spending or concurrent requests deducting balance below zero. *Mitigation:* Use atomic conditional MongoDB queries or transactions (`session.withTransaction`).

---

### Phase 3: Assessment Creation Wizard (Basic Info, Sections & Questions)
- **Scope:** Build the 3-step assessment creator workflow allowing companies to define eligibility, sections, and questions (Coding and MCQ).
- **Key Deliverables:**
  - **Step 1 (Basic Details):** Title, job role, job description, eligibility parameters (Grad Year, Branches, Min CGPA, Max Backlogs), availability window (start/end).
  - **Step 2 (Section Configuration):** Multiple sections (e.g., Section A, Section B), section instructions, durations in minutes, answer type (`Coding` / `MCQ`). Default sequential progression.
  - **Step 3 (Question Management):**
    - **Coding Editor:** Title, statement, input/output formats, constraints, samples with explanations, visible test cases ($\ge 2$), hidden test cases, time limits, memory limits, marks, question timer.
    - **MCQ Editor:** Statement, 4 exact options, correct option selector, positive marks, optional negative marks, optional explanation.
  - Draft saving (no charge) vs Final Publication (charges ₹100 from wallet).
- **Acceptance Criteria:**
  - Company can build assessments with any mix of coding and MCQ sections.
  - Saving draft updates DB without deducting wallet credits.
  - Publishing assessment checks for ₹100 balance, deducts ₹100 atomically, records transaction, and transitions status to `Published`.
  - Hidden test cases and correct answers are stored with strict access controls.
- **Dependencies:** Phase 1 (Auth), Phase 2 (Wallet deduction).
- **Technical Risks:** Form state loss during multi-step authoring. *Mitigation:* Local client storage persistence + incremental draft autosave to backend.

---

### Phase 4: Candidate Invitations, Assessment Sets (A, B, C) & Access Codes
- **Scope:** Ingest candidate pools, generate cryptographically secure access codes, map candidate sets, and dispatch invitation emails.
- **Key Deliverables:**
  - Candidate entry via manual email input or CSV file upload (parsing name, email, CGPA, branch, backlogs, grad year).
  - Assessment Sets architecture: Configuration of 2 or 3 sets (Set A, B, C) with distinct question arrangements or pools.
  - Secure random access code generator (`crypto.randomBytes`).
  - SHA-256 code hashing for persistent storage (`Invitation` collection).
  - Backend email dispatcher sending official invitation emails with assessment link, access code, schedule, and confidentiality warnings.
  - Company management UI to view invitation statuses, resend emails, or revoke codes.
- **Acceptance Criteria:**
  - CSV upload validates column schema and flags duplicate or malformed emails.
  - Each candidate receives an individualized access code bound to their email, assessment, and assigned set.
  - Hashed access codes prevent internal database leaks from exposing plaintext codes.
  - Candidates cannot modify their assigned set by manipulating query parameters or request bodies.
- **Dependencies:** Phase 3 (Published Assessment).
- **Technical Risks:** SMTP delivery delays or email service rate limits. *Mitigation:* Asynchronous email dispatch with retry queues and status logging.

---

### Phase 5: Student Assessment Portal, Pre-Test Agreement & Proctored Test Engine
- **Scope:** Develop the candidate-facing portal: access code verification, instructions review, fullscreen lockdown, tab-switch proctoring, and test-taking UI.
- **Key Deliverables:**
  - Portal access page: Brand logo, access code input, and "Verify Code" trigger.
  - Pre-Test Instructions screen: Full breakdown of sections, timings, marks, negative marking, allowed languages, and proctoring disclosure. Checkbox confirmation required to enable "Start Assessment".
  - Attempt initialization: Backend creates `AssessmentAttempt`, starts authoritative countdown timer based on server clock.
  - Full-screen & tab-switch monitor:
    - Traps `visibilitychange`, `blur`, and `fullscreenchange`.
    - Warning 1 on 1st violation; Warning 2 on 2nd violation; Termination & Failure on 3rd violation.
    - Anti-double-counting debouncing mechanism.
    - Immediate backend violation event logging.
- **Acceptance Criteria:**
  - Entering invalid, expired, revoked, or already-used code produces a safe, informative error.
  - Assessment timer does not begin until the candidate accepts instructions and the server initializes the attempt.
  - Refreshing the browser preserves attempt state, remaining time, answered questions, and violation counters.
  - On the 3rd tab switch, the test locks immediately, notifies the user of disqualification, and marks the attempt as `Failed`.
- **Dependencies:** Phase 4 (Invitations & Access Codes).
- **Technical Risks:** False positive proctoring triggers from system notifications or OS dialogues. *Mitigation:* Disclose limitations honestly; implement 1.5-second debounce window across overlapping browser blur events.

---

### Phase 6: Code Execution Sandbox, Auto-Save & Scoring Engines
- **Scope:** Implement sandboxed code compilation/execution for Java, Python, C++, and JavaScript; auto-save engine; and server-side evaluation.
- **Key Deliverables:**
  - Sandboxed execution service adapter (Judge0 API or isolated container runner).
  - "Run Code" endpoint: Executes solution against visible sample test cases only; returns stdout, stderr, execution time, and diff against sample output.
  - "Submit Solution" endpoint: Runs solution against all hidden grading test cases; computes score and records results without exposing test case inputs/outputs.
  - Incremental auto-save for MCQs and code drafts with UI status indicator.
  - Section timer & Question timer expiry handlers: Auto-lock question on question timer expiry; auto-transition on section timer expiry; auto-finalize on final section expiry.
  - Idempotent finalization endpoint (`/api/candidate/finalize-attempt`).
- **Acceptance Criteria:**
  - Arbitrary code execution never runs directly on the main Express process.
  - Resource limits (CPU timeout $\le 5$s, memory $\le 256$MB) terminate infinite loops and memory hogs gracefully.
  - Candidates never receive hidden test cases in response payloads.
  - MCQs calculate correct marks and negative marking penalties accurately.
  - Submissions after server deadline are strictly rejected.
- **Dependencies:** Phase 5 (Candidate Attempt Session).
- **Technical Risks:** Execution sandbox latency or third-party API rate limits. *Mitigation:* Implement submission throttling, queueing, and fallback sandbox runner.

---

### Phase 7: Recruitment Shortlisting Pipeline & RFC-Sanitized CSV Export
- **Scope:** Multi-stage candidate shortlisting engine with configurable cutoffs, waterfall candidate funnel summaries, and secure CSV report downloads.
- **Key Deliverables:**
  - Shortlisting criteria configuration modal:
    - Minimum CGPA (default 6.0)
    - Max Active Backlogs (default 0)
    - Target Graduation Year (default 2026)
    - Eligible Branches (default CSE, IT, ECE)
    - Minimum Total Score Percentage (default 60%)
    - Top-N Capacity Rule (e.g. shortlist top 500)
    - Minimum Sectional Score Percentage (default 40% across each section)
    - Tie-breaking: Higher total score $\rightarrow$ Lower time taken.
  - Shortlisting evaluation pipeline:
    1. Filter out disqualified (proctoring failures, incomplete).
    2. Filter by eligibility criteria.
    3. Apply overall cutoff or top-N capacity rule.
    4. Apply sectional cutoffs.
    5. Rank remaining candidates.
  - Funnel Waterfall Summary Table showing exact counts remaining at each filter step with reconciled non-duplicative exclusions.
  - CSV export engine: Sanitizes all string fields to prevent CSV formula injection (`=`, `+`, `-`, `@`), formats all scores, eligibility flags, and time taken.
  - Secondary exclusion summary export.
- **Acceptance Criteria:**
  - Company can modify cutoff parameters and recalculate shortlist dynamically.
  - Waterfall candidate counts reconcile perfectly: `Total Invited` $\rightarrow$ `Valid Submissions` $\rightarrow$ `Passed Eligibility` $\rightarrow$ `Passed Overall Cutoff` $\rightarrow$ `Final Sectional Shortlist`.
  - CSV export downloads clean, properly formatted file with rank, candidate scores, and proctoring status.
  - Candidates failing multiple criteria are categorized into their primary stage of exclusion without inflating figures.
- **Dependencies:** Phase 6 (Completed & Evaluated Attempts).
- **Technical Risks:** Large candidate lists causing memory spikes during CSV generation. *Mitigation:* Stream database queries via cursor directly into CSV transform stream.

---

### Phase 8: Security Auditing, Test Automation & Production Readiness
- **Scope:** End-to-end verification, security hardening, automated test suites, rate limiting, and production packaging.
- **Key Deliverables:**
  - Automated integration test suite covering:
    - Razorpay signature verification and fake signature rejection.
    - Concurrent wallet deductions.
    - Server-side timer expiry and clock manipulation immunity.
    - Multi-tenant data isolation (Company A cannot query Company B).
    - 3-strike proctoring failure auto-termination.
    - CSV formula injection sanitization.
  - Security headers (Helmet), CORS lockdown, and Express rate limiting on sensitive routes.
  - Comprehensive `.env.example` and setup documentation.
- **Acceptance Criteria:**
  - 100% of security test cases pass.
  - No secret keys exposed in client source or git history.
  - Application builds cleanly without linter or type errors.
- **Dependencies:** Phases 1–7.

---

## 5. Scope Categorization: Essential MVP vs Postponable Features

To ensure fast delivery without sacrificing quality, features are classified strictly:

### Essential for Production Release (Phase 1–8 Scope)
1. Firebase Google Sign-In with backend token verification for companies.
2. Razorpay wallet integration with ₹100 per assessment creation charge.
3. Minimal landing page with the two cards (Create Assessment, Interview History).
4. Step-by-step assessment creator (eligibility criteria, sections, coding and MCQ questions).
5. Dynamic test cases (visible sample cases $\ge 2$, hidden test cases, constraints, run limits).
6. Multi-language coding support: Java, Python, C++, JavaScript in an isolated sandbox.
7. MCQ questions with customizable marks and optional negative marking.
8. Controlled 2–3 assessment sets (Set A, B, C) mapped to candidates.
9. Email invitation dispatch with cryptographically secure, hashed unique access codes.
10. Pre-test instructions screen with mandatory agreement before timer starts.
11. Fullscreen request and 3-strike tab-switch violation auto-termination.
12. Incremental auto-save, server-authoritative timers, and network disconnect recovery.
13. Server-side scoring for MCQs and hidden-case coding evaluation.
14. Multi-stage recruitment shortlisting pipeline with customizable cutoffs.
15. Waterfall candidate count summary table and formula-sanitized CSV export.
16. Company assessment history portal with candidate monitoring.

### Postponable to Post-Launch (v1.1+)
1. **AI-Assisted Test Case Generator:** Automated generation of corner test cases via LLM (requires human review before use).
2. **Code Plagiarism Detection Service:** AST-based code similarity comparison (MOSS/JPlag algorithm).
3. **Automated Webcam Snapshot Proctoring:** Periodic candidate snapshot capture via WebRTC.
4. **Candidate Post-Assessment Feedback Portal:** Allowing companies to release scorecards to students after assessment closure.

---

## 6. Technical Risks & Mitigation Strategies

| Risk | Impact | Probability | Mitigation Strategy |
| :--- | :--- | :--- | :--- |
| **Sandbox Execution Abuse / Infinite Loops** | High | High | Enforce strict timeouts (max 5s CPU limit) and memory limits (256MB) in the runner sandbox. Disable outbound networking. |
| **Race Conditions on Wallet Balance** | High | Low | Use atomic MongoDB `$inc` operations with `$gte` balance condition or Mongoose sessions with replica-set transactions. |
| **Cheating via DevTools / Hidden Test Inspection** | High | Medium | Hidden test cases, reference solutions, and answer keys are strictly excluded from all candidate API endpoints using Mongoose projections (`-hiddenTestCases`). |
| **Client System Clock Manipulation** | High | Medium | Total test duration and section end times are determined strictly by the server UTC timestamp. The client clock is used only for display interpolation. |
| **Browser Tab Switch False Positives** | Medium | Medium | Debounce blur/visibility events by 1500ms; provide clear warnings on strike 1 and strike 2 before terminating on strike 3. |
| **CSV Formula Injection (Spreadsheet Exploitation)** | High | Medium | Sanitize all exported candidate strings by prepending an apostrophe `'` to any cell starting with `=`, `+`, `-`, or `@`. |
| **Email Deliverability Failure** | Medium | Low | Log invitation dispatch status per candidate; provide "Resend Invitation" action in Company Assessment Dashboard. |

---

## 7. Approval Gate & Next Actions

As instructed, **no implementation code will be written until you review and approve this plan.**

Once approved, development will proceed step-by-step through the phases:
1. Initialize the workspace and migrate baseline dependencies from `interviewIQ`.
2. Implement **Phase 1** (Schemas, Firebase Server-Side Auth, Landing Page).
3. Demonstrate changed files, architectural rationale, and verification steps after each milestone.
