import Assessment from "../models/assessment.model.js";
import Question from "../models/question.model.js";
import Company from "../models/company.model.js";
import { chargeAssessmentCreation } from "../services/wallet.service.js";

/**
 * Creates or updates an assessment draft.
 * Saving drafts is completely free and requires ₹0 balance.
 */
export const saveDraft = async (req, res) => {
  try {
    const {
      assessmentId,
      title,
      jobRole,
      jobDescription,
      availabilityWindow,
      sections,
      questions,
    } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({
        success: false,
        message: "Assessment title is required.",
      });
    }

    if (!jobRole || !jobRole.trim()) {
      return res.status(400).json({
        success: false,
        message: "Job role is required.",
      });
    }

    let assessment;

    if (assessmentId) {
      // Find existing draft owned by this company
      assessment = await Assessment.findOne({
        _id: assessmentId,
        companyId: req.companyId,
      });

      if (!assessment) {
        return res.status(404).json({
          success: false,
          message: "Assessment not found or access denied.",
        });
      }

      if (assessment.status !== "Draft") {
        return res.status(400).json({
          success: false,
          message: `Cannot edit assessment in '${assessment.status}' status. Only drafts can be modified directly.`,
        });
      }

      // Update basic fields
      assessment.title = title.trim();
      assessment.jobRole = jobRole.trim();
      assessment.jobDescription = jobDescription || "";
      if (availabilityWindow) assessment.availabilityWindow = availabilityWindow;
      if (sections) assessment.sections = sections;

      await assessment.save();
    } else {
      // Create new draft
      assessment = await Assessment.create({
        companyId: req.companyId,
        title: title.trim(),
        jobRole: jobRole.trim(),
        jobDescription: jobDescription || "",
        availabilityWindow: availabilityWindow || {},
        sections: sections || [],
        status: "Draft",
        pricingRecord: {
          cost: 100,
          isPaid: false,
        },
      });
    }

    // Save and sync questions if provided
    let savedQuestions = [];
    if (Array.isArray(questions)) {
      // Remove old questions for this draft to cleanly re-sync
      await Question.deleteMany({ assessmentId: assessment._id });

      const preparedQuestions = questions.map((q) => {
        // Link question to matching section by index or sectionId
        let sectionId = q.sectionId;
        if (!sectionId && typeof q.sectionIndex === "number" && assessment.sections[q.sectionIndex]) {
          sectionId = assessment.sections[q.sectionIndex]._id;
        }

        return {
          assessmentId: assessment._id,
          sectionId,
          type: q.type,
          title: q.title || "Untitled Question",
          statement: q.statement || "",
          marks: typeof q.marks === "number" ? q.marks : 1,
          mcqData: q.type === "MCQ" ? q.mcqData : undefined,
          codingData: q.type === "Coding" ? q.codingData : undefined,
        };
      });

      if (preparedQuestions.length > 0) {
        savedQuestions = await Question.insertMany(preparedQuestions);
      }
    } else {
      savedQuestions = await Question.find({ assessmentId: assessment._id });
    }

    return res.status(200).json({
      success: true,
      message: "Assessment draft saved successfully.",
      assessment,
      questions: savedQuestions,
    });
  } catch (error) {
    console.error("saveDraft error:", error);
    return res.status(500).json({
      success: false,
      message: `Failed to save draft: ${error.message}`,
    });
  }
};

/**
 * Validates, charges ₹100 from the company wallet, and publishes an assessment.
 */
export const publishAssessment = async (req, res) => {
  try {
    const assessmentId = req.params.id || req.body.assessmentId;

    if (!assessmentId) {
      return res.status(400).json({
        success: false,
        message: "Assessment ID is required.",
      });
    }

    const assessment = await Assessment.findOne({
      _id: assessmentId,
      companyId: req.companyId,
    });

    if (!assessment) {
      return res.status(404).json({
        success: false,
        message: "Assessment not found or access denied.",
      });
    }

    if (assessment.status === "Published" || assessment.status === "Active") {
      return res.status(200).json({
        success: true,
        message: "Assessment is already published.",
        assessment,
      });
    }

    // 1. Completeness Validation
    if (!assessment.sections || assessment.sections.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Cannot publish assessment without at least one section.",
      });
    }

    const questions = await Question.find({ assessmentId: assessment._id });
    if (questions.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Cannot publish assessment without questions. Please add questions to your sections.",
      });
    }

    // Validate Coding questions have at least 2 visible test cases and hidden test cases
    for (const q of questions) {
      if (q.type === "Coding") {
        const sampleCount = (q.codingData?.sampleCases?.length || 0) + (q.codingData?.visibleCases?.length || 0);
        if (sampleCount < 2) {
          return res.status(400).json({
            success: false,
            message: `Coding question '${q.title}' must contain at least 2 sample/visible test cases.`,
          });
        }
        if (!q.codingData?.hiddenTestCases || q.codingData.hiddenTestCases.length === 0) {
          return res.status(400).json({
            success: false,
            message: `Coding question '${q.title}' must contain at least one hidden evaluation test case.`,
          });
        }
      } else if (q.type === "MCQ") {
        if (!q.mcqData?.options || q.mcqData.options.length !== 4) {
          return res.status(400).json({
            success: false,
            message: `MCQ question '${q.title}' must have exactly 4 answer options.`,
          });
        }
        if (typeof q.mcqData.correctOptionIndex !== "number" || q.mcqData.correctOptionIndex < 0 || q.mcqData.correctOptionIndex > 3) {
          return res.status(400).json({
            success: false,
            message: `MCQ question '${q.title}' must have a valid correct option selected (0 to 3).`,
          });
        }
      }
    }

    // 2. Wallet Balance & Deduction (₹100 assessment charge)
    const chargeResult = await chargeAssessmentCreation({
      companyId: req.companyId,
      assessmentId: assessment._id,
      amount: 100,
      description: `Assessment Creation Fee (${assessment.title})`,
    });

    if (!chargeResult.success && chargeResult.code === "INSUFFICIENT_BALANCE") {
      return res.status(402).json({
        success: false,
        code: "INSUFFICIENT_BALANCE",
        message: `Insufficient wallet balance. ₹100 required to publish an assessment (Current balance: ₹${chargeResult.currentBalance}). Please add money to your wallet.`,
        currentBalance: chargeResult.currentBalance,
        requiredAmount: 100,
      });
    }

    // 3. Mark Assessment as Published
    assessment.status = "Published";
    assessment.pricingRecord = {
      cost: 100,
      isPaid: true,
      paidAt: new Date(),
    };
    await assessment.save();

    return res.status(200).json({
      success: true,
      message: "Assessment successfully published! ₹100 deducted from company wallet.",
      assessment,
      walletBalance: chargeResult.walletBalance,
    });
  } catch (error) {
    console.error("publishAssessment error:", error);
    return res.status(500).json({
      success: false,
      message: `Failed to publish assessment: ${error.message}`,
    });
  }
};

/**
 * Retrieves all assessments for the authenticated company.
 * Strict multi-tenant isolation enforced.
 */
export const getAssessments = async (req, res) => {
  try {
    const assessments = await Assessment.find({ companyId: req.companyId })
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      assessments,
      total: assessments.length,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: `Failed to fetch assessments: ${error.message}`,
    });
  }
};

/**
 * Retrieves full assessment details including its sections and questions.
 * Enforces company ownership check.
 */
export const getAssessmentById = async (req, res) => {
  try {
    const { id } = req.params;

    const assessment = await Assessment.findOne({
      _id: id,
      companyId: req.companyId,
    });

    if (!assessment) {
      return res.status(404).json({
        success: false,
        message: "Assessment not found or access denied.",
      });
    }

    const questions = await Question.find({ assessmentId: assessment._id }).sort({ createdAt: 1 });

    return res.status(200).json({
      success: true,
      assessment,
      questions,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: `Failed to load assessment details: ${error.message}`,
    });
  }
};

/**
 * Updates status of a published assessment (Active, Closed, Archived).
 */
export const updateStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const allowedStatuses = ["Published", "Active", "Closed", "Archived"];
    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status '${status}'. Allowed values: ${allowedStatuses.join(", ")}.`,
      });
    }

    const assessment = await Assessment.findOne({
      _id: id,
      companyId: req.companyId,
    });

    if (!assessment) {
      return res.status(404).json({
        success: false,
        message: "Assessment not found or access denied.",
      });
    }

    assessment.status = status;
    await assessment.save();

    return res.status(200).json({
      success: true,
      message: `Assessment status updated to '${status}'.`,
      assessment,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: `Failed to update status: ${error.message}`,
    });
  }
};

/**
 * Reschedules the availability window (start/end dates) of a Published assessment.
 * Questions, pricing, and all other fields remain locked — only dates can change.
 */
export const rescheduleAssessment = async (req, res) => {
  try {
    const { id } = req.params;
    const { start, end } = req.body;

    if (!start || !end) {
      return res.status(400).json({
        success: false,
        message: "Both 'start' and 'end' date-times are required for rescheduling.",
      });
    }

    const startDate = new Date(start);
    const endDate = new Date(end);

    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: "Invalid date format. Please provide valid ISO date-time strings.",
      });
    }

    if (endDate <= startDate) {
      return res.status(400).json({
        success: false,
        message: "End date-time must be after start date-time.",
      });
    }

    const assessment = await Assessment.findOne({
      _id: id,
      companyId: req.companyId,
    });

    if (!assessment) {
      return res.status(404).json({
        success: false,
        message: "Assessment not found or access denied.",
      });
    }

    // Only Published / Active / Closed assessments can be rescheduled
    if (assessment.status === "Draft") {
      return res.status(400).json({
        success: false,
        message: "Draft assessments cannot be rescheduled. Use the editor to update dates.",
      });
    }

    // Update only the availability window — using schema field names startTime / endTime
    assessment.availabilityWindow = { startTime: startDate, endTime: endDate };
    await assessment.save();

    return res.status(200).json({
      success: true,
      message: `Assessment rescheduled. New window: ${startDate.toISOString()} → ${endDate.toISOString()}`,
      assessment,
    });
  } catch (error) {
    console.error("rescheduleAssessment error:", error);
    return res.status(500).json({
      success: false,
      message: `Failed to reschedule assessment: ${error.message}`,
    });
  }
};

/**
 * Deletes an un-published draft assessment and its questions.
 */
export const deleteAssessment = async (req, res) => {
  try {
    const { id } = req.params;

    const assessment = await Assessment.findOne({
      _id: id,
      companyId: req.companyId,
    });

    if (!assessment) {
      return res.status(404).json({
        success: false,
        message: "Assessment not found or access denied.",
      });
    }

    if (assessment.status !== "Draft") {
      return res.status(400).json({
        success: false,
        message: "Only drafts can be deleted. Published assessments can be archived instead.",
      });
    }

    await Question.deleteMany({ assessmentId: assessment._id });
    await Assessment.deleteOne({ _id: assessment._id });

    return res.status(200).json({
      success: true,
      message: "Assessment draft deleted successfully.",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: `Failed to delete draft: ${error.message}`,
    });
  }
};
