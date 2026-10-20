import jwt from "jsonwebtoken";
import Company from "../models/company.model.js";

export const isCompanyAuth = async (req, res, next) => {
  try {
    let token = req.cookies?.token;

    // Also support Authorization header Bearer token
    if (!token && req.headers.authorization?.startsWith("Bearer ")) {
      token = req.headers.authorization.split(" ")[1];
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Authentication required. Please log in as a company.",
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const companyId = decoded.companyId || decoded.userId;

    if (!companyId) {
      return res.status(401).json({
        success: false,
        message: "Invalid token payload.",
      });
    }

    const company = await Company.findById(companyId);
    if (!company) {
      return res.status(401).json({
        success: false,
        message: "Company account not found or deactivated.",
      });
    }

    req.company = company;
    req.companyId = company._id;
    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Session expired or invalid token. Please log in again.",
    });
  }
};

export default isCompanyAuth;
