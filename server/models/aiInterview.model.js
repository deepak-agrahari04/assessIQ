import mongoose from "mongoose";

const aiInterviewSchema = new mongoose.Schema(
  {
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: "Company", required: true },
    title: { type: String, required: true, trim: true },
    jobRole: { type: String, required: true },
    jobDescription: { type: String, default: "" },
    requiredSkills: [{ type: String }],
    experienceLevel: {
      type: String,
      enum: ["Fresher", "Junior", "Intermediate", "Experienced"],
      default: "Junior",
    },
    interviewType: { type: String, enum: ["Technical", "HR", "Mixed"], default: "Technical" },
    difficulty: { type: String, enum: ["Easy", "Medium", "Hard"], default: "Medium" },
    durationMinutes: { type: Number, enum: [15, 30, 45, 60], default: 30 },
    numberOfQuestions: { type: Number, default: 5, min: 1, max: 20 },
    language: { type: String, default: "English" },
    resumeBasedQuestions: { type: Boolean, default: false },
    dynamicFollowUps: { type: Boolean, default: true },
    webcamRequired: { type: Boolean, default: true },
    micRequired: { type: Boolean, default: true },
    expiresAt: { type: Date },
    maxAttempts: { type: Number, default: 1, min: 1 },
    status: { type: String, enum: ["Draft", "Published", "Archived"], default: "Draft" },
    invitationsSent: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export default mongoose.model("AIInterview", aiInterviewSchema);
