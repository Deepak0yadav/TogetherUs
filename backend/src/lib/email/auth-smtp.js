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
    <div style="background:#9ed3f8;padding:32px 16px;font-family:Arial,sans-serif;color:#14213d;">
      <div style="max-width:560px;margin:0 auto;background:#fffdf4;border:4px solid #14213d;box-shadow:8px 8px 0 #14213d;">
        <div style="padding:28px 24px;border-bottom:4px solid #14213d;background:#ffe082;">
          <div style="font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;">${escapeHtml(eyebrow)}</div>
          <h1 style="margin:12px 0 0;font-size:28px;line-height:1.2;">${escapeHtml(title)}</h1>
        </div>
        <div style="padding:24px;">
          <p style="margin:0 0 18px;font-size:16px;line-height:1.7;">${body}</p>
          <div style="margin:28px 0;">
            <a href="${ctaUrl}" style="display:inline-block;background:#2b7fff;color:#ffffff;text-decoration:none;padding:14px 20px;border:4px solid #14213d;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">
              ${escapeHtml(ctaLabel)}
            </a>
          </div>
          <p style="margin:0 0 12px;font-size:14px;line-height:1.6;word-break:break-all;">If the button does not work, copy and paste this link into your browser:<br /><a href="${ctaUrl}" style="color:#2b7fff;">${ctaUrl}</a></p>
          <p style="margin:20px 0 0;font-size:13px;line-height:1.6;color:#4b5563;">${footer}</p>
        </div>
      </div>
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
