import mongoose from "mongoose";
import InterviewInvitation from "../models/interviewInvitation.model.js";
import InterviewSession from "../models/interviewSession.model.js";

export async function isInterviewCandidate(req, res, next) {
  const token = req.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1] ?? req.body?.token;
  if (typeof token !== "string" || !token) {
    return res.status(401).json({ success: false, message: "Invitation token required" });
  }

  const invitation = await InterviewInvitation.findOne({ invitationToken: token });
  if (!invitation) {
    return res.status(401).json({ success: false, message: "Invalid invitation token" });
  }

  req.interviewInvitation = invitation;
  next();
}

export async function ownsInterviewSession(req, res, next) {
  const sessionId = req.params.sessionId ?? req.body?.sessionId;
  if (!mongoose.isObjectIdOrHexString(sessionId)) {
    return res.status(400).json({ success: false, message: "Invalid session ID" });
  }

  const session = await InterviewSession.exists({
    _id: sessionId,
    invitationId: req.interviewInvitation._id,
  });
  if (!session) {
    return res.status(404).json({ success: false, message: "Session not found" });
  }

  next();
}
