import nodemailer from 'nodemailer';
import { buildPasswordResetUrl, buildVerificationUrl } from '../../modules/auth/email.js';

const EMAIL_VERIFICATION_TTL_MINUTES = 15;
const PASSWORD_RESET_TTL_MINUTES = 15;

let transporter = null;

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function getEmailUser() {
  return String(process.env.EMAIL_USER || '').trim();
}

function getEmailPass() {
  return String(process.env.EMAIL_PASS || '').trim();
}

function getTransporter() {
  if (transporter) return transporter;

  const user = getEmailUser();
  const pass = getEmailPass();
  if (!user || !pass) return null;

  transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user,
      pass,
    },
  });

  return transporter;
}

function getFromAddress() {
  const user = getEmailUser();
  return user ? `TogetherUs <${user}>` : '';
}

function buildAuthEmailShell({ eyebrow, title, body, ctaLabel, ctaUrl, footer }) {
  return `
    <div style="background:#9ed3f8;padding:32px 16px;color:#14213d;">
      <div style="display:none;max-height:0;overflow:hidden;">Retro TogetherUs message</div>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;">
        <tr>
          <td align="center">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:560px;border-collapse:collapse;background:#fffdf4;border:4px solid #14213d;box-shadow:8px 8px 0 #14213d;">
              <tr>
                <td style="padding:28px 24px;border-bottom:4px solid #14213d;background:#ffe082;">
                  <div style="font-family:'Trebuchet MS',Verdana,Arial,sans-serif;font-size:12px;font-weight:700;letter-spacing:2px;line-height:1.4;text-transform:uppercase;color:#14213d;">
                    ${escapeHtml(eyebrow)}
                  </div>
                  <div style="margin-top:18px;font-family:'Arial Black',Arial,'Trebuchet MS',Verdana,sans-serif;font-size:24px;font-weight:900;line-height:1.25;letter-spacing:1px;text-transform:uppercase;color:#14213d;">
                    ${escapeHtml(title)}
                  </div>
                </td>
              </tr>
              <tr>
                <td style="padding:30px 24px 26px;">
                  <div style="margin:0 0 28px;font-family:'Trebuchet MS',Verdana,Arial,sans-serif;font-size:16px;font-weight:600;line-height:1.8;color:#14213d;">
                    ${body}
                  </div>
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;border-spacing:0;margin:0 0 30px;">
                    <tr>
                      <td style="background:#2b7fff;border:4px solid #14213d;box-shadow:6px 6px 0 #14213d;">
                        <a href="${ctaUrl}" style="display:inline-block;padding:18px 24px;font-family:'Arial Black',Arial,'Trebuchet MS',Verdana,sans-serif;font-size:14px;font-weight:900;line-height:1.2;letter-spacing:1px;text-transform:uppercase;text-decoration:none;color:#ffffff;">
                          ${escapeHtml(ctaLabel)}
                        </a>
                      </td>
                    </tr>
                  </table>
                  <div style="margin:0 0 18px;font-family:'Trebuchet MS',Verdana,Arial,sans-serif;font-size:14px;font-weight:700;line-height:1.7;color:#14213d;">
                    If the button does not work, copy and paste this link into your browser:
                  </div>
                  <div style="margin:0 0 22px;word-break:break-all;">
                    <a href="${ctaUrl}" style="font-family:'Trebuchet MS',Verdana,Arial,sans-serif;font-size:14px;line-height:1.7;color:#2b7fff;text-decoration:underline;">
                      ${ctaUrl}
                    </a>
                  </div>
                  <div style="font-family:'Trebuchet MS',Verdana,Arial,sans-serif;font-size:13px;font-weight:600;line-height:1.7;color:#4b5563;">
                    ${footer}
                  </div>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </div>
  `;
}

async function sendAuthEmail({ to, subject, text, html }) {
  const smtpTransporter = getTransporter();
  const from = getFromAddress();

  if (!smtpTransporter || !from) {
    const error = new Error('Auth email service is not configured on the server yet. Missing: EMAIL_USER, EMAIL_PASS');
    error.statusCode = 503;
    throw error;
  }

  await smtpTransporter.sendMail({
    from,
    to,
    subject,
    text,
    html,
  });
}

export async function sendVerificationEmail(email, token, name = 'there') {
  const verificationUrl = buildVerificationUrl(token);
  const firstName = (name || 'there').trim();
  const html = buildAuthEmailShell({
    eyebrow: 'TogetherUs',
    title: 'Verify your email',
    body: `Hi ${escapeHtml(firstName)}, welcome to TogetherUs. Please verify your email address to activate your account and start building your shared space.`,
    ctaLabel: 'Verify Email',
    ctaUrl: verificationUrl,
    footer: `This link expires in ${EMAIL_VERIFICATION_TTL_MINUTES} minutes. If you did not create this account, you can safely ignore this email.`,
  });

  const text = [
    `Hi ${firstName},`,
    '',
    'Welcome to TogetherUs. Verify your email to activate your account:',
    verificationUrl,
    '',
    `This link expires in ${EMAIL_VERIFICATION_TTL_MINUTES} minutes.`,
  ].join('\n');

  return sendAuthEmail({
    to: email,
    subject: 'Verify your email - TogetherUs',
    text,
    html,
  });
}

export async function sendResetPasswordEmail(email, token, name = 'there') {
  const resetUrl = buildPasswordResetUrl(token);
  const firstName = (name || 'there').trim();
  const html = buildAuthEmailShell({
    eyebrow: 'TogetherUs',
    title: 'Reset your password',
    body: `Hi ${escapeHtml(firstName)}, we received a request to reset your TogetherUs password. Use the button below to choose a new one.`,
    ctaLabel: 'Reset Password',
    ctaUrl: resetUrl,
    footer: `This link expires in ${PASSWORD_RESET_TTL_MINUTES} minutes. If you did not request a password reset, you can ignore this email and your password will stay unchanged.`,
  });

  const text = [
    `Hi ${firstName},`,
    '',
    'Reset your TogetherUs password using this secure link:',
    resetUrl,
    '',
    `This link expires in ${PASSWORD_RESET_TTL_MINUTES} minutes.`,
  ].join('\n');

  return sendAuthEmail({
    to: email,
    subject: 'Reset your password - TogetherUs',
    text,
    html,
  });
}
