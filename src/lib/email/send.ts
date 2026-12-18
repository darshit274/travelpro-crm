import nodemailer from "nodemailer";

/**
 * Sends an email through the app's own SMTP transport (Supabase SMTP
 * credentials configured in `.env`), independent of Supabase Auth's
 * built-in emails. The transport is built fresh per call rather than
 * cached, since `process.env.SMTP_*` is cheap to read and this keeps
 * the module trivially testable.
 */
export async function sendEmail({
  to,
  subject,
  html,
}: {
  to: string;
  subject: string;
  html: string;
}): Promise<void> {
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT),
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  await transport.sendMail({
    from: process.env.SMTP_FROM,
    to,
    subject,
    html,
  });
}
