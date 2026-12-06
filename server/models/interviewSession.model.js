import mongoose from "mongoose";

const interviewSessionSchema = new mongoose.Schema(
  {
    interviewId: { type: mongoose.Schema.Types.ObjectId, ref: "AIInterview", required: true },
    invitationId: { type: mongoose.Schema.Types.ObjectId, ref: "InterviewInvitation", required: true },
    candidateName: { type: String },
    candidateEmail: { type: String },
    startTime: { type: Date },
    endTime: { type: Date },
    durationSeconds: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ["InProgress", "Completed", "Abandoned", "Disqualified"],
      default: "InProgress",
    },
    tabSwitchCount: { type: Number, default: 0 },
    disqualificationReason: { type: String, default: "" },
    currentQuestionIndex: { type: Number, default: 0 },
    resumeText: { type: String, default: "" },
    totalQuestions: { type: Number, default: 5 },
    consentGiven: { type: Boolean, default: false },
    snapshots: [
      {
        url: { type: String, required: true },
        publicId: { type: String, default: "" },
        provider: { type: String, default: "cloudinary" },
        capturedAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

interviewSessionSchema.index({ interviewId: 1, candidateEmail: 1 });

export default mongoose.model("InterviewSession", interviewSessionSchema);
