import mongoose from "mongoose";

const transcriptEntrySchema = new mongoose.Schema(
  {
    speaker: { type: String, enum: ["ai", "candidate"], required: true },
    text: { type: String, required: true },
    questionIndex: { type: Number, default: 0 },
    questionType: { type: String, enum: ["Main", "FollowUp", "System", null], default: null },
    timestamp: { type: Date, default: Date.now },
    durationSeconds: { type: Number, default: 0 },
    responseLatencySeconds: { type: Number, default: null },
  },
  { _id: false }
);

const interviewTranscriptSchema = new mongoose.Schema(
  {
    sessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "InterviewSession",
      required: true,
      unique: true,
      index: true,
    },
    interviewId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AIInterview",
      required: true,
      index: true,
    },
    entries: [transcriptEntrySchema],
  },
  { timestamps: true }
);

export default mongoose.model("InterviewTranscript", interviewTranscriptSchema);
