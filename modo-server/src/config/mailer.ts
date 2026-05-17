import nodemailer from "nodemailer";
import { resolveSecret } from "./secrets.js";

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT) || 465,
  secure: process.env.SMTP_SECURE !== "false",
  auth: {
    user: process.env.SMTP_USER,
    pass: resolveSecret(process.env.SMTP_PASS),
  },
});

export async function sendVerificationCode(to: string, code: string): Promise<void> {
  const from = process.env.SMTP_FROM || `"Modo" <${process.env.SMTP_USER}>`;
  await transporter.sendMail({
    from,
    to,
    subject: "Modo 注册验证码",
    text: `你的验证码是: ${code}，15分钟内有效。`,
    html: `<div style="font-family:sans-serif;max-width:400px;margin:0 auto;padding:20px;">
      <h2 style="color:#ea580c;">Modo 注册验证</h2>
      <p>你的验证码是:</p>
      <div style="font-size:32px;font-weight:bold;letter-spacing:8px;color:#ea580c;margin:16px 0;">${code}</div>
      <p style="color:#78716c;font-size:14px;">验证码 15 分钟内有效，请勿泄露。</p>
    </div>`,
  });
}

export function isMailerConfigured(): boolean {
  return !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}
