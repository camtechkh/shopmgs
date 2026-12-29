import crypto from 'crypto';
import { cookies } from 'next/headers';
import { q, q1 } from '@/lib/db';
import { sendEmail, sendSms, sendTelegram } from './notify';

export type Channel = 'email' | 'tg' | 'sms';
const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
export const DEVICE_COOKIE = 'did';

export const channelsOf = (u: any): { ch: Channel; target: string; label: string }[] => {
  const a: { ch: Channel; target: string; label: string }[] = [];
  if (u.email && u.email_verified) a.push({ ch: 'email', target: u.email, label: 'អ៊ីមែល ' + mask(u.email) });
  if (u.tg_chat && u.tg_verified) a.push({ ch: 'tg', target: u.tg_chat, label: 'Telegram' });
  if (u.phone && u.phone_verified) a.push({ ch: 'sms', target: u.phone, label: 'SMS ' + mask(u.phone) });
  return a;
};
const mask = (s: string) => (s.includes('@') ? s.replace(/^(.{2}).*(@.*)$/, '$1***$2') : s.slice(0, 3) + '***' + s.slice(-2));

export async function deliver(ch: Channel, target: string, text: string, subject = 'កូដផ្ទៀងផ្ទាត់'): Promise<boolean> {
  if (ch === 'email') return sendEmail(target, subject, text);
  if (ch === 'tg') return sendTelegram(target, text);
  return sendSms(target, text);
}

// create an OTP for (user, purpose); returns the plain code
export async function newOtp(uid: number, purpose: string, target = ''): Promise<string> {
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  await q(`update otp set used=true where user_id=$1 and purpose=$2 and not used`, [uid, purpose]);
  await q(`insert into otp(user_id,purpose,target,code_hash,expires_at) values($1,$2,$3,$4, now() + interval '10 minutes')`, [uid, purpose, target, sha(code + ':' + uid)]);
  return code;
}
export async function checkOtp(uid: number, purpose: string, code: string): Promise<{ ok: boolean; target?: string; err?: string }> {
  const r = await q1<any>(`select * from otp where user_id=$1 and purpose=$2 and not used order by id desc limit 1`, [uid, purpose]);
  if (!r || new Date(r.expires_at) < new Date()) return { ok: false, err: 'កូដផុតកំណត់ សូមស្នើកូដថ្មី' };
  if (r.attempts >= 5) return { ok: false, err: 'ខុសច្រើនដងពេក សូមស្នើកូដថ្មី' };
  if (r.code_hash !== sha(String(code).trim() + ':' + uid)) {
    await q(`update otp set attempts=attempts+1 where id=$1`, [r.id]);
    return { ok: false, err: 'កូដមិនត្រឹមត្រូវ' };
  }
  await q(`update otp set used=true where id=$1`, [r.id]);
  return { ok: true, target: r.target };
}

export async function isTrusted(uid: number): Promise<boolean> {
  const t = (await cookies()).get(DEVICE_COOKIE)?.value;
  if (!t) return false;
  const r = await q1<any>(`select id from trusted_devices where user_id=$1 and token_hash=$2`, [uid, sha(t)]);
  if (r) q(`update trusted_devices set last_used=now() where id=$1`, [r.id]).catch(() => {});
  return !!r;
}
export async function trustDevice(uid: number, label: string, ip: string) {
  const t = crypto.randomBytes(32).toString('hex');
  await q(`insert into trusted_devices(user_id,token_hash,label,ip) values($1,$2,$3,$4)`, [uid, sha(t), label.slice(0, 120), ip]);
  (await cookies()).set(DEVICE_COOKIE, t, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 365 });
}
