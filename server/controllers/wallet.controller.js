import crypto from "crypto";
import razorpay from "../services/razorpay.service.js";
import WalletTransaction from "../models/walletTransaction.model.js";
import Company from "../models/company.model.js";
import {
  creditWallet,
  chargeAssessmentCreation,
  getCompanyTransactions,
} from "../services/wallet.service.js";

/**
 * Creates a Razorpay order on the backend for wallet top-up.
 * Validates the requested amount and currency.
 */
export const createOrder = async (req, res) => {
  if (!razorpay) return res.status(503).json({ success: false, message: "Payments are unavailable." });
  try {
    const { amount } = req.body;
    const numericAmount = Number(amount);

    // Validate amount: must be positive number >= 100 INR
    if (!numericAmount || isNaN(numericAmount) || numericAmount < 100) {
      return res.status(400).json({
        success: false,
        message: "Invalid top-up amount. Minimum wallet top-up is ₹100.",
      });
    }

    if (numericAmount > 100000) {
      return res.status(400).json({
        success: false,
        message: "Top-up amount exceeds maximum allowed limit of ₹100,000.",
      });
    }

    const options = {
      amount: Math.round(numericAmount * 100), // convert to paise
      currency: "INR",
      receipt: `rcpt_wallet_${Date.now()}_${req.companyId.toString().slice(-4)}`,
      notes: {
        companyId: req.companyId.toString(),
        companyEmail: req.company.email,
        purpose: "company_wallet_topup",
      },
    };

    const order = await razorpay.orders.create(options);

    // Record the initiated order in the ledger as "created"
    await WalletTransaction.create({
      companyId: req.companyId,
      amount: numericAmount,
      transactionType: "credit",
      razorpayOrderId: order.id,
      status: "created",
      description: `Pending wallet top-up of ₹${numericAmount}`,
    });

    return res.status(200).json({
      success: true,
      order,
      keyId: process.env.RAZORPAY_KEY_ID,
    });
  } catch (error) {
    console.error("createOrder error:", error);
    return res.status(500).json({
      success: false,
      message: `Failed to create Razorpay order: ${error.message}`,
    });
  }
};

/**
 * Verifies Razorpay payment signature cryptographically.
 * Confirms payment capture status with Razorpay before crediting the wallet.
 */
export const verifyPayment = async (req, res) => {
  if (!razorpay) return res.status(503).json({ success: false, message: "Payments are unavailable." });
  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      isMockTest,
    } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({
        success: false,
        message: "Missing required Razorpay payment credentials.",
      });
    }

    // 1. Cryptographic HMAC-SHA256 signature verification
    const body = `${razorpay_order_id}|${razorpay_payment_id}`;
    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(body)
      .digest("hex");

    if (expectedSignature !== razorpay_signature) {
      return res.status(400).json({
        success: false,
        message: "Payment verification failed: Invalid cryptographic signature.",
      });
    }

    // 2. Locate the existing created transaction to determine the authoritative amount
    const pendingTx = await WalletTransaction.findOne({
      razorpayOrderId: razorpay_order_id,
      companyId: req.companyId,
    });

    if (!pendingTx) {
      return res.status(404).json({
        success: false,
        message: "No matching pending order found for this company.",
      });
    }

    // 3. Confirm payment status from Razorpay API before crediting
    const isMock =
      isMockTest &&
      (process.env.NODE_ENV === "test" ||
        process.env.ALLOW_MOCK_PAYMENT === "true");

    if (!isMock) {
      try {
        const paymentDetails = await razorpay.payments.fetch(razorpay_payment_id);
        if (
          !paymentDetails ||
          (paymentDetails.status !== "captured" &&
            paymentDetails.status !== "authorized")
        ) {
          return res.status(400).json({
            success: false,
            message: `Payment status is ${paymentDetails?.status || "unknown"}. Wallet was not credited.`,
          });
        }
      } catch (fetchError) {
        return res.status(502).json({
          success: false,
          message: `Failed to confirm payment status with Razorpay: ${fetchError.message}`,
        });
      }
    }

    // 4. Idempotently credit wallet
    const creditResult = await creditWallet({
      companyId: req.companyId,
      amount: pendingTx.amount,
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      description: `Wallet top-up (Order: ${razorpay_order_id})`,
    });

    const updatedCompany = await Company.findById(req.companyId);

    return res.status(200).json({
      success: true,
      message: creditResult.alreadyProcessed
        ? "Payment was already processed and credited."
        : "Payment verified successfully. Funds credited to wallet.",
      walletBalance: updatedCompany.walletBalance,
      transaction: creditResult.transaction,
      company: updatedCompany,
    });
  } catch (error) {
    console.error("verifyPayment error:", error);
    return res.status(500).json({
      success: false,
      message: `Failed to verify payment: ${error.message}`,
    });
  }
};

/**
 * Razorpay Webhook listener.
 * Validates webhook signature using raw request body.
 * Idempotently credits wallet on payment.captured / order.paid events.
 */
export const handleWebhook = async (req, res) => {
  try {
    const signature = req.headers["x-razorpay-signature"];
    const webhookSecret =
      process.env.RAZORPAY_WEBHOOK_SECRET || process.env.RAZORPAY_KEY_SECRET;
    if (!webhookSecret?.trim()) return res.status(503).json({ message: "Payment webhooks are unavailable." });

    if (!signature) {
      return res.status(400).json({ message: "Missing x-razorpay-signature header" });
    }

    // Verify raw body HMAC
    const rawBodyBuffer = req.rawBody || Buffer.from(JSON.stringify(req.body));
    const expectedSignature = crypto
      .createHmac("sha256", webhookSecret)
      .update(rawBodyBuffer)
      .digest("hex");

    if (expectedSignature !== signature) {
      return res.status(400).json({ message: "Invalid webhook signature" });
    }

    const event = req.body;

    if (event.event === "payment.captured" || event.event === "order.paid") {
      const paymentEntity = event.payload?.payment?.entity;
      const orderId = paymentEntity?.order_id;
      const paymentId = paymentEntity?.id;
      const amount = paymentEntity?.amount ? paymentEntity.amount / 100 : null;

      if (orderId && paymentId) {
        const pendingTx = await WalletTransaction.findOne({
          razorpayOrderId: orderId,
        });

        if (pendingTx) {
          await creditWallet({
            companyId: pendingTx.companyId,
            amount: amount || pendingTx.amount,
            razorpayOrderId: orderId,
            razorpayPaymentId: paymentId,
            description: "Wallet credited via Razorpay Webhook",
          });
        }
      }
    }

    return res.status(200).json({ status: "ok" });
  } catch (error) {
    console.error("Razorpay webhook error:", error);
    return res.status(500).json({ message: error.message });
  }
};

/**
 * Retrieves the authenticated company's wallet balance.
 */
export const getBalance = async (req, res) => {
  try {
    const company = await Company.findById(req.companyId);
    return res.status(200).json({
      success: true,
      walletBalance: company?.walletBalance ?? 0,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: `Failed to retrieve balance: ${error.message}`,
    });
  }
};

/**
 * Retrieves the authenticated company's transaction history ledger.
 */
export const getHistory = async (req, res) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 20;

    const result = await getCompanyTransactions(req.companyId, { page, limit });

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: `Failed to fetch transaction history: ${error.message}`,
    });
  }
};

/**
 * Endpoint for testing or executing an assessment charge.
 * Note: Full integration happens in Phase 4 when creating assessments.
 */
export const chargeAssessmentFee = async (req, res) => {
  try {
    const { assessmentId } = req.body;
    if (!assessmentId) {
      return res.status(400).json({
        success: false,
        message: "Missing assessmentId for charge deduction.",
      });
    }

    const result = await chargeAssessmentCreation({
      companyId: req.companyId,
      assessmentId,
      amount: 100,
    });

    if (!result.success && result.code === "INSUFFICIENT_BALANCE") {
      return res.status(402).json(result);
    }

    return res.status(200).json(result);
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: `Assessment charge error: ${error.message}`,
    });
  }
};
