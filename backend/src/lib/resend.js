import { Resend } from 'resend';

let resendClient = null;

export function getResend() {
  if (resendClient) return resendClient;
  if (!process.env.RESEND_API_KEY) return null;

  resendClient = new Resend(process.env.RESEND_API_KEY);
  return resendClient;
}

export function getResendFromEmail(defaultLabel = 'TogetherUs') {
  const configuredFrom = String(
    process.env.RESEND_FROM_EMAIL || process.env.NODEMAILER_EMAIL || 'onboarding@resend.dev'
  ).trim();

  if (!configuredFrom) {
    return 'TogetherUs <onboarding@resend.dev>';
  }

  if (configuredFrom.includes('<')) {
    return configuredFrom;
  }

  return `${defaultLabel} <${configuredFrom}>`;
}

export async function sendResendEmail({
  fromLabel = 'TogetherUs',
  to,
  subject,
  text,
  html,
}) {
  const resend = getResend();
  if (!resend) {
    const missingConfig = ['RESEND_API_KEY'];
    const error = new Error(
      `Email service is not configured on the server yet. Missing: ${missingConfig.join(', ')}`
    );
    error.statusCode = 503;
    throw error;
  }

  const recipients = Array.isArray(to) ? to.filter(Boolean) : [to].filter(Boolean);
  if (!recipients.length) {
    const error = new Error('Recipient email is required');
    error.statusCode = 400;
    throw error;
  }

  const { data, error } = await resend.emails.send({
    from: getResendFromEmail(fromLabel),
    to: recipients,
    subject,
    text,
    html,
  });

  if (error) {
    const isResendTestingRestriction =
      Number(error?.statusCode) === 403 &&
      /only send testing emails to your own email address/i.test(error?.message || '');

    const sendError = new Error(
      isResendTestingRestriction
        ? 'Resend is still in testing mode for this sender. You can only email the Resend account owner until you verify a domain in Resend and use a sender from that domain.'
        : error.message || 'Failed to send email'
    );
    sendError.statusCode = error.statusCode || 500;
    sendError.code = error.code;
    throw sendError;
  }

  return data;
}
