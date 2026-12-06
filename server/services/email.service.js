import nodemailer from "nodemailer";

// In-memory log of dispatched emails (useful for testing and local inspection)
export const emailDispatchLog = [];

/**
 * Creates a reusable email transporter.
 * Falls back to simulation mode if SMTP credentials are not configured.
 */
const getTransporter = () => {
  if (
    process.env.SMTP_HOST &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASS
  ) {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: process.env.SMTP_SECURE === "true",
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }
  return null;
};

/**
 * Dispatches an assessment invitation email to an eligible candidate.
 */
export const sendInvitationEmail = async ({
  to,
  candidateName,
  companyName,
  assessmentTitle,
  accessCode,
  testUrl,
  startTime,
  endTime,
  assignedSet,
}) => {
  const frontendUrl = process.env.FRONTEND_URL || process.env.RENDER_EXTERNAL_URL || "http://localhost:5173";
  const portalUrl = testUrl || `${frontendUrl}/portal?code=${encodeURIComponent(accessCode)}`;
  const formattedStart = startTime ? new Date(startTime).toLocaleString() : "Available upon receipt";
  const formattedEnd = endTime ? new Date(endTime).toLocaleString() : "Check portal instructions";

  const subject = `Invitation: ${assessmentTitle} by ${companyName}`;

  const textBody = `
Dear ${candidateName || "Candidate"},

You have been invited by ${companyName} to take the online recruitment assessment: "${assessmentTitle}".

YOUR ASSESSMENT ACCESS DETAILS:
- Access Code: ${accessCode}
- Assigned Set: ${assignedSet || "Standard"}
- Assessment Link: ${portalUrl}
- Schedule: ${formattedStart} to ${formattedEnd}

CONFIDENTIALITY & INSTRUCTIONS:
1. This access code is strictly confidential, single-use, and bound to your email address (${to}).
2. Do not share this code with anyone. Attempting to share or reuse this code will disqualify your submission.
3. The assessment requires a desktop or laptop computer with a modern browser and full-screen proctoring enabled.
4. Tab switching and window exits are strictly monitored.

Best regards,
${companyName} Recruitment Team
InterviewIQ Assessment Platform
  `.trim();

  const htmlBody = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
      <div style="margin-bottom: 20px;">
        <span style="font-size: 11px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px; color: #64748b;">Official Assessment Invitation</span>
        <h2 style="margin: 4px 0 0 0; color: #0f172a; font-size: 22px;">${assessmentTitle}</h2>
        <p style="margin: 2px 0 0 0; color: #475569; font-size: 14px;">Organized by <strong>${companyName}</strong></p>
      </div>

      <p style="color: #334155; font-size: 14px; line-height: 1.6;">
        Dear <strong>${candidateName || "Candidate"}</strong>,<br/>
        You have been selected to take the online recruitment screening assessment for <strong>${companyName}</strong>.
      </p>

      <div style="background-color: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 18px; margin: 20px 0;">
        <p style="margin: 0 0 8px 0; font-size: 12px; font-weight: bold; color: #475569; text-transform: uppercase;">Your Confidential Access Code</p>
        <div style="font-size: 26px; font-family: monospace; font-weight: bold; letter-spacing: 3px; color: #0f172a; margin-bottom: 12px;">
          ${accessCode}
        </div>
        <p style="margin: 0; font-size: 12px; color: #64748b;">
          Assigned Set: <strong>${assignedSet || "Set A"}</strong> | Window: <strong>${formattedStart}</strong> to <strong>${formattedEnd}</strong>
        </p>
      </div>

      <div style="margin: 24px 0; text-align: center;">
        <a href="${portalUrl}" style="background-color: #0f172a; color: #ffffff; padding: 12px 28px; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 14px; display: inline-block;">
          Start Assessment Portal
        </a>
      </div>

      <div style="border-top: 1px solid #e2e8f0; padding-top: 16px; margin-top: 24px; font-size: 12px; color: #64748b; line-height: 1.5;">
        <strong style="color: #dc2626;">Important Proctoring Policy:</strong>
        <ul style="margin: 6px 0; padding-left: 18px;">
          <li>This code is single-use and bound exclusively to your email (${to}).</li>
          <li>Assessments must be taken in Full-Screen mode on a desktop/laptop.</li>
          <li>Tab switching and window exits are strictly monitored and will result in automatic disqualification after warnings.</li>
        </ul>
      </div>

      <p style="margin-top: 20px; font-size: 11px; color: #94a3b8; text-align: center;">
        Sent via InterviewIQ Recruitment Screening Platform • Automated notification
      </p>
    </div>
  `;

  const transporter = getTransporter();

  const record = {
    to,
    subject,
    companyName,
    assessmentTitle,
    accessCode,
    portalUrl,
    assignedSet,
    dispatchedAt: new Date(),
  };

  if (transporter) {
    try {
      await transporter.sendMail({
        from: `"${companyName} via InterviewIQ" <${process.env.SMTP_FROM || process.env.SMTP_USER}>`,
        to,
        subject,
        text: textBody,
        html: htmlBody,
      });
      record.status = "sent";
    } catch (sendError) {
      console.error(`Failed to send email to ${to}:`, sendError.message);
      record.status = "failed";
      record.error = sendError.message;
    }
  } else {
    // Simulated dispatch (for testing or when SMTP is not configured)
    record.status = "simulated";
  }

  emailDispatchLog.push(record);
  return record;
};
