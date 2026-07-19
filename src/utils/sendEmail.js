const nodemailer = require("nodemailer");

let transporter;

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }
  return transporter;
}

async function sendEmail({ to, subject, html, text }) {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
    console.warn(`[email] SMTP not configured — skipping email to ${to}: "${subject}"`);
    return;
  }

  await getTransporter().sendMail({
    from: process.env.EMAIL_FROM || "Bright Future Academy <no-reply@brightfutureacademy.edu>",
    to,
    subject,
    text,
    html,
  });
}

module.exports = sendEmail;
