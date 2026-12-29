import { after } from 'next/server';
import { q } from '@/lib/db';
import { parseUA } from '@/lib/ua';

export type Meta = { ip: string; geo: string; ua: string; browser: string; os: string; device: string };

export function clientMeta(req: Request): Meta {
  const h = req.headers;
  const ip = (h.get('x-forwarded-for') || '').split(',')[0].trim() || h.get('x-real-ip') || '';
  let city = h.get('x-vercel-ip-city') || '';
  try { city = decodeURIComponent(city); } catch {}
  const geo = [city, h.get('x-vercel-ip-country') || ''].filter(Boolean).join(', ');
  const ua = (h.get('user-agent') || '').slice(0, 400);
  return { ip: ip.slice(0, 64), geo: geo.slice(0, 80), ua, ...parseUA(ua) };
}

// run after the response is sent (keeps serverless function alive); never throws
export function bg(fn: () => Promise<any>) {
  const run = () => fn().catch((e) => console.error('audit', e?.message || e));
  try { after(run); } catch { run(); }
}

export function logLogin(m: Meta, e: { user_id?: number | null; account_id?: number | null; username?: string; event: 'login' | 'fail' | 'logout' | 'register' | 'twofa'; reason?: string }) {
  bg(async () => {
    await q(
      `insert into login_log(user_id,account_id,username,event,reason,ip,geo,browser,os,device,ua) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [e.user_id ?? null, e.account_id ?? null, (e.username || '').slice(0, 80), e.event, (e.reason || '').slice(0, 120), m.ip, m.geo, m.browser, m.os, m.device, m.ua]
    );
    if (Math.random() < 0.01) { // keep tables small: 120-day retention
      await q(`delete from login_log where created_at < now() - interval '120 days'`);
      await q(`delete from activity_log where created_at < now() - interval '120 days'`);
    }
  });
}

export function logActivity(m: Meta, e: { user_id?: number | null; account_id?: number | null; username?: string; user_name?: string; role?: string; shop?: string; action: string; label: string; detail?: string }) {
  bg(() =>
    q(
      `insert into activity_log(user_id,account_id,username,user_name,role,shop,action,label,detail,ip,geo,browser,os,device) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
      [e.user_id ?? null, e.account_id ?? null, e.username || '', e.user_name || '', e.role || '', e.shop || '', e.action, e.label, (e.detail || '').slice(0, 300), m.ip, m.geo, m.browser, m.os, m.device]
    )
  );
}

export const LABELS: Record<string, string> = {
  'PUT settings': 'កែការកំណត់ហាង', 'PUT lists/:type': 'កែបញ្ជីជម្រើស',
  'POST branches': 'បង្កើតសាខា', 'PUT branches/:id': 'កែសាខា', 'DELETE branches/:id': 'លុបសាខា',
  'POST users': 'បង្កើតអ្នកប្រើ', 'PUT users/:id': 'កែអ្នកប្រើ', 'DELETE users/:id': 'លុបអ្នកប្រើ',
  'PUT account/slug': 'ប្តូរតំណហាង', 'POST auth/password': 'ប្តូរពាក្យសម្ងាត់',
  'POST products': 'បន្ថែមទំនិញ', 'PUT products/:id': 'កែទំនិញ', 'DELETE products/:id': 'លុបទំនិញ', 'POST products/import': 'នាំចូលទំនិញ',
  'POST parties': 'បន្ថែមអតិថិជន/អ្នកផ្គត់ផ្គង់', 'PUT parties/:id': 'កែអតិថិជន/អ្នកផ្គត់ផ្គង់', 'DELETE parties/:id': 'លុបអតិថិជន/អ្នកផ្គត់ផ្គង់',
  'POST stock/adjust': 'កែតម្រូវស្តុក', 'POST stock/transfer': 'ផ្ទេរស្តុករវាងសាខា',
  'POST closing/close': 'បិទបញ្ជី', 'POST closing/reopen': 'បើកបញ្ជីឡើងវិញ', 'POST danger/reset': 'លុបទិន្នន័យទាំងអស់ (Reset)',
  'POST invoices': 'បង្កើតវិក្កយបត្រ (លក់/ទិញ)', 'POST invoices/:id/approve': 'អនុម័តវិក្កយបត្រ', 'POST invoices/:id/reject': 'បដិសេធវិក្កយបត្រ', 'DELETE invoices/:id': 'លុបវិក្កយបត្រ',
  'POST payments': 'កត់ត្រាការបង់ប្រាក់', 'POST payments/:id/approve': 'អនុម័តការបង់ប្រាក់', 'POST payments/:id/reject': 'បដិសេធការបង់ប្រាក់', 'DELETE payments/:id': 'លុបការបង់ប្រាក់',
  'POST cash': 'កត់ចំណូល/ចំណាយ', 'POST cash/:id/approve': 'អនុម័តចំណូល/ចំណាយ', 'POST cash/:id/reject': 'បដិសេធចំណូល/ចំណាយ', 'DELETE cash/:id': 'លុបចំណូល/ចំណាយ',
  'POST admin/demo/create': 'បង្កើតហាងគម្រូ', 'POST admin/demo/delete': 'លុបហាងគម្រូទាំងអស់',
  'PUT admin/accounts/:id': 'កែ/ផ្អាកហាង', 'DELETE admin/accounts/:id': 'លុបហាង', 'PUT admin/users/:id/password': 'កំណត់ពាក្យសម្ងាត់អ្នកប្រើ', 'PUT admin/users/:id/status': 'ប្តូរស្ថានភាពអ្នកប្រើ',
  'POST auth/password-super': 'ប្តូរពាក្យសម្ងាត់ Super Admin',
};
const DETAIL_KEYS = ['name', 'shop_name', 'username', 'code', 'role', 'status', 'slug', 'type', 'kind', 'qty', 'amount', 'total', 'note'];
export function detailOf(body: any, params: Record<string, string>, result: any): string {
  const out: string[] = [];
  if (params?.id) out.push('#' + params.id);
  if (body && typeof body === 'object') for (const k of DETAIL_KEYS) {
    const v = body[k];
    if (v !== undefined && v !== null && v !== '' && typeof v !== 'object') out.push(`${k}=${String(v).slice(0, 60)}`);
  }
  const rid = result && typeof result === 'object' ? result.no || result.number || result.id : '';
  if (rid && !params?.id) out.push('#' + rid);
  return out.join(' · ');
}
