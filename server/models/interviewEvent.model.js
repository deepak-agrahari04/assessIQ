import mongoose from "mongoose";

const interviewEventSchema = new mongoose.Schema(
  {
    sessionId: { type: mongoose.Schema.Types.ObjectId, ref: "InterviewSession", required: true },
    type: {
      type: String,
      enum: [
        "tab_switch",
        "window_blur",
        "fullscreen_exit",
        "camera_off",
        "mic_off",
        "face_absent",
        "multiple_faces",
        "camera_disconnect",
        "mic_disconnect",
        "high_response_latency",
        "interview_start",
        "interview_end",
        "question_asked",
        "response_submitted",
        "consent_given",
        "disqualified",
      ],
      required: true,
    },
    timestamp: { type: Date, default: Date.now },
    description: { type: String, default: "" },
    questionIndex: { type: Number, default: null },
  },
  { timestamps: true }
);

export default mongoose.model("InterviewEvent", interviewEventSchema);
