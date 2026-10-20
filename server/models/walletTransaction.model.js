import mongoose from "mongoose";

const walletTransactionSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true,
    },
    amount: {
      type: Number,
      required: true,
      min: [1, "Amount must be at least 1 INR"],
    },
    transactionType: {
      type: String,
      enum: ["credit", "debit"],
      required: true,
      index: true,
    },
    description: {
      type: String,
      default: "",
    },
    razorpayOrderId: {
      type: String,
      index: true,
    },
    razorpayPaymentId: {
      type: String,
      index: true,
      sparse: true,
    },
    status: {
      type: String,
      enum: ["created", "paid", "failed", "cancelled"],
      default: "created",
      index: true,
    },
    idempotencyKey: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
    },
    assessmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Assessment",
      sparse: true,
      index: true,
    },
    balanceAfter: {
      type: Number,
    },
  },
  { timestamps: true }
);

// Compound index for querying company transaction history sorted by date
walletTransactionSchema.index({ companyId: 1, createdAt: -1 });

const WalletTransaction =
  mongoose.models.WalletTransaction ||
  mongoose.model("WalletTransaction", walletTransactionSchema);

export default WalletTransaction;
