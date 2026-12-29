import nodemailer from 'nodemailer';

export const services = () => ({
  email: !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS),
  telegram: !!process.env.TELEGRAM_BOT_TOKEN,
  sms: !!(process.env.TWILIO_SID && process.env.TWILIO_TOKEN && process.env.TWILIO_FROM),
  cron: !!process.env.CRON_SECRET,
});
const dev = () => process.env.NODE_ENV !== 'production' || process.env.OTP_DEV === '1';

let tp: nodemailer.Transporter | null = null;
function transport() {
  return (tp ||= nodemailer.createTransport({
    host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT) || 465, secure: (Number(process.env.SMTP_PORT) || 465) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  }));
}
export async function sendEmail(to: string, subject: string, text: string, attachments?: { filename: string; content: Buffer }[]): Promise<boolean> {
  if (!services().email) { if (dev()) console.log(`[dev email → ${to}] ${subject}\n${text}`); return dev(); }
  try {
    await transport().sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, to, subject, text, attachments });
    return true;
  } catch (e: any) { console.error('email', e?.message); return false; }
}
export async function sendTelegram(chat: string, text: string): Promise<boolean> {
  if (!services().telegram) { if (dev()) console.log(`[dev telegram → ${chat}] ${text}`); return dev(); }
  try {
    const r = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text }) });
    return r.ok;
  } catch { return false; }
}
export async function sendSms(phone: string, text: string): Promise<boolean> {
  let to = phone.replace(/[^\d+]/g, '');
  if (to.startsWith('0')) to = '+855' + to.slice(1); else if (!to.startsWith('+')) to = '+' + to;
  if (!services().sms) { if (dev()) console.log(`[dev sms → ${to}] ${text}`); return dev(); }
  try {
    const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${process.env.TWILIO_SID}/Messages.json`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: 'Basic ' + Buffer.from(`${process.env.TWILIO_SID}:${process.env.TWILIO_TOKEN}`).toString('base64') },
      body: new URLSearchParams({ To: to, From: process.env.TWILIO_FROM!, Body: text }),
    });
    return r.ok;
  } catch { return false; }
}
