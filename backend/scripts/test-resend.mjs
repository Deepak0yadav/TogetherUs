import 'dotenv/config';
import { Resend } from 'resend';

const key = process.env.RESEND_API_KEY;
const toRaw = process.env.RESEND_TO_EMAILS || process.env.NODEMAILER_TO_EMAILS || process.env.NODEMAILER_EMAIL;
const to = (toRaw || '').split(',').map((v) => v.trim()).filter(Boolean);

if (!key) {
  console.error('Missing RESEND_API_KEY');
  process.exit(1);
}
if (!to.length) {
  console.error('Missing target email config (RESEND_TO_EMAILS or NODEMAILER_TO_EMAILS/NODEMAILER_EMAIL)');
  process.exit(1);
}

const resend = new Resend(key);

try {
  const result = await resend.emails.send({
    from: 'TogetherUs Feedback <onboarding@resend.dev>',
    to,
    subject: 'TogetherUs Resend Connectivity Test',
    text: 'This is a test email from local backend script.',
  });

  console.log('Resend result:', JSON.stringify(result, null, 2));
} catch (error) {
  console.error('Resend send failed:', error?.message || error);
  if (error?.name) console.error('Error name:', error.name);
  if (error?.statusCode) console.error('Status code:', error.statusCode);
  if (error?.response?.data) {
    console.error('Response data:', JSON.stringify(error.response.data, null, 2));
  }
  process.exitCode = 1;
}
