import { Router } from 'express';
import { Resend } from 'resend';
import { requireAuth } from '../auth/auth-middleware.js';

const router = Router();

let resendClient = null;

// Helper to get or create transporter lazily
function getTransporter() {
  if (transporter) return transporter;

  if (process.env.NODEMAILER_EMAIL && process.env.NODEMAILER_PASS) {
    transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.NODEMAILER_EMAIL,
        pass: process.env.NODEMAILER_PASS,
      },
    });
    return transporter;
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
      console.warn('[feedback] Received feedback, but RESEND_API_KEY is not configured in .env');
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
      console.warn('[feedback] Received feedback, but target email is missing');
      return res.status(503).json({ error: 'Target email is not configured on the server' });
    }

    // Convert comma-separated string into an array of emails
    const targetEmailsArray = targetEmailConfig.split(',').map(e => e.trim());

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

    const info = await transporter.sendMail(mailOptions);
    void info;

    console.log('[feedback] Email sent perfectly via Resend!', data);
    res.status(200).json({ ok: true, message: 'Feedback sent successfully' });
  } catch (error) {
    console.error('[feedback] Unexpected Error sending email:', error);
    res.status(500).json({ error: 'Failed to send feedback', details: error.message });
  }
});

export default router;
