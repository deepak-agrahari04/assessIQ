import mongoose from "mongoose";

const interviewResponseSchema = new mongoose.Schema(
  {
    sessionId: { type: mongoose.Schema.Types.ObjectId, ref: "InterviewSession", required: true },
    questionId: { type: mongoose.Schema.Types.ObjectId, ref: "InterviewQuestion", required: true },
    questionIndex: { type: Number, required: true },
    questionText: { type: String },
    transcript: { type: String, default: "" },
    timeTakenSeconds: { type: Number, default: 0 },
    responseLatencySeconds: { type: Number, default: null },
    recordedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export default mongoose.model("InterviewResponse", interviewResponseSchema);
