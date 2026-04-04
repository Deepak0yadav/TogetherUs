import { Router } from 'express';
import { Resend } from 'resend';
import { requireAuth } from '../auth/auth-middleware.js';

const router = Router();

let resendClient = null;

function getResend() {
  if (resendClient) return resendClient;
  if (process.env.RESEND_API_KEY) {
    resendClient = new Resend(process.env.RESEND_API_KEY);
    return resendClient;
  }
  return null;
}

router.post('/', requireAuth, async (req, res) => {
  try {
    const { text } = req.body;

    if (!text || text.trim().length === 0) {
      return res.status(400).json({ error: 'Feedback text is required' });
    }

    const resend = getResend();

    if (!resend) {
      return res.status(503).json({ error: 'Email service is not configured on the server yet' });
    }

    // The user's details are automatically fetched from their secure session token
    const userName = req.user.name || 'Unknown User';
    const userEmail = req.user.email || 'No Email Provided';

    // The receiver(s).
    // IMPORTANT: On Resend's Free Tier, this MUST be the email address you signed up for Resend with!
    // Unless you verify your own domain (e.g., togetherus.in) on their dashboard.
    const targetEmailConfig = process.env.RESEND_TO_EMAILS || process.env.NODEMAILER_TO_EMAILS || process.env.NODEMAILER_EMAIL;

    if (!targetEmailConfig) {
      return res.status(503).json({ error: 'Target email is not configured on the server' });
    }

    // Convert comma-separated string into an array of emails
    const targetEmailsArray = targetEmailConfig.split(',').map(e => e.trim());

    console.info('[feedback] sending email', {
      userId: req.user?.id,
      userEmail,
      targetEmails: targetEmailsArray,
      resendFrom: process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev',
    });

    const { data, error } = await resend.emails.send({
      // IMPORTANT: On Resend's Free Tier, the 'from' address MUST be exactly onboarding@resend.dev
      from: 'TogetherUs Feedback <onboarding@resend.dev>',
      to: targetEmailsArray,
      subject: `New Feedback from ${userName}`,
      text: `You have received new feedback from TogetherUs.\n\nUser: ${userName}\nEmail: ${userEmail}\n\nFeedback:\n${text}`,
      html: `
        <h3>New Feedback Received</h3>
        <p><strong>User:</strong> ${userName}</p>
        <p><strong>Email:</strong> ${userEmail}</p>
        <hr />
        <p style="white-space: pre-wrap;">${text}</p>
      `,
    });

    if (error) {
      console.error('[feedback] resend send failed', {
        userId: req.user?.id,
        userEmail,
        targetEmails: targetEmailsArray,
        resendError: {
          name: error?.name,
          statusCode: error?.statusCode,
          message: error?.message,
          code: error?.code,
        },
      });
      return res.status(500).json({ error: 'Failed to send feedback', details: error.message });
    }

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
    res.status(500).json({ error: 'Failed to send feedback', details: error.message });
  }
});

export default router;
