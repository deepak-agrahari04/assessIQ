import mongoose from "mongoose";

const invitationSchema = new mongoose.Schema(
  {
    assessmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Assessment",
      required: true,
      index: true,
    },
    candidateEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    candidateName: {
      type: String,
      default: "",
      trim: true,
    },
    candidateDetails: {
      cgpa: { type: Number },
      branch: { type: String },
      gradYear: { type: Number },
      backlogs: { type: Number, default: 0 },
    },
    assignedSet: {
      type: String,
      enum: ["Set A", "Set B", "Set C"],
      required: true,
      default: "Set A",
    },
    accessCodeHash: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["Invited", "Attempted", "Expired", "Revoked"],
      default: "Invited",
      index: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true }
);

// One invitation per candidate per assessment
invitationSchema.index({ assessmentId: 1, candidateEmail: 1 }, { unique: true });

const Invitation =
  mongoose.models.Invitation || mongoose.model("Invitation", invitationSchema);

export default Invitation;
