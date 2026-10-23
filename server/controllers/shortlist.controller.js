import mongoose from "mongoose";
import Assessment from "../models/assessment.model.js";
import Invitation from "../models/invitation.model.js";
import AssessmentAttempt from "../models/assessmentAttempt.model.js";
import ShortlistRun from "../models/shortlistRun.model.js";

/**
 * Sanitizes a field value to defend against CSV Formula Injection (CWE-1236).
 * Any field starting with '=', '+', '-', or '@' is prefixed with an apostrophe (').
 * Also escapes double quotes and wraps in quotes per RFC 4180.
 */
export const sanitizeCsvCell = (val) => {
  if (val === null || val === undefined) return '""';
  let str = String(val);

  // If the cell begins with formula trigger characters, neutralize with leading single quote
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }

  // RFC 4180: escape internal double quotes by doubling them
  str = str.replace(/"/g, '""');

  return `"${str}"`;
};

/**
 * Executes the shortlisting filter pipeline on candidate attempts for an assessment.
 * Multi-tenant safe: checks companyId against the assessment.
 */
export const runShortlist = async (req, res) => {
  try {
    const { id: assessmentId } = req.params;
    const {
      minCgpa = 6.0,
      maxBacklogs = 0,
      graduationYears = [],
      branches = [],
      minTotalScorePercentage = 60,
      topNCapacity,
      minSectionalPercentage = 40,
    } = req.body;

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

    // 1. Total invited candidates
    const invitations = await Invitation.find({ assessmentId: assessment._id }).lean();
    const totalInvited = invitations.length;

    // Create lookup map of invitation details by email
    const inviteMap = {};
    invitations.forEach((inv) => {
      inviteMap[inv.candidateEmail.toLowerCase()] = inv;
    });

    // 2. Fetch all attempts for this assessment
    const attempts = await AssessmentAttempt.find({ assessmentId: assessment._id }).lean();

    // Stage 1: Valid Completed Submissions (exclude Failed proctoring or In Progress)
    const completedAttempts = [];
    const disqualifiedOrIncomplete = [];

    attempts.forEach((att) => {
      const inv = inviteMap[att.candidateEmail.toLowerCase()] || {};
      const baseInfo = {
        attemptId: att._id,
        candidateName: inv.candidateName || att.candidateEmail.split("@")[0],
        candidateEmail: att.candidateEmail,
        cgpa: inv.candidateDetails?.cgpa || 0,
        backlogs: inv.candidateDetails?.backlogs || 0,
        branch: inv.candidateDetails?.branch || "Unknown",
        gradYear: inv.candidateDetails?.gradYear || 0,
        sectionScores: att.scoreSummary?.sectionScores || [],
        totalScore: att.scoreSummary?.totalScore || 0,
        percentage: att.scoreSummary?.percentage || 0,
        timeTakenSeconds: att.timeTakenSeconds || 0,
        proctoringStatus: att.status === "Failed" ? "Disqualified" : "Passed",
      };

      if (att.status === "Failed") {
        disqualifiedOrIncomplete.push({
          ...baseInfo,
          eligibilityStatus: "Ineligible",
          shortlistStatus: "Rejected",
          exclusionReason: `Proctoring Disqualification: ${att.failureReason || "3 strikes reached"}`,
        });
      } else if (att.status !== "Completed") {
        disqualifiedOrIncomplete.push({
          ...baseInfo,
          eligibilityStatus: "Ineligible",
          shortlistStatus: "Rejected",
          exclusionReason: `Incomplete Submission (Status: ${att.status})`,
        });
      } else {
        completedAttempts.push(baseInfo);
      }
    });

    const validCompletedCount = completedAttempts.length;

    // Stage 2: Filter by Academic Eligibility (CGPA, Backlogs, Branch, GradYear)
    const passedEligibility = [];
    const failedEligibility = [];

    completedAttempts.forEach((cand) => {
      let isEligible = true;
      const reasons = [];

      if (cand.cgpa < minCgpa) {
        isEligible = false;
        reasons.push(`CGPA ${cand.cgpa} below minimum ${minCgpa}`);
      }
      if (cand.backlogs > maxBacklogs) {
        isEligible = false;
        reasons.push(`Active backlogs (${cand.backlogs}) exceeds allowed (${maxBacklogs})`);
      }
      if (Array.isArray(graduationYears) && graduationYears.length > 0) {
        if (!graduationYears.includes(cand.gradYear)) {
          isEligible = false;
          reasons.push(`Graduation year ${cand.gradYear} not in target years [${graduationYears.join(", ")}]`);
        }
      }
      if (Array.isArray(branches) && branches.length > 0) {
        const matchesBranch = branches.some((b) =>
          cand.branch.toLowerCase().includes(b.toLowerCase())
        );
        if (!matchesBranch) {
          isEligible = false;
          reasons.push(`Branch '${cand.branch}' not in eligible branches [${branches.join(", ")}]`);
        }
      }

      if (isEligible) {
        passedEligibility.push({
          ...cand,
          eligibilityStatus: "Eligible",
        });
      } else {
        failedEligibility.push({
          ...cand,
          eligibilityStatus: "Ineligible",
          shortlistStatus: "Rejected",
          exclusionReason: reasons.join("; "),
        });
      }
    });

    const passedEligibilityCount = passedEligibility.length;

    // Stage 3: Apply Overall Score Cutoff
    const passedOverall = [];
    const failedOverall = [];

    passedEligibility.forEach((cand) => {
      if (cand.percentage >= minTotalScorePercentage) {
        passedOverall.push(cand);
      } else {
        failedOverall.push({
          ...cand,
          shortlistStatus: "Rejected",
          exclusionReason: `Total score ${cand.percentage}% below overall cutoff ${minTotalScorePercentage}%`,
        });
      }
    });

    const passedOverallCutoffCount = passedOverall.length;

    // Stage 4: Apply Sectional Cutoffs
    const passedSectional = [];
    const failedSectional = [];

    passedOverall.forEach((cand) => {
      let passedAllSections = true;
      const sectionalFails = [];

      cand.sectionScores.forEach((sec) => {
        const secMax = sec.maxMarks || 0;
        const secScore = sec.score || 0;
        const secPct = secMax > 0 ? (secScore / secMax) * 100 : 100;
        if (secPct < minSectionalPercentage) {
          passedAllSections = false;
          sectionalFails.push(
            `${sec.sectionName}: ${secPct.toFixed(1)}% < ${minSectionalPercentage}%`
          );
        }
      });

      if (passedAllSections) {
        passedSectional.push(cand);
      } else {
        failedSectional.push({
          ...cand,
          shortlistStatus: "Rejected",
          exclusionReason: `Sectional cutoff failed (${sectionalFails.join(", ")})`,
        });
      }
    });

    const passedSectionalCutoffsCount = passedSectional.length;

    // Stage 5: Sort & Rank (Descending Total Score, then Ascending Time Taken)
    passedSectional.sort((a, b) => {
      if (b.totalScore !== a.totalScore) {
        return b.totalScore - a.totalScore;
      }
      return a.timeTakenSeconds - b.timeTakenSeconds;
    });

    // Apply optional Top-N capacity limit
    const finalShortlist = [];
    const capacityExcluded = [];

    passedSectional.forEach((cand, idx) => {
      const rank = idx + 1;
      if (!topNCapacity || rank <= topNCapacity) {
        finalShortlist.push({
          ...cand,
          rank,
          shortlistStatus: "Shortlisted",
          exclusionReason: "",
        });
      } else {
        capacityExcluded.push({
          ...cand,
          rank,
          shortlistStatus: "Waitlisted",
          exclusionReason: `Excluded due to top-N capacity rule (Capacity: ${topNCapacity}, Rank: ${rank})`,
        });
      }
    });

    // Combine all candidates into ranked list
    const allCandidates = [
      ...finalShortlist,
      ...capacityExcluded,
      ...failedSectional,
      ...failedOverall,
      ...failedEligibility,
      ...disqualifiedOrIncomplete,
    ];

    const waterfall = {
      totalInvited,
      validCompleted: validCompletedCount,
      passedEligibility: passedEligibilityCount,
      passedOverallCutoff: passedOverallCutoffCount,
      passedSectionalCutoffs: passedSectionalCutoffsCount,
      finalShortlisted: finalShortlist.length,
    };

    // Save ShortlistRun document
    const shortlistRun = await ShortlistRun.create({
      assessmentId: assessment._id,
      companyId: req.companyId,
      filterConfig: {
        minCgpa,
        maxBacklogs,
        graduationYears,
        branches,
        minTotalScorePercentage,
        topNCapacity,
        minSectionalPercentage,
        tieBreaker: "timeTakenAsc",
      },
      candidateCountsWaterfall: {
        totalInvited: waterfall.totalInvited,
        validCompleted: waterfall.validCompleted,
        passedEligibility: waterfall.passedEligibility,
        passedOverallCutoff: waterfall.passedOverallCutoff,
        passedSectionalCutoffs: waterfall.passedSectionalCutoffs,
      },
      rankedCandidates: allCandidates,
    });

    return res.status(200).json({
      success: true,
      message: `Shortlisting completed: ${finalShortlist.length} candidates shortlisted.`,
      shortlistRunId: shortlistRun._id,
      waterfall,
      shortlisted: finalShortlist,
      allCandidates,
    });
  } catch (err) {
    console.error("runShortlist error:", err);
    return res.status(500).json({
      success: false,
      message: `Shortlisting pipeline failed: ${err.message}`,
    });
  }
};

/**
 * Generates an RFC-4180 formula-sanitized CSV export of the shortlisted candidates.
 */
export const exportShortlistCSV = async (req, res) => {
  try {
    const { id: assessmentId } = req.params;
    const { shortlistRunId } = req.query;

    const assessment = await Assessment.findOne({
      _id: assessmentId,
      companyId: req.companyId,
    });

    if (!assessment) {
      return res.status(404).json({ success: false, message: "Assessment not found." });
    }

    let run = null;
    if (shortlistRunId) {
      run = await ShortlistRun.findOne({ _id: shortlistRunId, assessmentId: assessment._id });
    } else {
      // Find latest run
      run = await ShortlistRun.findOne({ assessmentId: assessment._id }).sort({ createdAt: -1 });
    }

    if (!run) {
      return res.status(404).json({
        success: false,
        message: "No shortlist run found. Please generate a shortlist first.",
      });
    }

    const headers = [
      "Rank",
      "Candidate Name",
      "Candidate Email",
      "CGPA",
      "Backlogs",
      "Branch",
      "Graduation Year",
      "Total Score",
      "Percentage",
      "Time Taken (Seconds)",
      "Proctoring Status",
      "Eligibility Status",
      "Shortlist Status",
      "Exclusion Reason",
    ];

    const rows = run.rankedCandidates.map((c) => [
      c.rank || "",
      c.candidateName || "",
      c.candidateEmail || "",
      c.cgpa || "",
      c.backlogs !== undefined ? c.backlogs : "",
      c.branch || "",
      c.gradYear || "",
      c.totalScore !== undefined ? c.totalScore : "",
      c.percentage !== undefined ? `${c.percentage}%` : "",
      c.timeTakenSeconds || "",
      c.proctoringStatus || "",
      c.eligibilityStatus || "",
      c.shortlistStatus || "",
      c.exclusionReason || "",
    ]);

    // Format CSV with formula sanitization per cell
    const csvLines = [];
    csvLines.push(headers.map(sanitizeCsvCell).join(","));

    rows.forEach((row) => {
      csvLines.push(row.map(sanitizeCsvCell).join(","));
    });

    const csvContent = csvLines.join("\r\n");
    const sanitizedTitle = (assessment.title || "assessment").replace(/[^a-zA-Z0-9-_]/g, "_");
    const filename = `InterviewIQ_Shortlist_${sanitizedTitle}_${Date.now()}.csv`;

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);

    return res.status(200).send(csvContent);
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: `CSV export failed: ${err.message}`,
    });
  }
};

/**
 * Retrieves the history of shortlist runs for an assessment.
 */
export const getShortlistHistory = async (req, res) => {
  try {
    const { id: assessmentId } = req.params;

    const assessment = await Assessment.findOne({
      _id: assessmentId,
      companyId: req.companyId,
    });

    if (!assessment) {
      return res.status(404).json({ success: false, message: "Assessment not found." });
    }

    const runs = await ShortlistRun.find({ assessmentId: assessment._id })
      .select("-rankedCandidates") // Exclude heavy candidate array for listing
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      runs,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: `Failed to load shortlist history: ${err.message}`,
    });
  }
};
