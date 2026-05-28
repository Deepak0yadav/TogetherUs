import { Router } from 'express';
import { requireAuth } from '../auth/auth-middleware.js';
import { getResendFromEmail, sendResendEmail } from '../../lib/resend.js';

const router = Router();

function parseEmailList(value) {
  return String(value || '')
    .split(',')
    .map((email) => email.trim())
    .filter(Boolean);
}

function getFeedbackRecipients() {
  return parseEmailList(
    process.env.FEEDBACK_TO_EMAILS ||
      process.env.RESEND_TO_EMAILS ||
      process.env.NODEMAILER_TO_EMAILS ||
      process.env.NODEMAILER_EMAIL ||
      process.env.EMAIL_USER
  );
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

router.post('/', requireAuth, async (req, res) => {
  try {
    const text = String(req.body?.text || '').trim();

    if (!text) {
      return res.status(400).json({ error: 'Feedback text is required' });
    }

    // The user's details are automatically fetched from their secure session token
    const userName = req.user.name || 'Unknown User';
    const userEmail = req.user.email || 'No Email Provided';
    const targetEmailsArray = getFeedbackRecipients();

    if (!targetEmailsArray.length) {
      return res.status(503).json({
        error:
          'Feedback recipient is not configured on the server. Set FEEDBACK_TO_EMAILS or RESEND_TO_EMAILS.',
      });
    }

    console.info('[feedback] sending email', {
      userId: req.user?.id,
      userEmail,
      targetEmails: targetEmailsArray,
      resendFrom: getResendFromEmail('TogetherUs Feedback'),
    });

    const data = await sendResendEmail({
      fromLabel: 'TogetherUs Feedback',
      to: targetEmailsArray,
      subject: `New Feedback from ${userName}`,
      text: `You have received new feedback from TogetherUs.\n\nUser: ${userName}\nEmail: ${userEmail}\n\nFeedback:\n${text}`,
      html: `
        <h3>New Feedback Received</h3>
        <p><strong>User:</strong> ${escapeHtml(userName)}</p>
        <p><strong>Email:</strong> ${escapeHtml(userEmail)}</p>
        <hr />
        <p style="white-space: pre-wrap;">${escapeHtml(text)}</p>
      `,
    });

    console.info('[feedback] email sent successfully', {
      userId: req.user?.id,
      userEmail,
      targetEmails: targetEmailsArray,
      resendId: data?.id,
    });

    res.status(200).json({ ok: true, message: 'Feedback sent successfully' });
  } catch (error) {
    console.error('[feedback] unexpected failure', {
      userId: req.user?.id,
      userEmail: req.user?.email,
      message: error?.message,
      stack: error?.stack,
    });
    res.status(error?.statusCode || 500).json({
      error: error?.message || 'Failed to send feedback',
      details: error?.message,
    });
  }
});

export default router;
