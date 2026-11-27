import express from "express";
import multer from "multer";
import isCompanyAuth from "../middlewares/isCompanyAuth.js";
import {
  saveDraft,
  publishAssessment,
  getAssessments,
  getAssessmentById,
  updateStatus,
  deleteAssessment,
  rescheduleAssessment,
} from "../controllers/assessment.controller.js";
import {
  configureSets,
  getSets,
  inviteCandidates,
  getInvitations,
  resendInvitation,
  revokeInvitation,
} from "../controllers/invitation.controller.js";
import {
  runShortlist,
  exportShortlistCSV,
  getShortlistHistory,
} from "../controllers/shortlist.controller.js";
import { getAttemptProctoring } from "../controllers/candidate.controller.js";

// Memory storage for CSV file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
});

const assessmentRouter = express.Router();

// All company assessment operations require valid company authentication
assessmentRouter.use(isCompanyAuth);

// Assessment Core Lifecycle
assessmentRouter.post("/draft", saveDraft);
assessmentRouter.post("/publish", publishAssessment);
assessmentRouter.post("/:id/publish", publishAssessment);
assessmentRouter.get("/", getAssessments);
assessmentRouter.get("/:id", getAssessmentById);
assessmentRouter.patch("/:id/status", updateStatus);
assessmentRouter.patch("/:id/reschedule", rescheduleAssessment);
assessmentRouter.delete("/:id", deleteAssessment);

// Assessment Sets (Set A, Set B, Set C)
assessmentRouter.post("/:id/sets", configureSets);
assessmentRouter.get("/:id/sets", getSets);

// Candidate Invitations & Access Codes
assessmentRouter.post("/:id/invite", upload.single("file"), inviteCandidates);
assessmentRouter.get("/:id/invitations", getInvitations);
assessmentRouter.post("/:id/invitations/:invitationId/resend", resendInvitation);
assessmentRouter.patch("/:id/invitations/:invitationId/revoke", revokeInvitation);

// Shortlisting Pipeline & CSV Export (Phase 8)
assessmentRouter.post("/:id/shortlist", runShortlist);
assessmentRouter.get("/:id/shortlist/export", exportShortlistCSV);
assessmentRouter.get("/:id/shortlist/history", getShortlistHistory);
assessmentRouter.get("/:id/attempts/:attemptId/proctoring", getAttemptProctoring);

export default assessmentRouter;
