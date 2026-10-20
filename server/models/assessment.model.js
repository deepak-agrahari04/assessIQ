import mongoose from "mongoose";

const sectionSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    instructions: {
      type: String,
      default: "",
    },
    durationMinutes: {
      type: Number,
      required: true,
      min: 1,
    },
    answerType: {
      type: String,
      enum: ["Coding", "MCQ"],
      required: true,
    },
    order: {
      type: Number,
      default: 0,
    },
  },
  { _id: true }
);

const assessmentSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    jobRole: {
      type: String,
      required: true,
      trim: true,
    },
    jobDescription: {
      type: String,
      default: "",
    },
    eligibility: {
      minCgpa: { type: Number, default: 0 },
      maxBacklogs: { type: Number, default: 0 },
      graduationYears: [{ type: Number }],
      branches: [{ type: String }],
    },
    availabilityWindow: {
      startTime: { type: Date, required: true },
      endTime: { type: Date, required: true },
    },
    status: {
      type: String,
      enum: ["Draft", "Published", "Active", "Closed", "Archived"],
      default: "Draft",
      index: true,
    },
    pricingRecord: {
      cost: { type: Number, default: 100 },
      isPaid: { type: Boolean, default: false },
      paidAt: { type: Date },
    },
    sections: [sectionSchema],
    candidateCount: {
      type: Number,
      default: 0,
    },
    completedCount: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

// Compound index for querying active company assessments
assessmentSchema.index({ companyId: 1, status: 1 });

const Assessment =
  mongoose.models.Assessment || mongoose.model("Assessment", assessmentSchema);

export default Assessment;
