import mongoose from "mongoose";

const assessmentAttemptSchema = new mongoose.Schema(
  {
    assessmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Assessment",
      required: true,
      index: true,
    },
    invitationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Invitation",
      required: true,
      unique: true,
      index: true,
    },
    candidateEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    assignedSet: {
      type: String,
      enum: ["Set A", "Set B", "Set C"],
      required: true,
    },
    startTime: {
      type: Date,
      required: true,
    },
    deadline: {
      type: Date,
      required: true,
    },
    currentSectionIndex: {
      type: Number,
      default: 0,
    },
    mcqAnswers: [
      {
        questionId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Question",
          required: true,
        },
        selectedOptionIndex: {
          type: Number,
        },
        savedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    codeSubmissions: [
      {
        questionId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Question",
          required: true,
        },
        code: {
          type: String,
          default: "",
        },
        language: {
          type: String,
          enum: ["java", "python", "cpp", "javascript"],
        },
        passedTestCases: {
          type: Number,
          default: 0,
        },
        totalTestCases: {
          type: Number,
          default: 0,
        },
        score: {
          type: Number,
          default: 0,
        },
        savedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    violationLogs: [
      {
        type: {
          type: String,
          enum: [
            "tab_switch",
            "fullscreen_exit",
            "window_blur",
            "camera_disabled",
            "mic_disabled",
            "audio_noise_detected",
          ],
          required: true,
        },
        timestamp: {
          type: Date,
          default: Date.now,
        },
        count: {
          type: Number,
          required: true,
        },
        action: {
          type: String,
          default: "",
        },
      },
    ],
    proctoringViolationCount: {
      type: Number,
      default: 0,
    },
    webcamSnapshots: [
      {
        imageUrl: { type: String, required: true },
        publicId: { type: String, default: "" },
        provider: { type: String, default: "cloudinary" },
        capturedAt: { type: Date, default: Date.now },
      },
    ],
    audioAlerts: [
      {
        level: { type: Number, default: 0 },
        detectedAt: { type: Date, default: Date.now },
      },
    ],
    scoreSummary: {
      sectionScores: [
        {
          sectionName: String,
          score: Number,
          maxMarks: Number,
        },
      ],
      totalScore: { type: Number, default: 0 },
      totalMaxMarks: { type: Number, default: 0 },
      percentage: { type: Number, default: 0 },
    },
    status: {
      type: String,
      enum: ["Not Started", "In Progress", "Completed", "Failed", "Expired"],
      default: "In Progress",
      index: true,
    },
    failureReason: {
      type: String,
      default: "",
    },
    timeTakenSeconds: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

assessmentAttemptSchema.index({ assessmentId: 1, status: 1 });

const AssessmentAttempt =
  mongoose.models.AssessmentAttempt ||
  mongoose.model("AssessmentAttempt", assessmentAttemptSchema);

export default AssessmentAttempt;
