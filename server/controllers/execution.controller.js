import mongoose from "mongoose";
import Assessment from "../models/assessment.model.js";
import AssessmentAttempt from "../models/assessmentAttempt.model.js";
import Question from "../models/question.model.js";
import Invitation from "../models/invitation.model.js";
import { executeCode, runAgainstTestCases, checkSandboxHealth } from "../services/sandbox.service.js";

// ─────────────────────────────────────────────────────────────────────────────
// HELPER UTILITIES
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Validates that the candidate's attempt is still active and within deadline.
 * Returns { attempt, error } — if error is non-null, send the error response immediately.
 */
async function getActiveAttempt(invitationId) {
  const attempt = await AssessmentAttempt.findOne({ invitationId });
  if (!attempt) {
    return { attempt: null, error: { status: 404, message: "Assessment attempt not found." } };
  }
  if (attempt.status === "Failed") {
    return { attempt: null, error: { status: 403, message: "Attempt has been disqualified due to proctoring violations." } };
  }
  if (attempt.status === "Completed") {
    return { attempt: null, error: { status: 400, message: "Assessment has already been submitted." } };
  }
  if (attempt.status === "Expired" || Date.now() > new Date(attempt.deadline).getTime()) {
    if (attempt.status !== "Expired") {
      attempt.status = "Expired";
      await attempt.save();
    }
    return { attempt: null, error: { status: 403, message: "Assessment time limit has expired." } };
  }
  return { attempt, error: null };
}

// ─────────────────────────────────────────────────────────────────────────────
// AUTO-SAVE MCQ ANSWER (FR-AUTO-01)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Saves a single MCQ answer selection to the attempt document.
 * Idempotent: re-selecting the same or a different option always overwrites.
 */
export const saveMcqAnswer = async (req, res) => {
  try {
    const { invitationId } = req.candidate;
    const { questionId, selectedOptionIndex } = req.body;

    if (!questionId || selectedOptionIndex === undefined || selectedOptionIndex === null) {
      return res.status(400).json({ success: false, message: "questionId and selectedOptionIndex are required." });
    }

    const { attempt, error } = await getActiveAttempt(invitationId);
    if (error) return res.status(error.status).json({ success: false, message: error.message });

    // Upsert answer in mcqAnswers array
    const existingIdx = attempt.mcqAnswers.findIndex(
      (a) => a.questionId.toString() === questionId
    );

    if (existingIdx >= 0) {
      attempt.mcqAnswers[existingIdx].selectedOptionIndex = selectedOptionIndex;
      attempt.mcqAnswers[existingIdx].savedAt = new Date();
    } else {
      attempt.mcqAnswers.push({ questionId, selectedOptionIndex, savedAt: new Date() });
    }

    await attempt.save();

    return res.status(200).json({
      success: true,
      savedAt: new Date().toISOString(),
      questionId,
      selectedOptionIndex,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: `Failed to save MCQ answer: ${err.message}` });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// AUTO-SAVE CODE DRAFT (FR-AUTO-01)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Saves the current code draft (language + source) for a coding question.
 * Does NOT execute code. Called on debounced keystrokes.
 */
export const saveCodeDraft = async (req, res) => {
  try {
    const { invitationId } = req.candidate;
    const { questionId, code, language } = req.body;

    if (!questionId || code === undefined) {
      return res.status(400).json({ success: false, message: "questionId and code are required." });
    }

    const { attempt, error } = await getActiveAttempt(invitationId);
    if (error) return res.status(error.status).json({ success: false, message: error.message });

    const existingIdx = attempt.codeSubmissions.findIndex(
      (c) => c.questionId.toString() === questionId
    );

    if (existingIdx >= 0) {
      attempt.codeSubmissions[existingIdx].code = code;
      attempt.codeSubmissions[existingIdx].language = language || attempt.codeSubmissions[existingIdx].language;
      attempt.codeSubmissions[existingIdx].savedAt = new Date();
    } else {
      attempt.codeSubmissions.push({
        questionId,
        code,
        language: language || "python",
        passedTestCases: 0,
        totalTestCases: 0,
        score: 0,
        savedAt: new Date(),
      });
    }

    await attempt.save();

    return res.status(200).json({
      success: true,
      savedAt: new Date().toISOString(),
      questionId,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: `Failed to save code draft: ${err.message}` });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// RUN CODE (Visible Sample Test Cases Only)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Executes candidate code against the VISIBLE sample test cases only.
 * Never exposes hidden test cases.
 */
export const runCode = async (req, res) => {
  try {
    const { questionId, code, language } = req.body;

    if (!questionId || !code || !language) {
      return res.status(400).json({ success: false, message: "questionId, code, and language are required." });
    }

    const { invitationId } = req.candidate;
    const { attempt, error } = await getActiveAttempt(invitationId);
    if (error) return res.status(error.status).json({ success: false, message: error.message });

    const question = await Question.findById(questionId).lean();
    if (!question || question.type !== "Coding") {
      return res.status(404).json({ success: false, message: "Coding question not found." });
    }

    // Enforce allowed languages
    const allowedLangs = question.codingData?.allowedLanguages || ["python", "javascript", "java", "cpp"];
    if (!allowedLangs.includes(language)) {
      return res.status(400).json({ success: false, message: `Language '${language}' is not allowed for this question.` });
    }

    // Use visible sample cases only — NEVER hidden test cases
    const visibleCases = [
      ...(question.codingData?.sampleCases || []),
      ...(question.codingData?.visibleCases || []),
    ];

    if (visibleCases.length === 0) {
      return res.status(400).json({ success: false, message: "No visible test cases available to run against." });
    }

    const results = await runAgainstTestCases({
      code,
      language,
      testCases: visibleCases,
      timeLimitS: question.codingData?.timeLimitSeconds || 5,
      memoryLimitKB: (question.codingData?.memoryLimitMB || 256) * 1024,
    });

    const passedCount = results.filter((r) => r.passed).length;

    // Save the draft code alongside
    const existingIdx = attempt.codeSubmissions.findIndex(
      (c) => c.questionId.toString() === questionId
    );
    if (existingIdx >= 0) {
      attempt.codeSubmissions[existingIdx].code = code;
      attempt.codeSubmissions[existingIdx].language = language;
      attempt.codeSubmissions[existingIdx].savedAt = new Date();
    } else {
      attempt.codeSubmissions.push({ questionId, code, language, passedTestCases: 0, totalTestCases: 0, score: 0, savedAt: new Date() });
    }
    await attempt.save();

    return res.status(200).json({
      success: true,
      passedCount,
      totalVisible: visibleCases.length,
      results: results.map((r, i) => ({
        testCaseIndex: i + 1,
        status: r.status,
        passed: r.passed,
        stdout: r.stdout,
        stderr: r.stderr,
        timeTakenMs: r.timeTakenMs,
        // NEVER expose expected output in run mode to discourage hardcoding
      })),
      sandboxAvailable: results[0]?.status !== "sandbox_unavailable",
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: `Run code failed: ${err.message}` });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// SUBMIT CODING SOLUTION (Hidden Test Cases — Scoring)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Runs candidate code against ALL hidden grading test cases.
 * Computes score (passed/total × marks). Updates attempt.codeSubmissions.
 * Never returns hidden test case inputs or expected outputs.
 */
export const submitCodingSolution = async (req, res) => {
  try {
    const { invitationId } = req.candidate;
    const { questionId, code, language } = req.body;

    if (!questionId || !code || !language) {
      return res.status(400).json({ success: false, message: "questionId, code, and language are required." });
    }

    const { attempt, error } = await getActiveAttempt(invitationId);
    if (error) return res.status(error.status).json({ success: false, message: error.message });

    const question = await Question.findById(questionId).lean();
    if (!question || question.type !== "Coding") {
      return res.status(404).json({ success: false, message: "Coding question not found." });
    }

    const allowedLangs = question.codingData?.allowedLanguages || ["python", "javascript", "java", "cpp"];
    if (!allowedLangs.includes(language)) {
      return res.status(400).json({ success: false, message: `Language '${language}' is not allowed for this question.` });
    }

    const hiddenCases = question.codingData?.hiddenTestCases || [];
    const totalCases = hiddenCases.length;

    let passedCases = 0;
    let totalTimeTakenMs = 0;
    let maxMemoryKB = 0;
    let hadCompilationError = false;
    let compilationError = "";
    let sandboxAvailable = true;

    if (totalCases > 0) {
      const results = await runAgainstTestCases({
        code,
        language,
        testCases: hiddenCases,
        timeLimitS: question.codingData?.timeLimitSeconds || 5,
        memoryLimitKB: (question.codingData?.memoryLimitMB || 256) * 1024,
      });

      for (const r of results) {
        if (r.status === "sandbox_unavailable") {
          sandboxAvailable = false;
          break;
        }
        if (r.status === "compilation_error") {
          hadCompilationError = true;
          compilationError = r.stderr;
          break;
        }
        if (r.passed) passedCases++;
        totalTimeTakenMs += r.timeTakenMs || 0;
        maxMemoryKB = Math.max(maxMemoryKB, r.memoryKB || 0);
      }
    }

    // Calculate score: proportional to passed test cases
    const score = totalCases > 0
      ? Math.round((passedCases / totalCases) * question.marks * 100) / 100
      : 0;

    // Update attempt codeSubmissions
    const existingIdx = attempt.codeSubmissions.findIndex(
      (c) => c.questionId.toString() === questionId
    );

    const submissionData = {
      questionId,
      code,
      language,
      passedTestCases: passedCases,
      totalTestCases: totalCases,
      score,
      savedAt: new Date(),
    };

    if (existingIdx >= 0) {
      Object.assign(attempt.codeSubmissions[existingIdx], submissionData);
    } else {
      attempt.codeSubmissions.push(submissionData);
    }

    await attempt.save();

    // Response: NEVER include hidden test case data
    return res.status(200).json({
      success: true,
      questionId,
      passedTestCases: sandboxAvailable ? passedCases : null,
      totalTestCases: sandboxAvailable ? totalCases : null,
      score: sandboxAvailable ? score : null,
      maxMarks: question.marks,
      timeTakenMs: totalTimeTakenMs,
      maxMemoryKB,
      hadCompilationError,
      compilationError: hadCompilationError ? compilationError : undefined,
      sandboxAvailable,
      message: sandboxAvailable
        ? `Solution evaluated: ${passedCases}/${totalCases} test cases passed.`
        : "Code saved. Sandbox is not configured — evaluation will run when sandbox is enabled.",
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: `Submit solution failed: ${err.message}` });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// MCQ SCORING ENGINE
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Evaluates all saved MCQ answers against the answer keys.
 * Applies positive marks and negative mark penalties.
 * Returns section-wise and total scores.
 */
async function scoreMCQAnswers(attempt, assessment, questions) {
  let totalScore = 0;
  const sectionScores = {};

  // Initialize section score map
  for (const sec of assessment.sections) {
    sectionScores[sec._id.toString()] = {
      sectionName: sec.name,
      score: 0,
      maxMarks: 0,
    };
  }

  for (const savedAnswer of attempt.mcqAnswers) {
    const question = questions.find(
      (q) => q._id.toString() === savedAnswer.questionId.toString()
    );
    if (!question || question.type !== "MCQ") continue;

    const correctIdx = question.mcqData?.correctOptionIndex;
    const positiveMarks = question.marks || 0;
    const negativeMarks = question.mcqData?.negativeMarks || 0;
    const secId = question.sectionId?.toString();

    if (secId && sectionScores[secId] !== undefined) {
      sectionScores[secId].maxMarks += positiveMarks;
    }

    if (savedAnswer.selectedOptionIndex === correctIdx) {
      const gain = positiveMarks;
      totalScore += gain;
      if (secId && sectionScores[secId] !== undefined) {
        sectionScores[secId].score += gain;
      }
    } else if (savedAnswer.selectedOptionIndex !== undefined && savedAnswer.selectedOptionIndex !== null) {
      // Wrong answer penalty
      const penalty = negativeMarks;
      totalScore -= penalty;
      if (secId && sectionScores[secId] !== undefined) {
        sectionScores[secId].score -= penalty;
      }
    }
  }

  return { totalScore, sectionScores };
}

// ─────────────────────────────────────────────────────────────────────────────
// FINALIZE ATTEMPT — Idempotent Submission (FR-AUTO-07)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Idempotently finalizes the assessment attempt.
 * Triggers: manual submit, time expiry, 3-strike proctoring.
 * Scores MCQ answers and aggregates coding scores into final scoreSummary.
 */
export const finalizeAttempt = async (req, res) => {
  try {
    const { invitationId, assessmentId } = req.candidate;

    const attempt = await AssessmentAttempt.findOne({ invitationId });
    if (!attempt) {
      return res.status(404).json({ success: false, message: "Attempt not found." });
    }

    // Idempotent: already finalized
    if (attempt.status === "Completed") {
      return res.status(200).json({
        success: true,
        alreadyFinalized: true,
        message: "Assessment was already submitted.",
        scoreSummary: attempt.scoreSummary,
        status: attempt.status,
      });
    }

    if (attempt.status === "Failed") {
      return res.status(200).json({
        success: true,
        alreadyFinalized: true,
        message: "Assessment attempt was disqualified due to proctoring violations.",
        status: attempt.status,
      });
    }

    const assessment = await Assessment.findById(assessmentId);
    if (!assessment) {
      return res.status(404).json({ success: false, message: "Assessment not found." });
    }

    const questions = await Question.find({ assessmentId }).lean();

    // ── Score MCQ Answers ──
    const { totalScore: mcqScore, sectionScores } = await scoreMCQAnswers(attempt, assessment, questions);

    // ── Aggregate Coding Scores ──
    let codingScore = 0;
    for (const sub of attempt.codeSubmissions) {
      codingScore += sub.score || 0;
      const codingQ = questions.find((q) => q._id.toString() === sub.questionId.toString());
      if (codingQ && codingQ.sectionId) {
        const secId = codingQ.sectionId.toString();
        if (sectionScores[secId]) {
          sectionScores[secId].maxMarks += codingQ.marks || 0;
          sectionScores[secId].score += sub.score || 0;
        }
      }
    }

    const totalScore = Math.max(0, mcqScore + codingScore);
    const totalMaxMarks = questions.reduce((acc, q) => acc + (q.marks || 0), 0) || 1;
    const percentage = Math.round((totalScore / totalMaxMarks) * 10000) / 100;

    const now = new Date();
    const timeTakenSeconds = Math.round(
      (now.getTime() - new Date(attempt.startTime).getTime()) / 1000
    );

    attempt.status = "Completed";
    attempt.timeTakenSeconds = timeTakenSeconds;
    attempt.scoreSummary = {
      sectionScores: Object.values(sectionScores),
      totalScore,
      totalMaxMarks,
      percentage,
    };

    await attempt.save();

    // Update assessment completion counter
    await Assessment.findByIdAndUpdate(assessmentId, { $inc: { completedCount: 1 } });

    return res.status(200).json({
      success: true,
      alreadyFinalized: false,
      status: "Completed",
      timeTakenSeconds,
      scoreSummary: {
        sectionScores: Object.values(sectionScores),
        totalScore,
        totalMaxMarks,
        percentage,
      },
      message: "Assessment submitted successfully. Your results are under evaluation.",
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: `Finalization failed: ${err.message}` });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// SANDBOX HEALTH CHECK
// ─────────────────────────────────────────────────────────────────────────────

export const sandboxHealth = async (req, res) => {
  const result = await checkSandboxHealth();
  return res.status(result.available ? 200 : 503).json(result);
};
