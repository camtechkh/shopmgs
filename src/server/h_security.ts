import zlib from 'zlib';
import { q, q1, tx, cq } from '@/lib/db';
import { BIZ_TYPES, bizOf } from '@/lib/bizTypes';
import { bad, route, str, HttpError, getSettings } from './core';
import { channelsOf, checkOtp, deliver, newOtp } from './security';
import { sendEmail, services } from './notify';
import { buildBackup } from './h_report';
import { checkUsername } from './h_auth';

/* ---------- security: contact verification + 2FA (same handlers for shop users and the Super Admin) ---------- */
for (const [P, MIN] of [['', 'viewer'], ['admin/', 'super']] as ['' | 'admin/', 'viewer' | 'super'][]) {
route('GET', P + 'security', MIN, async (c) => {
  const u = await q1<any>(`select email,email_verified,tg_chat,tg_verified,phone,phone_verified,twofa from users where id=$1`, [c.uid]);
  const devices = await q(`select id,label,ip,created_at,last_used from trusted_devices where user_id=$1 order by last_used desc limit 20`, [c.uid]);
  return { ...u, devices, services: services(), channels: channelsOf(u).map((x) => x.label) };
});
route('POST', P + 'contact/send', MIN, async (c) => {
  const ch = String(c.body.channel);
  let target = str(c.body.target, 120);
  if (ch === 'email') {
    target = target.toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(target)) throw bad('អ៊ីមែលមិនត្រឹមត្រូវ');
    await q(`update users set email=$2, email_verified=false where id=$1 and email<>$2`, [c.uid, target]);
  } else if (ch === 'tg') {
    if (!/^-?\d{5,15}$/.test(target)) throw bad('Telegram Chat ID ត្រូវតែជាលេខ');
    await q(`update users set tg_chat=$2, tg_verified=false where id=$1 and tg_chat<>$2`, [c.uid, target]);
  } else if (ch === 'sms') {
    if (!/^\+?[\d\s-]{8,16}$/.test(target)) throw bad('លេខទូរស័ព្ទមិនត្រឹមត្រូវ');
    await q(`update users set phone=$2, phone_verified=false where id=$1 and phone<>$2`, [c.uid, target]);
  } else throw bad('ប្រភេទមិនត្រឹមត្រូវ');
  const last = await q1<any>(`select created_at from otp where user_id=$1 and purpose=$2 order by id desc limit 1`, [c.uid, 'verify_' + ch]);
  if (last && Date.now() - new Date(last.created_at).getTime() < 30000) throw bad('សូមរង់ចាំ ៣០ វិនាទី មុនស្នើកូដថ្មី');
  const code = await newOtp(c.uid, 'verify_' + ch, target);
  const ok = await deliver(ch as any, target, `កូដផ្ទៀងផ្ទាត់: ${code} (មានសុពលភាព ១០ នាទី)`, 'ផ្ទៀងផ្ទាត់អ៊ីមែល');
  if (!ok) throw new HttpError(503, ch === 'email' ? 'មិនអាចផ្ញើអ៊ីមែលបានទេ — Super Admin មិនទាន់កំណត់ SMTP' : ch === 'tg' ? 'មិនអាចផ្ញើ Telegram បានទេ — សូមចុច Start ជាមួយ Bot ជាមុនសិន ឬ Bot មិនទាន់កំណត់' : 'មិនអាចផ្ញើ SMS បានទេ — មិនទាន់កំណត់សេវា SMS');
  return { ok: true };
});
route('POST', P + 'contact/verify', MIN, async (c) => {
  const ch = String(c.body.channel);
  if (!['email', 'tg', 'sms'].includes(ch)) throw bad('ប្រភេទមិនត្រឹមត្រូវ');
  const r = await checkOtp(c.uid, 'verify_' + ch, String(c.body.code || ''));
  if (!r.ok) throw bad(r.err || 'កូដមិនត្រឹមត្រូវ');
  const col = ch === 'email' ? 'email_verified' : ch === 'tg' ? 'tg_verified' : 'phone_verified';
  await q(`update users set ${col}=true where id=$1`, [c.uid]);
  return { ok: true };
});
route('PUT', P + 'security/twofa', MIN, async (c) => {
  const on = !!c.body.enabled;
  if (on) {
    const u = await q1<any>(`select * from users where id=$1`, [c.uid]);
    if (!channelsOf(u).length) throw bad('សូមផ្ទៀងផ្ទាត់អ៊ីមែល Telegram ឬទូរស័ព្ទ យ៉ាងតិចមួយជាមុនសិន');
  }
  await q(`update users set twofa=$2 where id=$1`, [c.uid, on]);
  return { ok: true };
});
route('DELETE', P + 'security/devices/:id', MIN, async (c) => {
  await q(`delete from trusted_devices where id=$1 and user_id=$2`, [c.params.id, c.uid]);
  return { ok: true };
});
}

route('PUT', 'admin/me', 'super', async (c) => {
  const u = await q1<any>(`select * from users where id=$1`, [c.uid]);
  const bcrypt = (await import('bcryptjs')).default;
  const username = str(c.body.username, 60), name = str(c.body.name, 100) || u.name;
  if (username !== u.username) {
    if (!(await bcrypt.compare(String(c.body.password || ''), u.password_hash))) throw bad('សូមបញ្ចូលពាក្យសម្ងាត់បច្ចុប្បន្នដើម្បីប្តូរឈ្មោះគណនី');
    checkUsername(username);
    if (await q1(`select 1 from users where account_id is null and lower(username)=lower($1) and id<>$2`, [username, c.uid])) throw bad('ឈ្មោះគណនីនេះមានរួចហើយ');
  }
  await q(`update users set username=$2, name=$3 where id=$1`, [c.uid, username, name]);
  return { ok: true };
});
route('PUT', 'admin/users/:id/twofa-off', 'super', async (c) => {
  await q(`update users set twofa=false where id=$1`, [c.params.id]);
  await q(`delete from trusted_devices where user_id=$1`, [c.params.id]);
  return { ok: true };
});

/* ---------- business type ---------- */
route('POST', 'biz/apply', 'owner', async (c) => {
  const biz = BIZ_TYPES.find((b) => b.key === c.body.type);
  if (!biz) throw bad('ប្រភេទអាជីវកម្មមិនត្រឹមត្រូវ');
  await tx(async (cl) => {
    await cq(cl, `delete from lists where account_id=$1 and type=any($2)`, [c.aid, Object.keys(biz.lists)]);
    const v: any[] = [c.aid]; const p: string[] = [];
    for (const [t, vals] of Object.entries(biz.lists)) (vals as string[]).forEach((x, i) => { v.push(t, x, i); p.push(`($1,$${v.length - 2},$${v.length - 1},$${v.length})`); });
    await cq(cl, `insert into lists(account_id,type,value,sort) values ${p.join(',')}`, v);
    for (const [k, val] of [['biz_type', biz.key], ['tpl', c.body.keep_tpl ? null : biz.tpl]] as [string, string | null][])
      if (val) await cq(cl, `insert into settings(account_id,key,value) values($1,$2,$3) on conflict(account_id,key) do update set value=excluded.value`, [c.aid, k, val]);
  });
  return { ok: true, type: biz.key, label: biz.label };
});

/* ---------- owner: who is online + activity of their own staff ---------- */
route('GET', 'team/online', 'owner', async (c) =>
  q(`select u.id,u.name,u.username,u.role,u.status,u.last_seen,u.last_login,u.login_count,u.last_ip,u.last_geo,u.last_browser,u.last_os,u.last_device,
       (u.last_seen > now() - interval '5 minutes') as online
     from users u where u.account_id=$1 order by u.last_seen desc nulls last`, [c.aid]));
route('GET', 'team/activity', 'owner', async (c) => {
  const days = Math.min(90, Math.max(1, Number(c.qs('days')) || 7));
  const p: any[] = [c.aid, String(days)]; const w = [`account_id=$1`, `created_at > now() - ($2 || ' days')::interval`];
  if (c.qs('user')) { p.push(c.qs('user')); w.push(`user_id=$${p.length}`); }
  const [acts, logins] = await Promise.all([
    q(`select id,created_at,user_id,username,user_name,role,label,detail,ip,geo,browser,os,device from activity_log where ${w.join(' and ')} order by id desc limit 500`, p),
    q(`select id,created_at,user_id,username,event,reason,ip,geo,browser,os,device from login_log where ${w.join(' and ')} order by id desc limit 300`, p),
  ]);
  return { acts, logins };
});

/* ---------- backup by email (manual + cron) ---------- */
async function emailBackup(aid: number, to: string, shop: string) {
  const data = await buildBackup(aid);
  const gz = zlib.gzipSync(Buffer.from(JSON.stringify(data)));
  if (gz.length > 20 * 1024 * 1024) throw new HttpError(413, 'ទិន្នន័យធំពេកសម្រាប់ផ្ញើតាម Email (>20MB) សូមទាញយកដោយដៃ');
  const day = new Date().toISOString().slice(0, 10);
  const ok = await sendEmail(to, `Backup ${shop} ${day}`,
    `បម្រុងទុកទិន្នន័យហាង "${shop}" ថ្ងៃ ${day}\nឯកសារ .json.gz — ពន្លាជាមួយ 7-Zip / WinRAR ឬ gunzip។\nវិក្កយបត្រ: ${data.invoices.length} · ទំនិញ: ${data.products.length}`,
    [{ filename: `backup_${day}.json.gz`, content: gz }]);
  if (!ok) throw new HttpError(503, 'មិនអាចផ្ញើអ៊ីមែលបានទេ — Super Admin មិនទាន់កំណត់ SMTP');
  await q(`insert into settings(account_id,key,value) values($1,'backup_last',$2) on conflict(account_id,key) do update set value=excluded.value`, [aid, new Date().toISOString()]);
  return { bytes: gz.length };
}
route('POST', 'backup/email', 'owner', async (c) => {
  const u = await q1<any>(`select email,email_verified from users where id=$1`, [c.uid]);
  const s = await getSettings(c.aid);
  const to = str(c.body.to, 120) || s.backup_email || (u.email_verified ? u.email : '');
  if (!to) throw bad('សូមបញ្ចូលអ៊ីមែលទទួល Backup (ឬផ្ទៀងផ្ទាត់អ៊ីមែលរបស់អ្នកជាមុន)');
  const r = await emailBackup(c.aid, to, s.shop_name || c.shop);
  return { ok: true, to, kb: Math.round(r.bytes / 1024) };
});
route('GET', 'cron/backup', 'public', async (c) => {
  const auth = c.req.headers.get('authorization') || '';
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) throw new HttpError(401, 'unauthorized');
  const rows = await q<any>(
    `select a.id, a.name, f.value as freq, coalesce(e.value,(select email from users where account_id=a.id and role='owner' and email_verified order by id limit 1),'') as email, l.value as last
     from accounts a join settings f on f.account_id=a.id and f.key='backup_freq' and f.value in ('daily','weekly')
     left join settings e on e.account_id=a.id and e.key='backup_email' and e.value<>''
     left join settings l on l.account_id=a.id and l.key='backup_last'
     where a.status='active' and not a.is_demo order by l.value nulls first limit 40`);
  let sent = 0, failed = 0; const t0 = Date.now();
  for (const r of rows) {
    if (Date.now() - t0 > 45000) break;
    const gap = r.freq === 'weekly' ? 6.5 : 0.9;
    if (r.last && (Date.now() - new Date(r.last).getTime()) / 86400000 < gap) continue;
    if (!r.email) continue;
    try { await emailBackup(r.id, r.email, r.name); sent++; } catch (e: any) { failed++; console.error('backup', r.id, e?.message); }
  }
  return { ok: true, sent, failed };
});
