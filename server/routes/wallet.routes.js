import express from "express";
import isCompanyAuth from "../middlewares/isCompanyAuth.js";
import {
  createOrder,
  verifyPayment,
  handleWebhook,
  getBalance,
  getHistory,
  chargeAssessmentFee,
} from "../controllers/wallet.controller.js";

const walletRouter = express.Router();

// Protected Company Routes
walletRouter.post("/create-order", isCompanyAuth, createOrder);
walletRouter.post("/verify-payment", isCompanyAuth, verifyPayment);
walletRouter.get("/balance", isCompanyAuth, getBalance);
walletRouter.get("/history", isCompanyAuth, getHistory);
walletRouter.post("/charge-assessment", isCompanyAuth, chargeAssessmentFee);

// Public Webhook Route (Verified via Razorpay HMAC signature)
walletRouter.post("/webhook", handleWebhook);

export default walletRouter;
