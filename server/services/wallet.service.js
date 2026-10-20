import mongoose from "mongoose";
import Company from "../models/company.model.js";
import WalletTransaction from "../models/walletTransaction.model.js";

/**
 * Executes a callback within a MongoDB transaction if available;
 * falls back gracefully to direct execution if running on a standalone instance.
 */
const runInTransaction = async (work) => {
  let session = null;
  try {
    session = await mongoose.startSession();
    session.startTransaction();
    const result = await work(session);
    await session.commitTransaction();
    return result;
  } catch (error) {
    if (session) {
      try {
        await session.abortTransaction();
      } catch (_) {
        // Ignore abort errors if transaction failed to start
      }
    }
    // If transactions are not supported on current MongoDB instance, fall back
    const isNoReplicaSet =
      error.message?.includes("replica set") ||
      error.message?.includes("Transaction numbers are only allowed");

    if (isNoReplicaSet) {
      return await work(null);
    }
    throw error;
  } finally {
    if (session) {
      session.endSession();
    }
  }
};

/**
 * Credits funds to a company wallet idempotently.
 * Prevents duplicate credits if payment ID or idempotency key was already processed.
 */
export const creditWallet = async ({
  companyId,
  amount,
  razorpayOrderId,
  razorpayPaymentId,
  description = "Wallet top-up via Razorpay",
  idempotencyKey,
}) => {
  const effectiveIdempotencyKey =
    idempotencyKey || (razorpayPaymentId ? `credit_${razorpayPaymentId}` : null);

  // 1. Idempotency Check: Check if this payment or idempotency key was already completed
  if (razorpayPaymentId) {
    const existingPayment = await WalletTransaction.findOne({
      razorpayPaymentId,
      status: "paid",
    });
    if (existingPayment) {
      const company = await Company.findById(existingPayment.companyId);
      return {
        success: true,
        alreadyProcessed: true,
        message: "Payment already processed and credited.",
        transaction: existingPayment,
        walletBalance: company?.walletBalance ?? 0,
      };
    }
  }

  if (effectiveIdempotencyKey) {
    const existingTx = await WalletTransaction.findOne({
      idempotencyKey: effectiveIdempotencyKey,
      status: "paid",
    });
    if (existingTx) {
      const company = await Company.findById(existingTx.companyId);
      return {
        success: true,
        alreadyProcessed: true,
        message: "Transaction already processed.",
        transaction: existingTx,
        walletBalance: company?.walletBalance ?? 0,
      };
    }
  }

  // 2. Perform atomic wallet balance increment and ledger entry
  return await runInTransaction(async (session) => {
    const opts = session ? { session, new: true } : { new: true };

    // Atomically increment company wallet balance
    const updatedCompany = await Company.findByIdAndUpdate(
      companyId,
      { $inc: { walletBalance: amount } },
      opts
    );

    if (!updatedCompany) {
      throw new Error(`Company not found with ID: ${companyId}`);
    }

    // Record or update transaction in ledger
    let transaction;
    if (razorpayOrderId) {
      transaction = await WalletTransaction.findOneAndUpdate(
        { razorpayOrderId },
        {
          companyId,
          amount,
          transactionType: "credit",
          razorpayOrderId,
          razorpayPaymentId,
          status: "paid",
          description: description || `Wallet top-up (Order: ${razorpayOrderId})`,
          idempotencyKey: effectiveIdempotencyKey,
          balanceAfter: updatedCompany.walletBalance,
        },
        { upsert: true, ...opts }
      );
    } else {
      const [newTx] = await WalletTransaction.create(
        [
          {
            companyId,
            amount,
            transactionType: "credit",
            razorpayPaymentId,
            status: "paid",
            description,
            idempotencyKey: effectiveIdempotencyKey,
            balanceAfter: updatedCompany.walletBalance,
          },
        ],
        session ? { session } : {}
      );
      transaction = newTx;
    }

    return {
      success: true,
      alreadyProcessed: false,
      message: "Wallet credited successfully.",
      transaction,
      walletBalance: updatedCompany.walletBalance,
      company: updatedCompany,
    };
  });
};

/**
 * Deducts the ₹100 assessment creation fee idempotently.
 * Ensures the company has at least ₹100 before deducting.
 * Guarantees that the same assessment creation is never charged twice.
 */
export const chargeAssessmentCreation = async ({
  companyId,
  assessmentId,
  amount = 100,
  description = "Assessment Creation Fee",
}) => {
  const idempotencyKey = `assessment_charge_${assessmentId}`;

  // 1. Idempotency Check: Was this assessment already charged?
  const existingCharge = await WalletTransaction.findOne({
    idempotencyKey,
    status: "paid",
  });

  if (existingCharge) {
    const company = await Company.findById(companyId);
    return {
      success: true,
      alreadyCharged: true,
      message: "Assessment creation fee has already been charged.",
      transaction: existingCharge,
      walletBalance: company?.walletBalance ?? 0,
    };
  }

  // 2. Atomic Balance Check & Deduction:
  // Using findOneAndUpdate with condition { walletBalance: { $gte: amount } }
  // prevents race conditions and negative balances without locks.
  const updatedCompany = await Company.findOneAndUpdate(
    { _id: companyId, walletBalance: { $gte: amount } },
    { $inc: { walletBalance: -amount } },
    { new: true }
  );

  if (!updatedCompany) {
    const currentCompany = await Company.findById(companyId);
    const currentBalance = currentCompany?.walletBalance ?? 0;
    return {
      success: false,
      code: "INSUFFICIENT_BALANCE",
      message: `Insufficient wallet balance. Available: ₹${currentBalance}, Required: ₹${amount}.`,
      currentBalance,
      requiredAmount: amount,
    };
  }

  // 3. Record the debit transaction in the ledger
  try {
    const transaction = await WalletTransaction.create({
      companyId,
      amount,
      transactionType: "debit",
      assessmentId,
      description: `${description} (Assessment: ${assessmentId})`,
      idempotencyKey,
      status: "paid",
      balanceAfter: updatedCompany.walletBalance,
    });

    return {
      success: true,
      alreadyCharged: false,
      message: "Assessment creation fee deducted successfully.",
      transaction,
      walletBalance: updatedCompany.walletBalance,
    };
  } catch (error) {
    // If duplicate key error occurs due to concurrent charge attempt:
    if (error.code === 11000) {
      // Revert the deduction to keep balance consistent
      await Company.findByIdAndUpdate(companyId, {
        $inc: { walletBalance: amount },
      });
      const existing = await WalletTransaction.findOne({ idempotencyKey });
      return {
        success: true,
        alreadyCharged: true,
        message: "Assessment creation fee was already processed concurrently.",
        transaction: existing,
        walletBalance: (await Company.findById(companyId))?.walletBalance ?? 0,
      };
    }
    throw error;
  }
};

/**
 * Retrieves the paginated transaction ledger for an authenticated company.
 * Enforces company-level tenant isolation.
 */
export const getCompanyTransactions = async (companyId, { limit = 50, page = 1 } = {}) => {
  const skip = (page - 1) * limit;

  const [transactions, total] = await Promise.all([
    WalletTransaction.find({ companyId })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    WalletTransaction.countDocuments({ companyId }),
  ]);

  return {
    transactions,
    total,
    page,
    totalPages: Math.ceil(total / limit),
  };
};
