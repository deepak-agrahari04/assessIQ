import mongoose from "mongoose";

const interviewInvitationSchema = new mongoose.Schema(
  {
    interviewId: { type: mongoose.Schema.Types.ObjectId, ref: "AIInterview", required: true },
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: "Company", required: true },
    candidateName: { type: String, required: true },
    candidateEmail: { type: String, required: true, lowercase: true },
    invitationToken: { type: String, required: true, unique: true, index: true },
    status: {
      type: String,
      enum: ["Pending", "Started", "Completed", "Expired", "Shortlisted", "Rejected", "Disqualified"],
      default: "Pending",
    },
    attemptCount: { type: Number, default: 0 },
    expiresAt: { type: Date },
    lastSessionId: { type: mongoose.Schema.Types.ObjectId, ref: "InterviewSession" },
  },
  { timestamps: true }
);

export default mongoose.model("InterviewInvitation", interviewInvitationSchema);
