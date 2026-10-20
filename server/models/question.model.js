import mongoose from "mongoose";

const questionSchema = new mongoose.Schema(
  {
    assessmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Assessment",
      required: true,
      index: true,
    },
    sectionId: {
      type: mongoose.Schema.Types.ObjectId,
    },
    type: {
      type: String,
      enum: ["Coding", "MCQ"],
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    statement: {
      type: String,
      required: true,
    },
    marks: {
      type: Number,
      required: true,
      default: 1,
      min: 0,
    },
    // MCQ specific configuration
    mcqData: {
      options: {
        type: [String],
        validate: {
          validator: function (opts) {
            // If MCQ type, validate exactly 4 options
            if (this.type === "MCQ") {
              return Array.isArray(opts) && opts.length === 4;
            }
            return true;
          },
          message: "MCQ must have exactly 4 options",
        },
      },
      correctOptionIndex: {
        type: Number,
        min: 0,
        max: 3,
      },
      negativeMarks: {
        type: Number,
        default: 0,
        min: 0,
      },
      explanation: {
        type: String,
        default: "",
      },
    },
    // Coding specific configuration
    codingData: {
      inputFormat: { type: String, default: "" },
      outputFormat: { type: String, default: "" },
      constraints: { type: String, default: "" },
      sampleCases: [
        {
          input: String,
          output: String,
          explanation: String,
        },
      ],
      visibleCases: [
        {
          input: String,
          output: String,
        },
      ],
      hiddenTestCases: [
        {
          input: String,
          output: String,
        },
      ],
      timeLimitSeconds: { type: Number, default: 2 },
      memoryLimitMB: { type: Number, default: 256 },
      questionTimerMinutes: { type: Number },
      allowedLanguages: [
        {
          type: String,
          enum: ["java", "python", "cpp", "javascript"],
        },
      ],
    },
  },
  { timestamps: true }
);

const Question =
  mongoose.models.Question || mongoose.model("Question", questionSchema);

export default Question;
