import mongoose from "mongoose";

const interviewQuestionSchema = new mongoose.Schema(
  {
    sessionId: { type: mongoose.Schema.Types.ObjectId, ref: "InterviewSession", required: true },
    interviewId: { type: mongoose.Schema.Types.ObjectId, ref: "AIInterview", required: true },
    questionIndex: { type: Number, required: true },
    questionText: { type: String, required: true },
    questionType: { type: String, enum: ["Main", "FollowUp"], default: "Main" },
    parentQuestionIndex: { type: Number, default: null },
    topic: { type: String, default: "" },
    generatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export default mongoose.model("InterviewQuestion", interviewQuestionSchema);
