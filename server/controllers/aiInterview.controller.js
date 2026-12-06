import crypto from "crypto";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import AIInterview from "../models/aiInterview.model.js";
import InterviewInvitation from "../models/interviewInvitation.model.js";
import InterviewSession from "../models/interviewSession.model.js";
import InterviewQuestion from "../models/interviewQuestion.model.js";
import InterviewResponse from "../models/interviewResponse.model.js";
import InterviewTranscript from "../models/interviewTranscript.model.js";
import InterviewEvent from "../models/interviewEvent.model.js";
import InterviewReport from "../models/interviewReport.model.js";
import { uploadInterviewSnapshot } from "../services/cloudinary.service.js";
import nodemailer from "nodemailer";

// Generic email helper (reuses existing SMTP config from .env)
async function sendEmail({ to, subject, html }) {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    console.log("[AI Interview] Email not sent (SMTP not configured):", subject, "to", to);
    return;
  }
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === "true",
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  await transporter.sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, to, subject, html });
}

// ─── LLM helper with automatic model fallback ─────────────────────────────────
async function callLLM(prompt) {
  const models = ["google/gemini-2.0-flash-001", "openai/gpt-4o-mini", "google/gemini-2.0-flash-exp:free"];
  let lastError = null;

  for (const model of models) {
    try {
      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: prompt }],
          temperature: 0.7,
        }),
      });
      if (!response.ok) {
        lastError = new Error(`LLM error (${model}): ${await response.text()}`);
        continue;
      }
      const data = await response.json();
      const content = data?.choices?.[0]?.message?.content;
      if (content && content.trim()) return content;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error("All LLM models failed");
}

function extractJSON(raw) {
  const cleaned = raw
    .replace(/```json\s*/gi, "")
    .replace(/```\s*/g, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error("Could not parse JSON from LLM response");
  }
}

async function appendTranscriptEntry(sessionId, interviewId, entry) {
  await InterviewTranscript.findOneAndUpdate(
    { sessionId },
    {
      $setOnInsert: { sessionId, interviewId },
      $push: { entries: entry },
    },
    { upsert: true, new: true }
  );
}

// ─── Company: Create Interview ─────────────────────────────────────────────
const editableInterviewFields = [
  "title", "jobRole", "jobDescription", "requiredSkills", "experienceLevel",
  "interviewType", "difficulty", "durationMinutes", "numberOfQuestions",
  "language", "resumeBasedQuestions", "dynamicFollowUps", "webcamRequired",
  "micRequired", "expiresAt", "maxAttempts",
];

function interviewSettings(body) {
  return Object.fromEntries(
    editableInterviewFields
      .filter((field) => Object.hasOwn(body, field))
      .map((field) => [field, body[field]])
  );
}

export async function createInterview(req, res) {
  try {
    const companyId = req.companyId;
    const { title, jobRole } = req.body;
    if (!title?.trim() || !jobRole?.trim()) {
      return res.status(400).json({ success: false, message: "Interview title and job role are required" });
    }
    const interview = new AIInterview({ ...interviewSettings(req.body), companyId, status: "Draft" });
    await interview.save();
    res.status(201).json({ success: true, interview });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ─── Company: Update Interview ─────────────────────────────────────────────
export async function updateInterview(req, res) {
  try {
    const interview = await AIInterview.findOneAndUpdate(
      { _id: req.params.id, companyId: req.companyId },
      { $set: interviewSettings(req.body) },
      { new: true, runValidators: true }
    );
    if (!interview) return res.status(404).json({ success: false, message: "Interview not found" });
    res.json({ success: true, interview });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ─── Company: Publish Interview ─────────────────────────────────────────────
export async function publishInterview(req, res) {
  try {
    const interview = await AIInterview.findOneAndUpdate(
      { _id: req.params.id, companyId: req.companyId },
      { status: "Published" },
      { new: true }
    );
    if (!interview) return res.status(404).json({ success: false, message: "Interview not found" });
    res.json({ success: true, interview });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ─── Company: Get All Interviews ───────────────────────────────────────────
export async function getCompanyInterviews(req, res) {
  try {
    const interviews = await AIInterview.find({ companyId: req.companyId }).sort({ createdAt: -1 });
    // For each interview, get candidate stats
    const withStats = await Promise.all(
      interviews.map(async (iv) => {
        const total = await InterviewInvitation.countDocuments({ interviewId: iv._id });
        const completed = await InterviewInvitation.countDocuments({
          interviewId: iv._id,
          status: "Completed",
        });
        return { ...iv.toObject(), candidateCount: total, completedCount: completed };
      })
    );
    res.json({ success: true, interviews: withStats });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ─── Company: Get Single Interview ─────────────────────────────────────────
export async function getInterviewById(req, res) {
  try {
    const interview = await AIInterview.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!interview) return res.status(404).json({ success: false, message: "Not found" });
    const invitations = await InterviewInvitation.find({ interviewId: interview._id }).sort({ createdAt: -1 });
    res.json({ success: true, interview, invitations });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ─── Company: Generate Invitation ──────────────────────────────────────────
export async function generateInvitation(req, res) {
  try {
    const interview = await AIInterview.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!interview) return res.status(404).json({ success: false, message: "Interview not found" });
    if (interview.status !== "Published")
      return res.status(400).json({ success: false, message: "Interview must be published first" });

    const { candidateName, candidateEmail } = req.body;
    if (!candidateName || !candidateEmail)
      return res.status(400).json({ success: false, message: "Candidate name and email required" });

    const token = crypto.randomBytes(32).toString("hex");
    const invitation = new InterviewInvitation({
      interviewId: interview._id,
      companyId: req.companyId,
      candidateName,
      candidateEmail: candidateEmail.toLowerCase(),
      invitationToken: token,
      expiresAt: interview.expiresAt || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });
    await invitation.save();
    await AIInterview.findByIdAndUpdate(interview._id, { $inc: { invitationsSent: 1 } });

    // Build invite link (frontend URL)
    const frontendUrl = process.env.FRONTEND_URL || process.env.RENDER_EXTERNAL_URL || "http://localhost:5173";
    const inviteLink = `${frontendUrl}/ai-interview/join/${token}`;

    // Send email
    try {
      await sendEmail({
        to: candidateEmail,
        subject: `You're invited: ${interview.title} - AI Interview`,
        html: `
          <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:20px;">
            <h2 style="color:#4f46e5;">AI Interview Invitation</h2>
            <p>Dear <strong>${candidateName}</strong>,</p>
            <p>You have been invited to participate in an AI-conducted interview for the position of <strong>${interview.jobRole}</strong>.</p>
            <ul>
              <li><strong>Interview:</strong> ${interview.title}</li>
              <li><strong>Duration:</strong> ${interview.durationMinutes} minutes</li>
              <li><strong>Difficulty:</strong> ${interview.difficulty}</li>
              <li><strong>Questions:</strong> ${interview.numberOfQuestions}</li>
            </ul>
            <p>Please click the button below to begin your interview when you're ready:</p>
            <a href="${inviteLink}" style="display:inline-block;background:#4f46e5;color:white;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:bold;">Start Interview</a>
            <p style="margin-top:20px;color:#666;font-size:13px;">
              This link is unique to you. Do not share it. It expires on ${invitation.expiresAt.toLocaleDateString()}.
            </p>
          </div>
        `,
      });
    } catch (emailErr) {
      console.error("Email send failed:", emailErr.message);
    }

    res.status(201).json({ success: true, invitation, inviteLink });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ─── Public: Validate Invitation Token ─────────────────────────────────────
export async function validateInvitation(req, res) {
  try {
    const invitation = await InterviewInvitation.findOne({
      invitationToken: req.params.token,
    }).populate("interviewId");

    if (!invitation) return res.status(404).json({ success: false, message: "Invalid invitation link" });

    const interview = invitation.interviewId;
    if (!interview) return res.status(404).json({ success: false, message: "Interview not found" });

    // Check expiry
    if (invitation.expiresAt && new Date() > invitation.expiresAt) {
      await InterviewInvitation.findByIdAndUpdate(invitation._id, { status: "Expired" });
      return res.status(400).json({ success: false, message: "This invitation has expired" });
    }

    if (invitation.status === "Disqualified") {
      return res.status(400).json({
        success: false,
        message: "This interview session was disqualified due to tab-switching violations.",
      });
    }

    if (invitation.status === "Completed") {
      return res.status(400).json({ success: false, message: "You have already completed this interview" });
    }

    // Check max attempts
    if (invitation.attemptCount >= interview.maxAttempts) {
      return res.status(400).json({ success: false, message: "Maximum attempts reached" });
    }

    res.json({
      success: true,
      invitation: {
        _id: invitation._id,
        candidateName: invitation.candidateName,
        candidateEmail: invitation.candidateEmail,
        status: invitation.status,
        attemptCount: invitation.attemptCount,
      },
      interview: {
        _id: interview._id,
        title: interview.title,
        jobRole: interview.jobRole,
        jobDescription: interview.jobDescription,
        requiredSkills: interview.requiredSkills,
        experienceLevel: interview.experienceLevel,
        interviewType: interview.interviewType,
        difficulty: interview.difficulty,
        durationMinutes: interview.durationMinutes,
        numberOfQuestions: interview.numberOfQuestions,
        language: interview.language,
        resumeBasedQuestions: interview.resumeBasedQuestions,
        webcamRequired: interview.webcamRequired,
        micRequired: interview.micRequired,
        dynamicFollowUps: interview.dynamicFollowUps,
        expiresAt: interview.expiresAt,
        maxAttempts: interview.maxAttempts,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ─── Public: Parse Candidate Resume PDF ────────────────────────────────────
export async function parseResume(req, res) {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ success: false, message: "Resume file is required" });
    }
    const uint8Array = new Uint8Array(req.file.buffer);
    const pdf = await pdfjsLib.getDocument({ data: uint8Array }).promise;
    let resumeText = "";
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      resumeText += content.items.map((item) => item.str).join(" ") + "\n";
    }
    resumeText = resumeText.replace(/\s+/g, " ").trim().slice(0, 6000);
    res.json({ success: true, resumeText });
  } catch (err) {
    res.status(500).json({ success: false, message: "Could not parse PDF resume: " + err.message });
  }
}

// ─── Public: Start Interview Session ───────────────────────────────────────
export async function startSession(req, res) {
  try {
    const { token, resumeText, consentGiven } = req.body;
    if (!token) return res.status(400).json({ success: false, message: "Token required" });
    if (!consentGiven) {
      return res.status(400).json({ success: false, message: "Recording and monitoring consent is required before starting." });
    }

    const invitation = await InterviewInvitation.findOne({ invitationToken: token }).populate("interviewId");
    if (!invitation) return res.status(404).json({ success: false, message: "Invalid token" });

    const interview = invitation.interviewId;
    if (invitation.status === "Disqualified")
      return res.status(403).json({ success: false, message: "Interview was disqualified due to tab-switching violations." });
    if (invitation.expiresAt && new Date() > invitation.expiresAt)
      return res.status(400).json({ success: false, message: "Invitation expired" });
    if (invitation.attemptCount >= interview.maxAttempts)
      return res.status(400).json({ success: false, message: "Max attempts reached" });

    // Create session
    const session = new InterviewSession({
      interviewId: interview._id,
      invitationId: invitation._id,
      candidateName: invitation.candidateName,
      candidateEmail: invitation.candidateEmail,
      startTime: new Date(),
      status: "InProgress",
      resumeText: resumeText || "",
      totalQuestions: interview.numberOfQuestions,
      consentGiven: true,
    });
    await session.save();

    // Initialize transcript document
    await new InterviewTranscript({
      sessionId: session._id,
      interviewId: interview._id,
      entries: [],
    }).save();

    // Update invitation
    await InterviewInvitation.findByIdAndUpdate(invitation._id, {
      $inc: { attemptCount: 1 },
      status: "Started",
      lastSessionId: session._id,
    });

    // Log consent event
    await new InterviewEvent({
      sessionId: session._id,
      type: "consent_given",
      description: "Candidate provided consent and started interview",
    }).save();

    res.status(201).json({ success: true, sessionId: session._id, interview });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ─── Public: Upload Webcam Snapshot (Cloudinary) ─────────────────────────────
export async function uploadSessionSnapshot(req, res) {
  try {
    const { sessionId } = req.body;
    if (!sessionId || !req.file?.buffer) {
      return res.status(400).json({ success: false, message: "sessionId and snapshot file are required" });
    }
    const session = await InterviewSession.findById(sessionId);
    if (!session || !session.consentGiven) {
      return res.status(403).json({ success: false, message: "Consent required before storing snapshots" });
    }

    const uploaded = await uploadInterviewSnapshot(req.file.buffer, sessionId);
    await InterviewSession.findByIdAndUpdate(sessionId, {
      $push: {
        snapshots: {
          url: uploaded.url,
          publicId: uploaded.publicId,
          provider: uploaded.provider,
          capturedAt: new Date(),
        },
      },
    });

    res.json({ success: true, snapshot: uploaded });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ─── Public: Generate First Question ────────────────────────────────────────
export async function generateFirstQuestion(req, res) {
  try {
    const { sessionId } = req.body;
    const session = await InterviewSession.findById(sessionId).populate("interviewId");
    if (!session) return res.status(404).json({ success: false, message: "Session not found" });

    const iv = session.interviewId;
    if (session.status === "Disqualified") {
      return res.json({
        success: true,
        disqualified: true,
        tabSwitchCount: session.tabSwitchCount || 4,
        question: null,
        interview: iv,
      });
    }
    if (session.status === "Completed") {
      return res.json({ success: true, done: true, question: null, interview: iv });
    }

    // Idempotent check: if questions already exist for this session (e.g. page refresh), return latest
    const existingQuestion = await InterviewQuestion.findOne({ sessionId }).sort({ questionIndex: -1 });
    if (existingQuestion) {
      return res.json({
        success: true,
        question: existingQuestion,
        interview: iv,
        tabSwitchCount: session.tabSwitchCount || 0,
      });
    }

    const skills = iv.requiredSkills?.length ? iv.requiredSkills.join(", ") : iv.jobRole;
    const resumeHint = iv.resumeBasedQuestions && session.resumeText
      ? `\nCandidate Resume Context:\n${session.resumeText.substring(0, 1200)}`
      : "";

    const prompt = `You are a professional ${iv.difficulty} ${iv.interviewType} interviewer conducting an interview in ${iv.language || "English"} for a ${iv.jobRole} position.
Job Description: ${iv.jobDescription || "Standard role expectations"}
Required skills: ${skills}
Experience level expected: ${iv.experienceLevel}${resumeHint}

Generate the FIRST technical interview question.
IMPORTANT ANTI-CHEAT STYLE GUIDELINES:
- Do NOT ask simple textbook definitions (e.g. "What is X?").
- Ask a practical, scenario-based, or decision-oriented question grounded in real engineering tradeoffs or the candidate's experience.
Return ONLY valid JSON in this exact format:
{
  "questionText": "Your question here",
  "topic": "Topic name (e.g. Core Concepts, OOP, API Design, etc.)",
  "questionType": "Main"
}`;

    let parsed;
    try {
      const raw = await callLLM(prompt);
      parsed = extractJSON(raw);
    } catch (llmErr) {
      console.warn("LLM fallback for Q1:", llmErr.message);
      const firstSkill = iv.requiredSkills?.[0] || iv.jobRole;
      parsed = {
        questionText: `To get started, could you explain your hands-on experience with ${firstSkill} and walk me through a challenging technical problem you solved recently?`,
        topic: firstSkill,
        questionType: "Main",
      };
    }

    const question = new InterviewQuestion({
      sessionId,
      interviewId: iv._id,
      questionIndex: 0,
      questionText: parsed.questionText,
      questionType: "Main",
      topic: parsed.topic || "",
    });
    await question.save();

    await appendTranscriptEntry(sessionId, iv._id, {
      speaker: "ai",
      text: parsed.questionText,
      questionIndex: 0,
      questionType: "Main",
      timestamp: new Date(),
    });

    await new InterviewEvent({
      sessionId,
      type: "question_asked",
      description: `Q1: ${parsed.questionText.substring(0, 100)}`,
      questionIndex: 0,
    }).save();

    res.json({ success: true, question, interview: iv, tabSwitchCount: session.tabSwitchCount || 0 });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ─── Shared Helper: Generate Follow-Up or Next Question ──────────────────────
async function createNextQuestionForSession(session, currentQuestionIndex, transcript, allowFollowUp = true) {
  const sessionId = session._id;
  const iv = session.interviewId;
  const nextIndex = currentQuestionIndex + 1;

  if (nextIndex >= iv.numberOfQuestions) {
    return { done: true, question: null };
  }

  const previousQs = await InterviewQuestion.find({ sessionId }).sort({ questionIndex: 1 });
  const previousResponses = await InterviewResponse.find({ sessionId }).sort({ questionIndex: 1 });

  const askedList = previousQs.map((q, idx) => `${idx + 1}. ${q.questionText}`).join("\n");
  const context = previousQs
    .map((q) => {
      const r = previousResponses.find((resp) => resp.questionIndex === q.questionIndex);
      return `Q${q.questionIndex + 1} [${q.topic || q.questionType}]: ${q.questionText}\nA${q.questionIndex + 1}: ${r ? r.transcript || "(no answer)" : "(no answer)"}`;
    })
    .join("\n\n");

  const skills = iv.requiredSkills?.length ? iv.requiredSkills.join(", ") : iv.jobRole;
  const resumeHint = iv.resumeBasedQuestions && session.resumeText
    ? `\nCandidate Resume Context:\n${session.resumeText.substring(0, 800)}`
    : "";
  const shouldFollowUp = allowFollowUp && iv.dynamicFollowUps && transcript && transcript.trim().length > 20;

  let prompt;
  if (shouldFollowUp) {
    prompt = `You are a professional ${iv.difficulty} ${iv.interviewType} interviewer conducting an interview in ${iv.language || "English"} for ${iv.jobRole}.
Required skills: ${skills}. Experience level: ${iv.experienceLevel}.${resumeHint}

Previous interview exchange:
${context}

The candidate's last answer was: "${transcript}"

Questions already asked (DO NOT repeat any of these):
${askedList}

Decide whether to:
1) Ask a STRICT, targeted FollowUp question directly referencing a specific phrase, claim, or design choice in the candidate's last answer:
   - Challenge an assumption or ask "Why choose X over Y?"
   - Ask about a specific edge case, failure mode, memory/concurrency issue, or bottleneck in what they just described
   - Ask for a concrete debugging example or implementation walkthrough
   - Prioritize probing deeper over moving on unless you have already asked multiple follow-ups on this topic.
2) Move to a new Main scenario-based topic/skill area not yet covered for Question ${nextIndex + 1} of ${iv.numberOfQuestions} (avoid generic textbook definitions!).

Return ONLY valid JSON:
{
  "questionText": "Your next question in ${iv.language || "English"}",
  "topic": "Topic name",
  "questionType": "FollowUp or Main",
  "action": "clarification | example | deeper | next",
  "reason": "Brief reason for this choice"
}`;
  } else {
    prompt = `You are a professional ${iv.difficulty} ${iv.interviewType} interviewer in ${iv.language || "English"} for ${iv.jobRole}.
Required skills: ${skills}. Experience level: ${iv.experienceLevel}.${resumeHint}

Previous interview exchange:
${context}

Questions already asked (DO NOT repeat any of these):
${askedList}

Generate Question ${nextIndex + 1} of ${iv.numberOfQuestions}. Move to a new topic or skill area not yet covered.
Return ONLY valid JSON:
{
  "questionText": "Your question here in ${iv.language || "English"}",
  "topic": "Topic name",
  "questionType": "Main"
}`;
  }

  let parsed;
  try {
    const raw = await callLLM(prompt);
    parsed = extractJSON(raw);
  } catch (llmErr) {
    console.warn("LLM fallback for Q" + (nextIndex + 1), llmErr.message);
    const skill = iv.requiredSkills?.[nextIndex % Math.max(1, iv.requiredSkills?.length || 1)] || iv.jobRole;
    parsed = {
      questionText: `Let's discuss ${skill}. Can you describe a practical scenario or design decision you would make when working with ${skill} in production?`,
      topic: skill,
      questionType: "Main",
    };
  }

  const qType = parsed.questionType === "FollowUp" ? "FollowUp" : "Main";
  const question = new InterviewQuestion({
    sessionId,
    interviewId: iv._id,
    questionIndex: nextIndex,
    questionText: parsed.questionText,
    questionType: qType,
    topic: parsed.topic || "",
    parentQuestionIndex: qType === "FollowUp" ? currentQuestionIndex : null,
  });
  await question.save();

  await appendTranscriptEntry(sessionId, iv._id, {
    speaker: "ai",
    text: parsed.questionText,
    questionIndex: nextIndex,
    questionType: qType,
    timestamp: new Date(),
  });

  await InterviewSession.findByIdAndUpdate(sessionId, { currentQuestionIndex: nextIndex });

  await new InterviewEvent({
    sessionId,
    type: "question_asked",
    description: `Q${nextIndex + 1} (${qType}): ${parsed.questionText.substring(0, 100)}`,
    questionIndex: nextIndex,
  }).save();

  return { done: false, question };
}

// ─── Public: Generate Follow-up or Next Question ────────────────────────────
export async function generateNextQuestion(req, res) {
  try {
    const { sessionId, currentQuestionIndex, transcript } = req.body;
    const session = await InterviewSession.findById(sessionId).populate("interviewId");
    if (!session) return res.status(404).json({ success: false, message: "Session not found" });

    const result = await createNextQuestionForSession(session, currentQuestionIndex, transcript, true);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ─── Public: GPT-Style Conversational Turn Handler ──────────────────────────
function fallbackClassifyIntent(text, currentQuestionText, forceSubmit) {
  const t = (text || "").trim();
  if (!t) {
    return forceSubmit
      ? { intent: "no_answer", spokenReply: "No problem, let's move on to the next question." }
      : { intent: "wait", spokenReply: "I didn't catch that. Take your time and speak whenever you're ready." };
  }
  if (/\b(repeat|say that again|ask again|didn'?t hear|could not hear|one more time|pardon)\b/i.test(t)) {
    return { intent: "repeat", spokenReply: `Of course. Let me repeat the question: ${currentQuestionText}` };
  }
  if (/\b(did not understand|didn'?t understand|don'?t understand|do not understand|clarify|what do you mean|explain the question|rephrase|simplify|give an example|which language)\b/i.test(t)) {
    return {
      intent: "clarify",
      spokenReply: `Sure, let me rephrase that more simply: In your own words, ${currentQuestionText}`,
    };
  }
  if (/\b(give me a second|give me a moment|let me think|hold on|wait a sec|wait a second|one moment)\b/i.test(t)) {
    return { intent: "wait", spokenReply: "Sure, take your time. I'm listening whenever you're ready." };
  }
  if (/\b(don'?t know|do not know|no idea|not sure about this|skip this|pass this|i cannot answer)\b/i.test(t)) {
    return { intent: "no_answer", spokenReply: "That's completely fine. Let's move on to the next question." };
  }
  return { intent: "answer", spokenReply: "Thank you for explaining that." };
}

export async function processConversationalTurn(req, res) {
  try {
    const {
      sessionId,
      questionId,
      currentQuestionIndex,
      utterance,
      timeTakenSeconds,
      responseLatencySeconds,
      forceSubmit,
    } = req.body;

    const session = await InterviewSession.findById(sessionId).populate("interviewId");
    if (!session) return res.status(404).json({ success: false, message: "Session not found" });
    if (session.status === "Disqualified") {
      return res.json({ success: true, disqualified: true, advance: false, done: true });
    }

    const iv = session.interviewId;
    const questionFilter = { sessionId, questionIndex: currentQuestionIndex };
    if (questionId) questionFilter._id = questionId;
    const currentQ = await InterviewQuestion.findOne(questionFilter);
    if (!currentQ) return res.status(404).json({ success: false, message: "Question not found" });

    const cleanUtterance = (utterance || "").trim();
    const numericLatency = typeof responseLatencySeconds === "number" && responseLatencySeconds >= 0
      ? Number(responseLatencySeconds.toFixed(1))
      : null;

    if (!cleanUtterance && !forceSubmit) {
      return res.json({
        success: true,
        intent: "wait",
        spokenReply: "I didn't catch that. Take your time and speak whenever you're ready.",
        advance: false,
        done: false,
      });
    }

    // Record candidate's spoken turn in transcript
    if (cleanUtterance) {
      await appendTranscriptEntry(sessionId, iv._id, {
        speaker: "candidate",
        text: cleanUtterance,
        questionIndex: currentQuestionIndex,
        questionType: null,
        timestamp: new Date(),
        durationSeconds: timeTakenSeconds || 0,
        responseLatencySeconds: numericLatency,
      });
    }

    // Pull short recent conversation on this question for context
    const transcriptDoc = await InterviewTranscript.findOne({ sessionId });
    const recentOnQuestion = (transcriptDoc?.entries || [])
      .filter((e) => e.questionIndex === currentQuestionIndex)
      .slice(-6)
      .map((e) => `${e.speaker === "ai" ? "Interviewer" : "Candidate"}: ${e.text}`)
      .join("\n");

    let classification;
    if (!cleanUtterance && forceSubmit) {
      classification = {
        intent: "no_answer",
        spokenReply: "No problem, let's move on to the next question.",
      };
    } else {
      const intentPrompt = `You are a real-time conversational AI interviewer speaking naturally in ${iv.language || "English"} for a ${iv.jobRole} (${iv.difficulty}) interview.

Current Question (Q${currentQuestionIndex + 1}): "${currentQ.questionText}"

Recent exchange on this question:
${recentOnQuestion}

The candidate just said: "${cleanUtterance}"

Classify the candidate's intent into ONE of these exact values:
- "repeat": Candidate is asking you to repeat or say the question again.
  -> spokenReply: Briefly say "Of course" and repeat/read the question clearly again.
- "clarify": Candidate says they did not understand the question OR asks a clarifying question about what you mean (e.g. "I did not understand", "Should I explain with React or vanilla JS?").
  -> spokenReply: Politely rephrase the question in simpler, clearer terms or answer their clarifying question WITHOUT giving away the technical answer, then invite them to answer.
- "wait": Candidate only asks for a brief pause to think (e.g. "Wait a second", "Let me think").
  -> spokenReply: Encouragingly say "Sure, take your time. Whenever you're ready."
- "no_answer": Candidate explicitly says they do not know the answer or wants to skip (e.g. "I don't know", "I don't know the answer", "No idea", "Skip").
  -> spokenReply: Politely acknowledge without judgment (e.g. "No worries at all, that's completely okay. Let's move on.").
- "answer": Candidate is attempting to answer the technical question (even if partial or conversational).
  -> spokenReply: One short, warm interviewer acknowledgment (e.g. "Got it, thank you." or "Thanks for walking through that."). Do NOT ask the next question inside spokenReply — the system will append the next question separately.

Return ONLY valid JSON:
{
  "intent": "repeat | clarify | wait | no_answer | answer",
  "spokenReply": "Natural spoken response in ${iv.language || "English"}"
}`;

      try {
        const raw = await callLLM(intentPrompt);
        const parsed = extractJSON(raw);
        const allowed = ["repeat", "clarify", "wait", "no_answer", "answer"];
        if (allowed.includes(parsed.intent) && parsed.spokenReply) {
          classification = parsed;
        } else {
          classification = fallbackClassifyIntent(cleanUtterance, currentQ.questionText, forceSubmit);
        }
      } catch {
        classification = fallbackClassifyIntent(cleanUtterance, currentQ.questionText, forceSubmit);
      }
    }

    const { intent, spokenReply } = classification;

    // Non-advancing conversational turns: repeat / clarify / wait
    if (intent === "repeat" || intent === "clarify" || intent === "wait") {
      await appendTranscriptEntry(sessionId, iv._id, {
        speaker: "ai",
        text: spokenReply,
        questionIndex: currentQuestionIndex,
        questionType: "System",
        timestamp: new Date(),
      });
      return res.json({
        success: true,
        intent,
        spokenReply,
        advance: false,
        done: false,
      });
    }

    // Advancing turns: "no_answer" or "answer"
    const recordedTranscript =
      intent === "no_answer"
        ? cleanUtterance || "Candidate stated they do not know the answer."
        : cleanUtterance;

    await new InterviewResponse({
      sessionId,
      questionId: currentQ._id,
      questionIndex: currentQuestionIndex,
      questionText: currentQ.questionText,
      transcript: recordedTranscript,
      timeTakenSeconds: timeTakenSeconds || 0,
      responseLatencySeconds: numericLatency,
    }).save();

    if (intent === "answer" && numericLatency !== null && numericLatency >= 8) {
      await new InterviewEvent({
        sessionId,
        type: "high_response_latency",
        description: `Delayed speech start (${numericLatency}s pause before speaking) on Q${currentQuestionIndex + 1}`,
        questionIndex: currentQuestionIndex,
      }).save();
    }

    await new InterviewEvent({
      sessionId,
      type: "response_submitted",
      description: intent === "no_answer"
        ? `Q${currentQuestionIndex + 1}: Candidate passed / stated unknown`
        : `Answer for Q${currentQuestionIndex + 1} submitted`,
      questionIndex: currentQuestionIndex,
    }).save();

    const nextResult = await createNextQuestionForSession(
      session,
      currentQuestionIndex,
      recordedTranscript,
      intent === "answer" // Skip follow-ups when candidate said "I don't know"
    );

    if (nextResult.done) {
      return res.json({
        success: true,
        intent,
        spokenReply,
        advance: true,
        done: true,
        question: null,
      });
    }

    return res.json({
      success: true,
      intent,
      spokenReply,
      advance: true,
      done: false,
      question: nextResult.question,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ─── Public: Submit Response ─────────────────────────────────────────────────
export async function submitResponse(req, res) {
  try {
    const { sessionId, questionId, questionIndex, transcript, timeTakenSeconds } = req.body;

    const session = await InterviewSession.findById(sessionId);
    if (!session) return res.status(404).json({ success: false, message: "Session not found" });

    const question = await InterviewQuestion.findOne({ _id: questionId, sessionId, questionIndex });
    if (!question) return res.status(404).json({ success: false, message: "Question not found" });

    const response = new InterviewResponse({
      sessionId,
      questionId: question._id,
      questionIndex: question.questionIndex,
      questionText: question.questionText,
      transcript: transcript || "",
      timeTakenSeconds: timeTakenSeconds || 0,
    });
    await response.save();

    await appendTranscriptEntry(sessionId, session.interviewId, {
      speaker: "candidate",
      text: transcript?.trim() || "(No verbal response recorded)",
      questionIndex,
      questionType: null,
      timestamp: new Date(),
      durationSeconds: timeTakenSeconds || 0,
    });

    await new InterviewEvent({
      sessionId,
      type: "response_submitted",
      description: `Answer for Q${questionIndex + 1} submitted`,
      questionIndex,
    }).save();

    res.json({ success: true, response });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ─── Public: Log Monitoring Event ───────────────────────────────────────────
export async function logEvent(req, res) {
  try {
    const { sessionId, type, description, questionIndex } = req.body;
    const event = new InterviewEvent({ sessionId, type, description, questionIndex });
    await event.save();

    if ((type === "tab_switch" || type === "window_blur") && sessionId) {
      const updated = await InterviewSession.findByIdAndUpdate(
        sessionId,
        { $inc: { tabSwitchCount: 1 } },
        { new: true }
      );
      if (updated) {
        const count = updated.tabSwitchCount;
        // Max 3 tab/window switches allowed; 4th violation disqualifies the interview
        if (count >= 4 && updated.status === "InProgress") {
          const endTime = new Date();
          const durationSeconds = updated.startTime
            ? Math.floor((endTime - updated.startTime) / 1000)
            : 0;
          const reason = "Exceeded maximum allowed tab/window switches (disqualified on 4th focus violation)";

          await InterviewSession.findByIdAndUpdate(sessionId, {
            status: "Disqualified",
            endTime,
            durationSeconds,
            disqualificationReason: reason,
          });
          await InterviewInvitation.findByIdAndUpdate(updated.invitationId, {
            status: "Disqualified",
          });
          await new InterviewEvent({
            sessionId,
            type: "disqualified",
            description: reason,
            questionIndex,
          }).save();
          await appendTranscriptEntry(sessionId, updated.interviewId, {
            speaker: "ai",
            text: `[System Notice] ${reason}`,
            questionIndex: questionIndex ?? 0,
            questionType: "System",
            timestamp: new Date(),
          });

          generateReportAsync(sessionId).catch((err) => console.error("Report generation error:", err));

          return res.json({
            success: true,
            event,
            tabSwitchCount: count,
            maxAllowed: 3,
            disqualified: true,
            reason,
          });
        }
        return res.json({
          success: true,
          event,
          tabSwitchCount: count,
          maxAllowed: 3,
          disqualified: updated.status === "Disqualified",
        });
      }
    }

    res.json({ success: true, event });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ─── Public: End Session ─────────────────────────────────────────────────────
export async function endSession(req, res) {
  try {
    const { sessionId } = req.body;
    const session = await InterviewSession.findById(sessionId);
    if (!session) return res.status(404).json({ success: false, message: "Session not found" });

    if (session.status === "Disqualified") {
      return res.json({ success: true, sessionId, disqualified: true, message: "Interview was already disqualified." });
    }

    const endTime = new Date();
    const durationSeconds = session.startTime ? Math.floor((endTime - session.startTime) / 1000) : 0;

    await InterviewSession.findByIdAndUpdate(sessionId, {
      status: "Completed",
      endTime,
      durationSeconds,
    });

    await InterviewInvitation.findByIdAndUpdate(session.invitationId, { status: "Completed" });

    await new InterviewEvent({ sessionId, type: "interview_end", description: "Interview ended" }).save();

    // Trigger report generation (async, don't wait)
    generateReportAsync(sessionId).catch((err) => console.error("Report generation error:", err));

    res.json({ success: true, sessionId, message: "Interview ended. Report is being generated." });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ─── Internal: Generate Report (async) ──────────────────────────────────────
async function generateReportAsync(sessionId) {
  const existingReport = await InterviewReport.findOne({ sessionId });
  if (existingReport) return;

  const session = await InterviewSession.findById(sessionId).populate("interviewId");
  const iv = session.interviewId;
  const questions = await InterviewQuestion.find({ sessionId }).sort({ questionIndex: 1 });
  const responses = await InterviewResponse.find({ sessionId }).sort({ questionIndex: 1 });
  const events = await InterviewEvent.find({ sessionId });

  if (questions.length === 0) {
    // No questions asked, create minimal report
    await new InterviewReport({
      sessionId,
      interviewId: iv._id,
      invitationId: session.invitationId,
      candidateName: session.candidateName,
      candidateEmail: session.candidateEmail,
      jobRole: iv.jobRole,
      interviewTitle: iv.title,
      overallScore: 0,
      technicalScore: 0,
      communicationScore: 0,
      problemSolvingScore: 0,
      strengths: [],
      improvements: ["Interview was not completed"],
      topicsForReview: iv.requiredSkills,
      questionEvaluations: [],
      recommendation: "Pending",
      durationSeconds: session.durationSeconds,
      totalQuestions: iv.numberOfQuestions,
      answeredQuestions: 0,
      monitoringEventCount: events.length,
    }).save();
    return;
  }

  const qaPairs = questions.map((q) => {
    const r = responses.find((r) => r.questionIndex === q.questionIndex);
    return `Q${q.questionIndex + 1} [${q.topic || q.questionType}]: ${q.questionText}\nAnswer: ${r ? r.transcript || "(no answer given)" : "(no answer given)"}`;
  });

  const evaluationPrompt = `You are an expert technical interviewer evaluating a candidate for the role of ${iv.jobRole}.
Experience level: ${iv.experienceLevel}. Difficulty: ${iv.difficulty}.
Required skills: ${iv.requiredSkills.join(", ")}.

Here are the interview Q&A pairs:
${qaPairs.join("\n\n")}

Evaluate each answer and provide a comprehensive performance report.
Score each answer out of 10 on: technicalScore, completenessScore, clarityScore, overallScore.
Also provide overall scores out of 10 for: technicalScore, communicationScore, problemSolvingScore, overallScore.

IMPORTANT GUIDELINES:
- Evaluate only the technical content and communication of answers
- Do NOT judge personality, confidence, emotion, appearance, accent, or facial expressions
- Be fair and constructive in feedback
- Base recommendation on evidence from answers only

Return ONLY valid JSON in this exact format:
{
  "overallScore": 7,
  "technicalScore": 7,
  "communicationScore": 7,
  "problemSolvingScore": 7,
  "strengths": ["strength1", "strength2"],
  "improvements": ["improvement1", "improvement2"],
  "topicsForReview": ["topic1"],
  "recommendation": "Hire",
  "questionEvaluations": [
    {
      "questionIndex": 0,
      "questionText": "...",
      "questionType": "Main",
      "transcript": "...",
      "technicalScore": 7,
      "completenessScore": 7,
      "clarityScore": 7,
      "overallScore": 7,
      "feedback": "...",
      "strengths": ["..."],
      "improvements": ["..."]
    }
  ]
}`;

  let parsed;
  try {
    const raw = await callLLM(evaluationPrompt);
    parsed = extractJSON(raw);
  } catch (llmErr) {
    console.warn("LLM report fallback triggered:", llmErr.message);
    const answered = responses.filter((r) => r.transcript && r.transcript.trim().length > 0).length;
    const baseScore = questions.length > 0 ? Math.min(8, Math.max(3, Math.round((answered / questions.length) * 7))) : 0;
    parsed = {
      overallScore: baseScore,
      technicalScore: baseScore,
      communicationScore: baseScore,
      problemSolvingScore: baseScore,
      strengths: answered > 0 ? ["Completed interview responses"] : [],
      improvements: ["Automated AI evaluation fallback used — human review recommended"],
      topicsForReview: iv.requiredSkills || [],
      recommendation: "Consider",
      questionEvaluations: questions.map((q, i) => {
        const r = responses.find((resp) => resp.questionIndex === q.questionIndex);
        const hasAns = r && r.transcript && r.transcript.trim().length > 0;
        const qScore = hasAns ? baseScore : 0;
        return {
          questionIndex: i,
          questionText: q.questionText,
          questionType: q.questionType,
          transcript: r ? r.transcript : "",
          technicalScore: qScore,
          completenessScore: qScore,
          clarityScore: qScore,
          overallScore: qScore,
          feedback: hasAns
            ? "Response recorded. Please review the candidate transcript for detailed technical assessment."
            : "No spoken response was recorded for this question.",
          strengths: [],
          improvements: [],
        };
      }),
    };
  }

  // Build questionEvaluations with proper data
  const questionEvaluations = (parsed.questionEvaluations || []).map((qe, i) => {
    const q = questions[i];
    const r = responses.find((r) => r.questionIndex === i);
    return {
      questionIndex: i,
      questionText: q ? q.questionText : qe.questionText,
      questionType: q ? q.questionType : "Main",
      transcript: r ? r.transcript : "",
      responseLatencySeconds: r?.responseLatencySeconds ?? null,
      technicalScore: qe.technicalScore || 0,
      completenessScore: qe.completenessScore || 0,
      clarityScore: qe.clarityScore || 0,
      overallScore: qe.overallScore || 0,
      feedback: qe.feedback || "",
      strengths: qe.strengths || [],
      improvements: qe.improvements || [],
    };
  });

  const latencies = responses
    .map((r) => r.responseLatencySeconds)
    .filter((v) => typeof v === "number" && v >= 0);
  const avgResponseLatencySeconds = latencies.length > 0
    ? Number((latencies.reduce((a, b) => a + b, 0) / latencies.length).toFixed(1))
    : null;

  const monitoringEvents = events.filter(
    (e) => !["interview_start", "interview_end", "question_asked", "response_submitted", "consent_given"].includes(e.type)
  );

  const report = new InterviewReport({
    sessionId,
    interviewId: iv._id,
    invitationId: session.invitationId,
    candidateName: session.candidateName,
    candidateEmail: session.candidateEmail,
    jobRole: iv.jobRole,
    interviewTitle: iv.title,
    overallScore: parsed.overallScore || 0,
    technicalScore: parsed.technicalScore || 0,
    communicationScore: parsed.communicationScore || 0,
    problemSolvingScore: parsed.problemSolvingScore || 0,
    strengths: parsed.strengths || [],
    improvements: parsed.improvements || [],
    topicsForReview: parsed.topicsForReview || [],
    questionEvaluations,
    recommendation: parsed.recommendation || "Pending",
    durationSeconds: session.durationSeconds,
    avgResponseLatencySeconds,
    totalQuestions: iv.numberOfQuestions,
    answeredQuestions: responses.length,
    monitoringEventCount: monitoringEvents.length,
  });
  await report.save();
}

// ─── Company: Get Report by Session ─────────────────────────────────────────
export async function getSessionReport(req, res) {
  try {
    const { sessionId } = req.params;
    const session = await InterviewSession.findById(sessionId);
    if (!session) return res.status(404).json({ success: false, message: "Session not found" });

    // Verify this session belongs to company
    const interview = await AIInterview.findOne({ _id: session.interviewId, companyId: req.companyId });
    if (!interview) return res.status(403).json({ success: false, message: "Access denied" });

    let report = await InterviewReport.findOne({ sessionId });
    const events = await InterviewEvent.find({ sessionId }).sort({ timestamp: 1 });
    const questions = await InterviewQuestion.find({ sessionId }).sort({ questionIndex: 1 });
    const responses = await InterviewResponse.find({ sessionId }).sort({ questionIndex: 1 });
    const transcript = await InterviewTranscript.findOne({ sessionId });

    res.json({ success: true, report, session, events, questions, responses, transcript, interview });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ─── Public: Candidate Dashboard (Assigned, Upcoming, Completed) ───────────
export async function getCandidateDashboard(req, res) {
  try {
    const invitation = req.interviewInvitation;
    const interview = await AIInterview.findById(invitation.interviewId)
      .select("title jobRole durationMinutes numberOfQuestions difficulty maxAttempts status");
    if (!interview) return res.status(404).json({ success: false, message: "Interview not found" });

    const isExpired = Boolean(invitation.expiresAt && new Date() > invitation.expiresAt);
    const maxReached = invitation.attemptCount >= interview.maxAttempts;
    const isCompleted = ["Completed", "Shortlisted", "Rejected", "Disqualified"].includes(invitation.status);

    res.json({
      success: true,
      candidateEmail: invitation.candidateEmail,
      candidateName: invitation.candidateName,
      interviews: [{
        _id: invitation._id,
        interviewId: interview,
        status: invitation.status,
        attemptCount: invitation.attemptCount,
        expiresAt: invitation.expiresAt,
        isExpired,
        maxReached,
        eligible: !isExpired && !maxReached && !isCompleted && interview.status === "Published",
      }],
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ─── Public: Get Candidate's Interview (by token) ───────────────────────────
export async function getCandidateInterview(req, res) {
  try {
    const invitation = await InterviewInvitation.findOne({
      invitationToken: req.params.token,
    }).populate("interviewId lastSessionId");
    if (!invitation) return res.status(404).json({ success: false, message: "Not found" });
    res.json({ success: true, invitation });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ─── Company: List all candidates for an interview ──────────────────────────
export async function getInterviewCandidates(req, res) {
  try {
    const interview = await AIInterview.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!interview) return res.status(404).json({ success: false, message: "Not found" });

    const invitations = await InterviewInvitation.find({ interviewId: interview._id })
      .populate("lastSessionId")
      .sort({ createdAt: -1 });

    // Add report info for completed ones
    const withReports = await Promise.all(
      invitations.map(async (inv) => {
        let report = null;
        if (inv.lastSessionId) {
          report = await InterviewReport.findOne({ sessionId: inv.lastSessionId._id });
        }
        return { ...inv.toObject(), report };
      })
    );

    res.json({ success: true, interview, candidates: withReports });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ─── Company: Shortlist / Reject Candidate ──────────────────────────────────
export async function updateCandidateStatus(req, res) {
  try {
    const { invitationId, status } = req.body;
    if (!["Shortlisted", "Rejected"].includes(status))
      return res.status(400).json({ success: false, message: "Status must be Shortlisted or Rejected" });

    const invitation = await InterviewInvitation.findOneAndUpdate(
      { _id: invitationId, companyId: req.companyId },
      { status },
      { new: true }
    );
    if (!invitation) return res.status(404).json({ success: false, message: "Not found" });
    res.json({ success: true, invitation });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ─── Public: Poll report status (candidate side, by sessionId + token) ──────
export async function getReportStatus(req, res) {
  try {
    const { sessionId } = req.params;
    const report = await InterviewReport.exists({ sessionId });
    res.json({ success: true, ready: Boolean(report) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}
