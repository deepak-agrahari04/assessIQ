import mongoose from "mongoose";

const assessmentSetSchema = new mongoose.Schema(
  {
    assessmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Assessment",
      required: true,
      index: true,
    },
    setIdentifier: {
      type: String,
      enum: ["Set A", "Set B", "Set C"],
      required: true,
    },
    sectionQuestionMapping: [
      {
        sectionIndex: { type: Number, required: true },
        sectionName: { type: String, default: "" },
        questionIds: [
          {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Question",
          },
        ],
      },
    ],
    version: {
      type: Number,
      default: 1,
    },
  },
  { timestamps: true }
);

assessmentSetSchema.index({ assessmentId: 1, setIdentifier: 1 }, { unique: true });

const AssessmentSet =
  mongoose.models.AssessmentSet ||
  mongoose.model("AssessmentSet", assessmentSetSchema);

export default AssessmentSet;
