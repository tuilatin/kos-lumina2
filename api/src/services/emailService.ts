import nodemailer from 'nodemailer';
import ejs from 'ejs';
import path from 'path';
import { config } from '../config';

// Mailpit captures all messages locally, including user-entered recipients.
// There is deliberately no Ethereal or real-SMTP fallback in this repository.
export async function sendEmail({ to, cc, subject, templateName, templateData }: {
  to: string | string[]; cc?: string | string[]; subject: string; templateName: string; templateData: Record<string, any>;
}) {
  if (!['127.0.0.1', 'localhost', 'mailpit'].includes(config.smtp.host) || config.smtp.port !== 1025 || config.smtp.user || config.smtp.pass) {
    throw new Error('Local email requires local Mailpit on port 1025, without credentials.');
  }
  const html = await ejs.renderFile(path.join(__dirname, '..', 'templates', `${templateName}.ejs`), templateData);
  const transporter = nodemailer.createTransport({ host: config.smtp.host, port: 1025, secure: false, ignoreTLS: true, connectionTimeout: 5000, socketTimeout: 5000 });
  return transporter.sendMail({ from: '"Lumina" <local@example.test>', to: Array.isArray(to) ? to.join(', ') : to,
    ...(cc ? { cc: Array.isArray(cc) ? cc.join(', ') : cc } : {}), subject, html });
}
