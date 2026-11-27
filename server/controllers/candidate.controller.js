import crypto from "crypto";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import Invitation from "../models/invitation.model.js";
import Assessment from "../models/assessment.model.js";
import AssessmentSet from "../models/assessmentSet.model.js";
import Question from "../models/question.model.js";
import AssessmentAttempt from "../models/assessmentAttempt.model.js";
import { uploadProctoringSnapshot } from "../services/cloudinary.service.js";

const JWT_SECRET = process.env.JWT_SECRET || "fallbackSuperSecretKey123";

/**
 * Middleware to authenticate student candidate attempt sessions.
 */
export const isCandidateAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    let token = null;

    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.split(" ")[1];
    } else if (req.cookies && req.cookies.candidateToken) {
      token = req.cookies.candidateToken;
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Candidate authentication token missing. Please verify your access code.",
      });
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    if (!decoded.invitationId || !decoded.assessmentId) {
      return res.status(401).json({
        success: false,
        message: "Invalid candidate token payload.",
      });
    }

    req.candidate = decoded;
    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: `Candidate authentication failed: ${error.message}`,
    });
  }
};

/**
 * Verifies candidate's single-use access code against stored SHA-256 hash.
 * Returns assessment instructions and candidate metadata without starting the assessment timer.
 */
export const verifyAccessCode = async (req, res) => {
  try {
    const { accessCode } = req.body;

    if (!accessCode || typeof accessCode !== "string") {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid access code (format: IQ-XXXXXXXX).",
      });
    }

    const cleanCode = accessCode.trim().toUpperCase();

    // Compute cryptographic SHA-256 hash
    const accessCodeHash = crypto
      .createHash("sha256")
      .update(cleanCode)
      .digest("hex");

    // Look up invitation
    const invitation = await Invitation.findOne({ accessCodeHash });
    if (!invitation) {
      return res.status(404).json({
        success: false,
        message: "Invalid access code. Please verify the code received in your invitation email.",
      });
    }

    // Check invitation revocation
    if (invitation.status === "Revoked") {
      return res.status(403).json({
        success: false,
        message: "This access code has been revoked by the recruiting organization.",
      });
    }

    // Check invitation expiration
    if (invitation.status === "Expired" || (invitation.expiresAt && new Date(invitation.expiresAt) < new Date())) {
      return res.status(403).json({
        success: false,
        message: "This access code has expired.",
      });
    }

    // Retrieve parent assessment
    const assessment = await Assessment.findById(invitation.assessmentId);
    if (!assessment) {
      return res.status(404).json({
        success: false,
        message: "Assessment not found or no longer available.",
      });
    }

    if (assessment.status === "Draft") {
      return res.status(403).json({
        success: false,
        message: "This assessment is currently in draft mode and not accepting attempts.",
      });
    }

    // Check availability window
    const now = new Date();
    if (assessment.availabilityWindow?.startTime && now < new Date(assessment.availabilityWindow.startTime)) {
      return res.status(403).json({
        success: false,
        message: `This assessment has not started yet. Scheduled start: ${new Date(
          assessment.availabilityWindow.startTime
        ).toLocaleString()}`,
      });
    }

    if (assessment.availabilityWindow?.endTime && now > new Date(assessment.availabilityWindow.endTime)) {
      return res.status(403).json({
        success: false,
        message: `This assessment window closed on ${new Date(
          assessment.availabilityWindow.endTime
        ).toLocaleString()}`,
      });
    }

    // Check prior attempt status
    const existingAttempt = await AssessmentAttempt.findOne({ invitationId: invitation._id });
    if (existingAttempt) {
      if (existingAttempt.status === "Completed") {
        return res.status(400).json({
          success: false,
          message: "You have already completed and submitted this assessment.",
        });
      }
      if (existingAttempt.status === "Failed") {
        return res.status(403).json({
          success: false,
          message: "Your assessment attempt was terminated due to proctoring policy violations.",
        });
      }
    }

    // Generate tamper-proof candidate token
    const candidateToken = jwt.sign(
      {
        invitationId: invitation._id,
        assessmentId: assessment._id,
        candidateEmail: invitation.candidateEmail,
        assignedSet: invitation.assignedSet,
      },
      JWT_SECRET,
      { expiresIn: "8h" }
    );

    // Compute duration and marks from sections / questions
    const totalDurationMinutes =
      assessment.sections && assessment.sections.length > 0
        ? assessment.sections.reduce((acc, s) => acc + (Number(s.durationMinutes) || 0), 0)
        : (Number(assessment.totalDurationMinutes) || 60);

    const questionsList = await Question.find({ assessmentId: assessment._id });
    const totalMarks = questionsList.reduce((acc, q) => acc + (Number(q.marks) || 0), 0) || 100;

    // Return instruction metadata without starting timer
    return res.status(200).json({
      success: true,
      message: "Access code verified successfully.",
      candidateToken,
      candidate: {
        name: invitation.candidateName || "Candidate",
        email: invitation.candidateEmail,
        assignedSet: invitation.assignedSet,
      },
      assessment: {
        _id: assessment._id,
        title: assessment.title,
        jobRole: assessment.jobRole,
        jobDescription: assessment.jobDescription,
        totalDurationMinutes,
        totalMarks,
        availabilityWindow: {
          startTime: assessment.availabilityWindow?.startTime || null,
          endTime: assessment.availabilityWindow?.endTime || null,
        },
        sections: assessment.sections.map((sec) => ({
          _id: sec._id,
          name: sec.name,
          durationMinutes: sec.durationMinutes,
          answerType: sec.answerType,
          order: sec.order,
          instructions: sec.instructions,
        })),
        proctoringPolicy: {
          fullscreenRequired: true,
          tabSwitchAllowed: false,
          maxViolations: 3,
          disclosure: "This assessment enforces automated browser event monitoring (tab-switching, window blurring, fullscreen exit). Reaching 3 violations terminates your attempt immediately.",
        },
      },
      existingAttempt: existingAttempt
        ? {
            status: existingAttempt.status,
            startTime: existingAttempt.startTime,
            deadline: existingAttempt.deadline,
          }
        : null,
    });
  } catch (error) {
    console.error("verifyAccessCode error:", error);
    return res.status(500).json({
      success: false,
      message: `Failed to verify access code: ${error.message}`,
    });
  }
};

/**
 * Initializes the attempt and authoritative server countdown timer.
 * Requires explicit acceptance of the pre-test agreement and proctoring disclosure.
 */
export const startAttempt = async (req, res) => {
  try {
    const { invitationId, assessmentId, assignedSet, candidateEmail } = req.candidate;
    const { agreeToTerms } = req.body;

    if (agreeToTerms !== true) {
      return res.status(400).json({
        success: false,
        message: "You must accept the proctoring policies and instructions to begin the assessment.",
      });
    }

    const assessment = await Assessment.findById(assessmentId);
    if (!assessment) {
      return res.status(404).json({
        success: false,
        message: "Assessment not found.",
      });
    }

    const invitation = await Invitation.findById(invitationId);
    if (!invitation) {
      return res.status(404).json({
        success: false,
        message: "Invitation not found.",
      });
    }

    let attempt = await AssessmentAttempt.findOne({ invitationId });
    const now = new Date();

    if (attempt) {
      if (attempt.status === "Failed") {
        return res.status(403).json({
          success: false,
          message: "Attempt terminated due to proctoring policy violations.",
        });
      }
      if (attempt.status === "Completed") {
        return res.status(400).json({
          success: false,
          message: "Assessment already completed.",
        });
      }

      // Check if attempt deadline has passed
      if (now > new Date(attempt.deadline)) {
        attempt.status = "Expired";
        await attempt.save();
        return res.status(403).json({
          success: false,
          message: "The assessment time limit has expired.",
        });
      }
    } else {
      // First attempt initialization: authoritative server clock starts now
      const totalDurationMinutes =
        assessment.sections && assessment.sections.length > 0
          ? assessment.sections.reduce((acc, s) => acc + (Number(s.durationMinutes) || 0), 0)
          : (Number(assessment.totalDurationMinutes) || 60);

      const durationMs = totalDurationMinutes * 60 * 1000;
      let deadline = new Date(now.getTime() + durationMs);

      // Clamp deadline to assessment availability window if sooner
      if (assessment.availabilityWindow?.endTime) {
        const windowEnd = new Date(assessment.availabilityWindow.endTime);
        if (windowEnd < deadline) {
          deadline = windowEnd;
        }
      }

      attempt = await AssessmentAttempt.create({
        assessmentId,
        invitationId,
        candidateEmail,
        assignedSet,
        startTime: now,
        deadline,
        status: "In Progress",
        currentSectionIndex: 0,
      });

      invitation.status = "Attempted";
      await invitation.save();
    }

    // Fetch questions assigned to this set
    let questionIds = [];
    const setConfig = await AssessmentSet.findOne({
      assessmentId,
      setIdentifier: assignedSet,
    });

    if (setConfig && Array.isArray(setConfig.sectionQuestionMapping)) {
      setConfig.sectionQuestionMapping.forEach((sec) => {
        if (Array.isArray(sec.questionIds)) {
          questionIds.push(...sec.questionIds);
        }
      });
    }

    let questionsQuery = { assessmentId };
    if (questionIds.length > 0) {
      questionsQuery = { _id: { $in: questionIds } };
    }

    const rawQuestions = await Question.find(questionsQuery).lean();

    // CRITICAL SECURITY PROJECTION:
    // Strip correctOptionIndex, hiddenTestCases, and explanations before serving to candidate
    const sanitizedQuestions = rawQuestions.map((q) => {
      const sanitized = {
        _id: q._id,
        sectionId: q.sectionId,
        type: q.type,
        title: q.title,
        statement: q.statement,
        marks: q.marks,
      };

      if (q.type === "MCQ" && q.mcqData) {
        sanitized.mcqData = {
          options: q.mcqData.options,
          negativeMarks: q.mcqData.negativeMarks || 0,
        };
      } else if (q.type === "Coding" && q.codingData) {
        sanitized.codingData = {
          inputFormat: q.codingData.inputFormat,
          outputFormat: q.codingData.outputFormat,
          constraints: q.codingData.constraints,
          sampleCases: q.codingData.sampleCases || [],
          visibleCases: q.codingData.visibleCases || [],
          timeLimitSeconds: q.codingData.timeLimitSeconds,
          memoryLimitMB: q.codingData.memoryLimitMB,
          questionTimerMinutes: q.codingData.questionTimerMinutes,
          allowedLanguages: q.codingData.allowedLanguages || ["java", "python", "cpp", "javascript"],
        };
      }

      return sanitized;
    });

    const remainingSeconds = Math.max(
      0,
      Math.round((new Date(attempt.deadline).getTime() - Date.now()) / 1000)
    );

    return res.status(200).json({
      success: true,
      message: "Assessment attempt started successfully.",
      attemptId: attempt._id,
      startTime: attempt.startTime,
      deadline: attempt.deadline,
      remainingSeconds,
      currentSectionIndex: attempt.currentSectionIndex || 0,
      proctoringViolationCount: attempt.proctoringViolationCount || 0,
      mcqAnswers: attempt.mcqAnswers || [],
      codeSubmissions: (attempt.codeSubmissions || []).map((cs) => ({
        questionId: cs.questionId,
        code: cs.code,
        language: cs.language,
        savedAt: cs.savedAt,
      })),
      sections: assessment.sections,
      questions: sanitizedQuestions,
    });
  } catch (error) {
    console.error("startAttempt error:", error);
    return res.status(500).json({
      success: false,
      message: `Failed to start assessment attempt: ${error.message}`,
    });
  }
};

/**
 * Tracks browser proctoring violations (tab switch, window blur, fullscreen exit).
 * Implements anti-double-counting debouncing and 3-strike immediate termination.
 */
export const recordViolation = async (req, res) => {
  try {
    const { invitationId } = req.candidate;
    const { violationType } = req.body;

    const validTypes = [
      "tab_switch",
      "fullscreen_exit",
      "window_blur",
      "camera_disabled",
      "mic_disabled",
      "audio_noise_detected",
    ];
    if (!validTypes.includes(violationType)) {
      return res.status(400).json({
        success: false,
        message: "Invalid violation type.",
      });
    }

    const attempt = await AssessmentAttempt.findOne({ invitationId });
    if (!attempt) {
      return res.status(404).json({
        success: false,
        message: "Active assessment attempt not found.",
      });
    }

    if (attempt.status === "Failed") {
      return res.status(200).json({
        success: false,
        terminated: true,
        violationCount: attempt.proctoringViolationCount,
        message: "Attempt already terminated due to previous violations.",
      });
    }

    if (attempt.status === "Completed") {
      return res.status(400).json({
        success: false,
        message: "Assessment already completed.",
      });
    }

    const now = Date.now();

    // Anti-Double-Counting Debounce:
    // If a violation was logged within the last 1500ms, debounce without incrementing strike count
    const lastLog = attempt.violationLogs[attempt.violationLogs.length - 1];
    if (lastLog && now - new Date(lastLog.timestamp).getTime() < 1500) {
      return res.status(200).json({
        success: true,
        debounced: true,
        violationCount: attempt.proctoringViolationCount,
        action: "debounced",
        message: "Violation event debounced.",
      });
    }

    // Increment strike count
    attempt.proctoringViolationCount += 1;
    const count = attempt.proctoringViolationCount;
    let action = "warning_1";
    let message = "Warning (Strike 1 of 3): Tab switch or window exit detected! Continued violations will terminate your test.";

    if (count === 2) {
      action = "warning_2";
      message = "Final Warning (Strike 2 of 3): One more violation will immediately disqualify and fail your assessment.";
    } else if (count >= 3) {
      action = "terminated";
      attempt.status = "Failed";
      attempt.failureReason = "Proctoring Violation: Repeated tab switching / window unfocus (3 strikes reached)";
      attempt.timeTakenSeconds = Math.round(
        (now - new Date(attempt.startTime).getTime()) / 1000
      );
      message = "Assessment Disqualified: You have reached 3 proctoring strikes. Your attempt has been terminated.";
    }

    attempt.violationLogs.push({
      type: violationType,
      timestamp: new Date(),
      count,
      action,
    });

    await attempt.save();

    return res.status(200).json({
      success: true,
      violationCount: count,
      action,
      terminated: attempt.status === "Failed",
      message,
    });
  } catch (error) {
    console.error("recordViolation error:", error);
    return res.status(500).json({
      success: false,
      message: `Failed to record violation: ${error.message}`,
    });
  }
};

/**
 * Returns current attempt state and authoritative remaining time for refresh/recovery.
 */
export const getAttemptState = async (req, res) => {
  try {
    const { invitationId } = req.candidate;

    const attempt = await AssessmentAttempt.findOne({ invitationId });
    if (!attempt) {
      return res.status(404).json({
        success: false,
        message: "Attempt not found.",
      });
    }

    const now = Date.now();
    const deadline = new Date(attempt.deadline).getTime();
    const remainingSeconds = Math.max(0, Math.round((deadline - now) / 1000));

    if (remainingSeconds === 0 && attempt.status === "In Progress") {
      attempt.status = "Expired";
      await attempt.save();
    }

    return res.status(200).json({
      success: true,
      status: attempt.status,
      failureReason: attempt.failureReason,
      startTime: attempt.startTime,
      deadline: attempt.deadline,
      remainingSeconds,
      currentSectionIndex: attempt.currentSectionIndex || 0,
      proctoringViolationCount: attempt.proctoringViolationCount || 0,
      mcqAnswers: attempt.mcqAnswers || [],
      codeSubmissions: (attempt.codeSubmissions || []).map((cs) => ({
        questionId: cs.questionId,
        code: cs.code,
        language: cs.language,
        savedAt: cs.savedAt,
      })),
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: `Failed to fetch attempt state: ${error.message}`,
    });
  }
};

/**
 * Uploads a periodic webcam snapshot to Cloudinary (or local fallback) and attaches it to the attempt.
 */
export const uploadWebcamSnapshot = async (req, res) => {
  try {
    const { invitationId } = req.candidate;
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({
        success: false,
        message: "Snapshot image file is required.",
      });
    }

    const attempt = await AssessmentAttempt.findOne({ invitationId });
    if (!attempt) {
      return res.status(404).json({
        success: false,
        message: "Assessment attempt not found.",
      });
    }

    if (attempt.status !== "In Progress") {
      return res.status(400).json({
        success: false,
        message: "Attempt is not in progress.",
      });
    }

    const uploaded = await uploadProctoringSnapshot(req.file.buffer, attempt._id.toString());

    attempt.webcamSnapshots.push({
      imageUrl: uploaded.url,
      publicId: uploaded.publicId,
      provider: uploaded.provider,
      capturedAt: new Date(),
    });
    await attempt.save();

    return res.status(200).json({
      success: true,
      snapshot: {
        imageUrl: uploaded.url,
        provider: uploaded.provider,
        capturedAt: new Date(),
      },
      totalSnapshots: attempt.webcamSnapshots.length,
    });
  } catch (error) {
    console.error("uploadWebcamSnapshot error:", error);
    return res.status(500).json({
      success: false,
      message: `Failed to upload webcam snapshot: ${error.message}`,
    });
  }
};

/**
 * Logs a sustained high-volume microphone audio alert on the attempt for company review.
 */
export const recordAudioAlert = async (req, res) => {
  try {
    const { invitationId } = req.candidate;
    const { level } = req.body;

    const attempt = await AssessmentAttempt.findOne({ invitationId });
    if (!attempt || attempt.status !== "In Progress") {
      return res.status(400).json({
        success: false,
        message: "Active assessment attempt not found.",
      });
    }

    attempt.audioAlerts.push({
      level: Number(level) || 0,
      detectedAt: new Date(),
    });
    await attempt.save();

    return res.status(200).json({
      success: true,
      totalAudioAlerts: attempt.audioAlerts.length,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: `Failed to record audio alert: ${error.message}`,
    });
  }
};

/**
 * Retrieves webcam snapshots, audio alerts, and violation logs for a candidate attempt (Company view).
 */
export const getAttemptProctoring = async (req, res) => {
  try {
    const { id: assessmentId, attemptId } = req.params;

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

    const attempt = await AssessmentAttempt.findOne({
      _id: attemptId,
      assessmentId: assessment._id,
    }).lean();

    if (!attempt) {
      return res.status(404).json({
        success: false,
        message: "Attempt not found.",
      });
    }

    return res.status(200).json({
      success: true,
      candidateEmail: attempt.candidateEmail,
      status: attempt.status,
      proctoringViolationCount: attempt.proctoringViolationCount || 0,
      violationLogs: attempt.violationLogs || [],
      webcamSnapshots: attempt.webcamSnapshots || [],
      audioAlerts: attempt.audioAlerts || [],
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: `Failed to load proctoring logs: ${error.message}`,
    });
  }
};
