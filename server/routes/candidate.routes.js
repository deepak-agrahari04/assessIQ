import express from "express";
import {
  verifyAccessCode,
  startAttempt,
  recordViolation,
  getAttemptState,
  isCandidateAuth,
} from "../controllers/candidate.controller.js";
import {
  saveMcqAnswer,
  saveCodeDraft,
  runCode,
  submitCodingSolution,
  finalizeAttempt,
  sandboxHealth,
} from "../controllers/execution.controller.js";

const candidateRouter = express.Router();

// ── Public (No candidate token required) ──
candidateRouter.post("/verify-code", verifyAccessCode);
candidateRouter.get("/sandbox-health", sandboxHealth);

// ── All routes below require valid candidateToken ──
candidateRouter.post("/start-attempt", isCandidateAuth, startAttempt);
candidateRouter.post("/violation", isCandidateAuth, recordViolation);
candidateRouter.get("/attempt-state", isCandidateAuth, getAttemptState);

// Auto-save
candidateRouter.post("/save-mcq", isCandidateAuth, saveMcqAnswer);
candidateRouter.post("/save-code", isCandidateAuth, saveCodeDraft);

// Code Execution
candidateRouter.post("/run-code", isCandidateAuth, runCode);
candidateRouter.post("/submit-code", isCandidateAuth, submitCodingSolution);

// Idempotent Finalization
candidateRouter.post("/finalize", isCandidateAuth, finalizeAttempt);

export default candidateRouter;
