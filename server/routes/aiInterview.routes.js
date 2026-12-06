import express from "express";
import multer from "multer";
import isCompanyAuth from "../middlewares/isCompanyAuth.js";
import { isInterviewCandidate, ownsInterviewSession } from "../middlewares/isInterviewCandidate.js";
import {
  createInterview,
  updateInterview,
  publishInterview,
  getCompanyInterviews,
  getInterviewById,
  generateInvitation,
  validateInvitation,
  parseResume,
  startSession,
  uploadSessionSnapshot,
  generateFirstQuestion,
  generateNextQuestion,
  processConversationalTurn,
  submitResponse,
  logEvent,
  endSession,
  getSessionReport,
  getCandidateInterview,
  getCandidateDashboard,
  getInterviewCandidates,
  updateCandidateStatus,
  getReportStatus,
} from "../controllers/aiInterview.controller.js";

const aiInterviewRouter = express.Router();

const snapshotUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)) cb(null, true);
    else cb(new Error("Only JPEG/PNG/WebP images allowed"));
  },
});

const resumeUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === "application/pdf") cb(null, true);
    else cb(new Error("Only PDF resumes are supported"));
  },
});

// ── Company routes (protected) ──────────────────────────────────────────────
aiInterviewRouter.post("/create", isCompanyAuth, createInterview);
aiInterviewRouter.put("/:id", isCompanyAuth, updateInterview);
aiInterviewRouter.post("/:id/publish", isCompanyAuth, publishInterview);
aiInterviewRouter.get("/company/list", isCompanyAuth, getCompanyInterviews);
aiInterviewRouter.get("/:id/candidates", isCompanyAuth, getInterviewCandidates);
aiInterviewRouter.get("/:id", isCompanyAuth, getInterviewById);
aiInterviewRouter.post("/:id/invite", isCompanyAuth, generateInvitation);
aiInterviewRouter.get("/session/:sessionId/report", isCompanyAuth, getSessionReport);
aiInterviewRouter.put("/candidate/status", isCompanyAuth, updateCandidateStatus);

// ── Public routes (candidate / token-based) ─────────────────────────────────
aiInterviewRouter.get("/validate/:token", validateInvitation);
aiInterviewRouter.get("/candidate/dashboard", isInterviewCandidate, getCandidateDashboard);
aiInterviewRouter.get("/candidate/:token", getCandidateInterview);
aiInterviewRouter.post("/parse-resume", isInterviewCandidate, resumeUpload.single("resume"), parseResume);
aiInterviewRouter.post("/session/start", startSession);
aiInterviewRouter.post("/session/snapshot", isInterviewCandidate, snapshotUpload.single("snapshot"), ownsInterviewSession, uploadSessionSnapshot);
aiInterviewRouter.post("/session/first-question", isInterviewCandidate, ownsInterviewSession, generateFirstQuestion);
aiInterviewRouter.post("/session/next-question", isInterviewCandidate, ownsInterviewSession, generateNextQuestion);
aiInterviewRouter.post("/session/turn", isInterviewCandidate, ownsInterviewSession, processConversationalTurn);
aiInterviewRouter.post("/session/response", isInterviewCandidate, ownsInterviewSession, submitResponse);
aiInterviewRouter.post("/session/event", isInterviewCandidate, ownsInterviewSession, logEvent);
aiInterviewRouter.post("/session/end", isInterviewCandidate, ownsInterviewSession, endSession);
aiInterviewRouter.get("/session/:sessionId/report-status", isInterviewCandidate, ownsInterviewSession, getReportStatus);

export default aiInterviewRouter;
