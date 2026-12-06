import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import jwt from "jsonwebtoken";
import Company from "../models/company.model.js";

const firebaseApp = initializeApp({ projectId: "interviewiq-79011" });

function mockAuthEnabled() {
  return process.env.NODE_ENV === "test" ||
    (process.env.NODE_ENV !== "production" && process.env.ALLOW_MOCK_AUTH === "true");
}

async function verifyFirebaseIdToken(idToken) {
  if (typeof idToken !== "string") throw new Error("Invalid Firebase ID token.");
  if (mockAuthEnabled() && idToken.startsWith("mock_token_")) {
    const [email, name] = idToken.slice("mock_token_".length).split("::");
    if (!email) throw new Error("Missing test email.");
    return { uid: `mock_${Buffer.from(email).toString("hex")}`, email: email.toLowerCase(), name };
  }

  const claims = await getAuth(firebaseApp).verifyIdToken(idToken);
  if (!claims.email_verified || !claims.email || claims.firebase?.sign_in_provider !== "google.com") {
    throw new Error("Sign in with a verified Google account.");
  }
  return { uid: claims.uid, email: claims.email.toLowerCase(), name: claims.name };
}

export const googleAuth = async (req, res) => {
  try {
    const { idToken, name: clientName, email: clientEmail } = req.body;

    let verifiedUser;

    if (idToken) {
      // Cryptographic verification
      verifiedUser = await verifyFirebaseIdToken(idToken);
    } else if (
      mockAuthEnabled() &&
      clientEmail
    ) {
      // Safe fallback only in verified test/development environments
      verifiedUser = {
        uid: `test_uid_${Date.now()}`,
        email: clientEmail.toLowerCase(),
        name: clientName || clientEmail.split("@")[0],
      };
    } else {
      return res.status(400).json({
        success: false,
        message: "Missing Firebase ID token in request payload.",
      });
    }

    const { uid, email, name } = verifiedUser;

    // Find or create Company account in MongoDB
    let company = await Company.findOne({ email });

    if (!company) {
      company = await Company.create({
        firebaseUid: uid,
        name: name || clientName || email.split("@")[0],
        email: email,
        walletBalance: 0,
      });
    } else {
      // Update Firebase UID or name if missing
      let modified = false;
      if (!company.firebaseUid && uid) {
        company.firebaseUid = uid;
        modified = true;
      }
      if (!company.name && name) {
        company.name = name;
        modified = true;
      }
      if (modified) {
        await company.save();
      }
    }

    // Sign authoritative session JWT
    const token = jwt.sign(
      { companyId: company._id, email: company.email, role: company.role },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    // Set HTTP-only Cookie
    res.cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    });

    return res.status(200).json({
      success: true,
      message: "Company authenticated successfully.",
      company,
      token,
      // Backward compatibility fields
      _id: company._id,
      name: company.name,
      email: company.email,
      credits: company.walletBalance,
      walletBalance: company.walletBalance,
    });
  } catch (error) {
    console.error("googleAuth Error:", error.message);
    return res.status(401).json({
      success: false,
      message: "Company sign-in failed. Please sign in again.",
    });
  }
};

export const getMe = async (req, res) => {
  try {
    const company = req.company;
    return res.status(200).json({
      success: true,
      company,
      // Backward compatibility fields
      _id: company._id,
      name: company.name,
      email: company.email,
      credits: company.walletBalance,
      walletBalance: company.walletBalance,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: `Failed to fetch session: ${error.message}`,
    });
  }
};

export const logout = async (req, res) => {
  try {
    res.clearCookie("token", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    });
    return res.status(200).json({
      success: true,
      message: "Company logged out successfully.",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: `Logout failed: ${error.message}`,
    });
  }
};
