import mongoose from "mongoose";

const shortlistRunSchema = new mongoose.Schema(
  {
    assessmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Assessment",
      required: true,
      index: true,
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true,
    },
    filterConfig: {
      minCgpa: { type: Number, default: 6.0 },
      maxBacklogs: { type: Number, default: 0 },
      graduationYears: [{ type: Number }],
      branches: [{ type: String }],
      minTotalScorePercentage: { type: Number, default: 60 },
      topNCapacity: { type: Number },
      minSectionalPercentage: { type: Number, default: 40 },
      tieBreaker: { type: String, default: "timeTakenAsc" },
    },
    candidateCountsWaterfall: {
      totalInvited: { type: Number, default: 0 },
      validCompleted: { type: Number, default: 0 },
      passedEligibility: { type: Number, default: 0 },
      passedOverallCutoff: { type: Number, default: 0 },
      passedSectionalCutoffs: { type: Number, default: 0 },
    },
    rankedCandidates: [
      {
        rank: Number,
        attemptId: { type: mongoose.Schema.Types.ObjectId, ref: "AssessmentAttempt" },
        candidateName: String,
        candidateEmail: String,
        cgpa: Number,
        backlogs: Number,
        branch: String,
        gradYear: Number,
        sectionScores: mongoose.Schema.Types.Mixed,
        totalScore: Number,
        percentage: Number,
        timeTakenSeconds: Number,
        proctoringStatus: String,
        eligibilityStatus: String,
        shortlistStatus: String,
        exclusionReason: String,
      },
    ],
    exportMetadata: {
      exportedAt: Date,
      filename: String,
    },
  },
  { timestamps: true }
);

shortlistRunSchema.index({ assessmentId: 1, createdAt: -1 });

const ShortlistRun =
  mongoose.models.ShortlistRun ||
  mongoose.model("ShortlistRun", shortlistRunSchema);

export default ShortlistRun;
