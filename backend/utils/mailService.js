import nodemailer from 'nodemailer';
import User from '../models/User.js';

const createTransport = () => {
  const { SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS } = process.env;

  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASS) {
    throw new Error('Email is not configured: SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS are required');
  }

  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT),
    secure: SMTP_SECURE === 'true',
    auth: {
      user: SMTP_USER,
      pass: SMTP_PASS,
    },
  });
};

export const sendInquiryEmail = async ({ lead, property }) => {
  let recipients = process.env.ADMIN_EMAIL
    ? process.env.ADMIN_EMAIL.split(',').map((email) => email.trim()).filter(Boolean)
    : [];

  if (recipients.length === 0) {
    const admins = await User.find({ role: 'admin' }).select('email');
    recipients = admins.map((admin) => admin.email).filter(Boolean);
  }

  if (recipients.length === 0) {
    throw new Error('Email is not configured: set ADMIN_EMAIL or create an admin user');
  }

  const transport = createTransport();
  const propertyLocation = [
    property.location?.address,
    property.location?.city,
    property.location?.state,
  ].filter(Boolean).join(', ');

  await transport.sendMail({
    from: process.env.EMAIL_FROM || process.env.SMTP_USER,
    to: recipients,
    replyTo: lead.email,
    subject: `New property inquiry: ${property.title}`,
    text: [
      'A new property inquiry was submitted.',
      '',
      `Property: ${property.title}`,
      `Location: ${propertyLocation || 'Not provided'}`,
      `Name: ${lead.name}`,
      `Email: ${lead.email}`,
      `Phone: ${lead.phone}`,
      '',
      'Message:',
      lead.message,
    ].join('\n'),
  });
};

export const sendPasswordResetEmail = async ({ email, resetUrl }) => {
  const transport = createTransport();

  await transport.sendMail({
    from: process.env.EMAIL_FROM || process.env.SMTP_USER,
    to: email,
    subject: 'Reset your Ghar Hub password',
    text: [
      'We received a request to reset the password for your Ghar Hub account.',
      '',
      `Reset your password using this link: ${resetUrl}`,
      '',
      'This link expires in 15 minutes. If you did not request a reset, you can ignore this email.',
    ].join('\n'),
  });
};
