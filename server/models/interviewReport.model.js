import mongoose from "mongoose";

const questionEvaluationSchema = new mongoose.Schema(
  {
    questionIndex: Number,
    questionText: String,
    questionType: String,
    transcript: String,
    responseLatencySeconds: { type: Number, default: null },
    technicalScore: { type: Number, min: 0, max: 10 },
    completenessScore: { type: Number, min: 0, max: 10 },
    clarityScore: { type: Number, min: 0, max: 10 },
    overallScore: { type: Number, min: 0, max: 10 },
    feedback: String,
    strengths: [String],
    improvements: [String],
  },
  { _id: false }
);

const interviewReportSchema = new mongoose.Schema(
  {
    sessionId: { type: mongoose.Schema.Types.ObjectId, ref: "InterviewSession", required: true, unique: true },
    interviewId: { type: mongoose.Schema.Types.ObjectId, ref: "AIInterview", required: true },
    invitationId: { type: mongoose.Schema.Types.ObjectId, ref: "InterviewInvitation", required: true },
    candidateName: String,
    candidateEmail: String,
    jobRole: String,
    interviewTitle: String,
    overallScore: { type: Number, min: 0, max: 10, default: 0 },
    technicalScore: { type: Number, min: 0, max: 10, default: 0 },
    communicationScore: { type: Number, min: 0, max: 10, default: 0 },
    problemSolvingScore: { type: Number, min: 0, max: 10, default: 0 },
    strengths: [String],
    improvements: [String],
    topicsForReview: [String],
    questionEvaluations: [questionEvaluationSchema],
    recommendation: {
      type: String,
      enum: ["Strong Hire", "Hire", "Consider", "Reject", "Pending"],
      default: "Pending",
    },
    disclaimer: {
      type: String,
      default:
        "This report is decision-support information for recruiters. Do not make hiring decisions based solely on AI evaluation. Human review is recommended.",
    },
    durationSeconds: Number,
    avgResponseLatencySeconds: { type: Number, default: null },
    totalQuestions: Number,
    answeredQuestions: Number,
    monitoringEventCount: Number,
    generatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export default mongoose.model("InterviewReport", interviewReportSchema);
