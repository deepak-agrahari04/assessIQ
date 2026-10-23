import crypto from "crypto";
import mongoose from "mongoose";
import Assessment from "../models/assessment.model.js";
import AssessmentSet from "../models/assessmentSet.model.js";
import Question from "../models/question.model.js";
import Invitation from "../models/invitation.model.js";
import Company from "../models/company.model.js";
import { sendInvitationEmail } from "../services/email.service.js";

/**
 * Helper to parse a CSV text buffer into candidate rows.
 * Supports headers: Email, Name, CGPA, Branch, GradYear, Backlogs, Set.
 */
export const parseCandidateCSV = (csvContent) => {
  const lines = csvContent.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return [];

  const headers = lines[0].split(",").map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]/g, ""));
  const candidates = [];

  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(",").map((v) => v.trim());
    const row = {};

    headers.forEach((h, idx) => {
      row[h] = values[idx] || "";
    });

    const email = row.email || row.candidateemail || row.mail;
    if (email && email.includes("@")) {
      candidates.push({
        email: email.toLowerCase(),
        name: row.name || row.candidatename || "",
        cgpa: row.cgpa ? parseFloat(row.cgpa) : undefined,
        branch: row.branch || row.department || "",
        gradYear: row.gradyear || row.graduationyear ? parseInt(row.gradyear || row.graduationyear, 10) : undefined,
        backlogs: row.backlogs || row.activebacklogs ? parseInt(row.backlogs || row.activebacklogs, 10) : 0,
        assignedSet: row.set || row.assignedset || undefined,
      });
    }
  }

  return candidates;
};

/**
 * Configures or updates Assessment Sets (Set A, Set B, Set C) for an assessment.
 */
export const configureSets = async (req, res) => {
  try {
    const { id } = req.params;
    const { sets } = req.body; // array of { setIdentifier, sectionQuestionMapping }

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

    if (!Array.isArray(sets) || sets.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please provide at least one valid assessment set configuration.",
      });
    }

    // Upsert sets
    const savedSets = [];
    for (const s of sets) {
      if (!["Set A", "Set B", "Set C"].includes(s.setIdentifier)) {
        continue;
      }

      const updatedSet = await AssessmentSet.findOneAndUpdate(
        { assessmentId: assessment._id, setIdentifier: s.setIdentifier },
        {
          assessmentId: assessment._id,
          setIdentifier: s.setIdentifier,
          sectionQuestionMapping: s.sectionQuestionMapping || [],
          version: s.version || 1,
        },
        { upsert: true, returnDocument: "after" }
      );
      savedSets.push(updatedSet);
    }

    return res.status(200).json({
      success: true,
      message: `Successfully configured ${savedSets.length} assessment sets.`,
      sets: savedSets,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: `Failed to configure sets: ${error.message}`,
    });
  }
};

/**
 * Retrieves configured sets for an assessment.
 * If none exist, initializes a default Set A with all existing questions.
 */
export const getSets = async (req, res) => {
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

    let sets = await AssessmentSet.find({ assessmentId: assessment._id }).sort({ setIdentifier: 1 });

    // Auto-initialize default Set A if no sets exist yet
    if (sets.length === 0) {
      const questions = await Question.find({ assessmentId: assessment._id });
      const mapping = assessment.sections.map((sec, secIdx) => ({
        sectionIndex: secIdx,
        sectionName: sec.name,
        questionIds: questions
          .filter((q) => q.sectionId?.toString() === sec._id?.toString())
          .map((q) => q._id),
      }));

      const defaultSetA = await AssessmentSet.create({
        assessmentId: assessment._id,
        setIdentifier: "Set A",
        sectionQuestionMapping: mapping,
        version: 1,
      });

      sets = [defaultSetA];
    }

    return res.status(200).json({
      success: true,
      sets,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: `Failed to fetch sets: ${error.message}`,
    });
  }
};

/**
 * Invites a batch of candidates (manually or via CSV).
 * Generates cryptographically secure, SHA-256 hashed access codes.
 * Dispatches individualized invitation emails.
 */
export const inviteCandidates = async (req, res) => {
  try {
    const { id } = req.params;
    let rawCandidates = [];

    // Parse CSV upload or JSON body
    if (req.file) {
      const csvString = req.file.buffer.toString("utf-8");
      rawCandidates = parseCandidateCSV(csvString);
    } else if (Array.isArray(req.body.candidates)) {
      rawCandidates = req.body.candidates;
    } else if (typeof req.body.email === "string") {
      rawCandidates = [
        {
          email: req.body.email,
          name: req.body.name || "",
          assignedSet: req.body.assignedSet || "Set A",
        },
      ];
    }

    if (!rawCandidates || rawCandidates.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid candidate entries provided. Please supply candidate emails or a CSV file.",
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

    if (assessment.status === "Draft") {
      return res.status(400).json({
        success: false,
        message: "Cannot invite candidates to an unpublished Draft assessment. Please publish the assessment first.",
      });
    }

    // Determine available sets (Set A, Set B, Set C)
    const existingSets = await AssessmentSet.find({ assessmentId: assessment._id });
    const availableSetNames = existingSets.length > 0
      ? existingSets.map((s) => s.setIdentifier)
      : ["Set A"];

    // Default expiration: availabilityWindow.endTime or 7 days from now
    const expiresAt = assessment.availabilityWindow?.endTime
      ? new Date(assessment.availabilityWindow.endTime)
      : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const createdInvitations = [];
    const skippedCandidates = [];

    let roundRobinIdx = 0;

    for (const c of rawCandidates) {
      const email = c.email?.trim().toLowerCase();
      if (!email || !email.includes("@")) {
        skippedCandidates.push({ email: c.email, reason: "Invalid email format" });
        continue;
      }

      // Check if candidate is already invited for this assessment
      const existing = await Invitation.findOne({
        assessmentId: assessment._id,
        candidateEmail: email,
      });

      if (existing) {
        skippedCandidates.push({ email, reason: "Already invited to this assessment" });
        continue;
      }

      // Assign Set: use candidate's explicit set if valid, otherwise round-robin
      let assignedSet = c.assignedSet;
      if (!assignedSet || !availableSetNames.includes(assignedSet)) {
        assignedSet = availableSetNames[roundRobinIdx % availableSetNames.length];
        roundRobinIdx++;
      }

      // 1. Generate cryptographically random plaintext access code
      const rawCode = `IQ-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

      // 2. Hash code using SHA-256 for persistent database storage
      const accessCodeHash = crypto
        .createHash("sha256")
        .update(rawCode)
        .digest("hex");

      const invitation = await Invitation.create({
        assessmentId: assessment._id,
        candidateEmail: email,
        candidateName: c.name || "",
        candidateDetails: {
          cgpa: c.cgpa,
          branch: c.branch,
          gradYear: c.gradYear,
          backlogs: c.backlogs || 0,
        },
        assignedSet,
        accessCodeHash,
        status: "Invited",
        expiresAt,
      });

      // 3. Dispatch official invitation email
      await sendInvitationEmail({
        to: email,
        candidateName: c.name || "",
        companyName: req.company.name,
        assessmentTitle: assessment.title,
        accessCode: rawCode,
        assignedSet,
        startTime: assessment.availabilityWindow?.startTime,
        endTime: assessment.availabilityWindow?.endTime,
      });

      createdInvitations.push({
        _id: invitation._id,
        email,
        name: c.name,
        assignedSet,
        accessCode: rawCode, // returned only on generation for admin review/export
        status: "Invited",
        expiresAt,
      });
    }

    // Update assessment candidate count
    assessment.candidateCount += createdInvitations.length;
    await assessment.save();

    return res.status(200).json({
      success: true,
      message: `Successfully invited ${createdInvitations.length} candidate(s).`,
      invitedCount: createdInvitations.length,
      skippedCount: skippedCandidates.length,
      invitations: createdInvitations,
      skipped: skippedCandidates,
    });
  } catch (error) {
    console.error("inviteCandidates error:", error);
    return res.status(500).json({
      success: false,
      message: `Failed to invite candidates: ${error.message}`,
    });
  }
};

/**
 * Retrieves all invitations for an assessment.
 */
export const getInvitations = async (req, res) => {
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

    const invitations = await Invitation.find({ assessmentId: assessment._id })
      .select("-accessCodeHash") // Never return hash to frontend
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      invitations,
      total: invitations.length,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: `Failed to fetch invitations: ${error.message}`,
    });
  }
};

/**
 * Re-dispatches an invitation email with a freshly generated access code.
 */
export const resendInvitation = async (req, res) => {
  try {
    const { id, invitationId } = req.params;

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

    const invitation = await Invitation.findOne({
      _id: invitationId,
      assessmentId: assessment._id,
    });

    if (!invitation) {
      return res.status(404).json({
        success: false,
        message: "Invitation not found.",
      });
    }

    if (invitation.status === "Attempted") {
      return res.status(400).json({
        success: false,
        message: "Cannot resend code for an attempt that has already been started or completed.",
      });
    }

    // Generate new code and hash
    const rawCode = `IQ-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    const newHash = crypto.createHash("sha256").update(rawCode).digest("hex");

    invitation.accessCodeHash = newHash;
    invitation.status = "Invited";
    await invitation.save();

    await sendInvitationEmail({
      to: invitation.candidateEmail,
      candidateName: invitation.candidateName,
      companyName: req.company.name,
      assessmentTitle: assessment.title,
      accessCode: rawCode,
      assignedSet: invitation.assignedSet,
      startTime: assessment.availabilityWindow?.startTime,
      endTime: assessment.availabilityWindow?.endTime,
    });

    return res.status(200).json({
      success: true,
      message: `Invitation resent successfully to ${invitation.candidateEmail}.`,
      accessCode: rawCode,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: `Failed to resend invitation: ${error.message}`,
    });
  }
};

/**
 * Revokes an access code.
 */
export const revokeInvitation = async (req, res) => {
  try {
    const { id, invitationId } = req.params;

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

    const invitation = await Invitation.findOne({
      _id: invitationId,
      assessmentId: assessment._id,
    });

    if (!invitation) {
      return res.status(404).json({
        success: false,
        message: "Invitation not found.",
      });
    }

    invitation.status = "Revoked";
    await invitation.save();

    return res.status(200).json({
      success: true,
      message: `Access code for ${invitation.candidateEmail} has been revoked.`,
      invitation,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: `Failed to revoke invitation: ${error.message}`,
    });
  }
};
