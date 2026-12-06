import "dotenv/config";
import Razorpay from "razorpay";

const keyId = process.env.RAZORPAY_KEY_ID;
const keySecret = process.env.RAZORPAY_KEY_SECRET;
const razorpay = keyId?.trim() && keySecret?.trim()
  ? new Razorpay({ key_id: keyId, key_secret: keySecret })
  : null;

export default razorpay;
