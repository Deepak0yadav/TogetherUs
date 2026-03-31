import { Router } from 'express';
import nodemailer from 'nodemailer';
import { requireAuth } from '../auth/auth-middleware.js';

const router = Router();

let transporter = null;

// Helper to get or create transporter lazily
function getTransporter() {
  if (transporter) return transporter;

  console.log('[feedback] ENV values received =>', {
    NODEMAILER_EMAIL: process.env.NODEMAILER_EMAIL,
    NODEMAILER_PASS: process.env.NODEMAILER_PASS,
  });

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

    const mailer = getTransporter();

    if (!mailer) {
      console.warn('[feedback] Received feedback, but Nodemailer is not configured in .env');
      return res.status(503).json({ error: 'Email service is not configured on the server yet' });
    }

    // The user's details are automatically fetched from their secure session token
    const userName = req.user.name || 'Unknown User';
    const userEmail = req.user.email || 'No Email Provided';

    // The receiver(s). Can be multiple emails separated by commas in the .env file.
    // E.g., NODEMAILER_TO_EMAILS="admin1@gmail.com,admin2@gmail.com"
    const targetEmails = process.env.NODEMAILER_TO_EMAILS || process.env.NODEMAILER_EMAIL;

    const mailOptions = {
      from: `TogetherUs Feedback <${process.env.NODEMAILER_EMAIL}>`,
      to: targetEmails,
      subject: `New Feedback from ${userName}`,
      text: `You have received new feedback from TogetherUs.\n\nUser: ${userName}\nEmail: ${userEmail}\n\nFeedback:\n${text}`,
      html: `
        <h3>New Feedback Received</h3>
        <p><strong>User:</strong> ${userName}</p>
        <p><strong>Email:</strong> ${userEmail}</p>
        <hr />
        <p style="white-space: pre-wrap;">${text}</p>
      `,
    };

    const info = await transporter.sendMail(mailOptions);
    console.log('[feedback] Email sent perfectly:', info.response);

    res.status(200).json({ ok: true, message: 'Feedback sent successfully' });
  } catch (error) {
    console.error('[feedback] Error sending email:', error);
    res.status(500).json({ error: 'Failed to send feedback', details: error.message });
  }
});

export default router;
