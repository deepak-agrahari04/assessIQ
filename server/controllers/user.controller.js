import Company from "../models/company.model.js";

export const getCurrentUser = async (req, res) => {
  try {
    const companyId = req.companyId || req.company?._id;
    if (!companyId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const company = await Company.findById(companyId);
    if (!company) {
      return res.status(404).json({ message: "Company not found" });
    }

    return res.status(200).json({
      ...company.toObject(),
      credits: company.walletBalance,
      walletBalance: company.walletBalance,
    });
  } catch (error) {
    return res.status(500).json({ message: "Failed to get current company profile" });
  }
};
