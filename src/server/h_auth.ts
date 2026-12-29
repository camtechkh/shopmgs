import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { COOKIE, signSession, signTicket, readTicket } from '@/lib/auth';
import { BIZ_TYPES, bizOf } from '@/lib/bizTypes';
import { channelsOf, checkOtp, deliver, isTrusted, newOtp, trustDevice } from './security';
import { services } from './notify';
import { q, q1, tx, cq } from '@/lib/db';
import { logActivity, logLogin } from './audit';
import { readSession } from '@/lib/auth';
import { bad, cleanSlug, route, str, getSettings, HttpError, RANK, Role } from './core';

export const DEFAULT_LISTS: Record<string, string[]> = {
  cat: ['ទំនិញទូទៅ', 'សេវាកម្ម', 'ភេសជ្ជៈ', 'អាហារ', 'គ្រឿងសំអាង', 'ឧបករណ៍'],
  unit: ['ដុំ', 'កញ្ចប់', 'ដប', 'កំប៉ុង', 'គីឡូក្រាម', 'ម៉ែត្រ', 'ដង', 'ម៉ោង'],
  pack: ['ឡូ', 'កេស', 'កេសធំ', 'ប្រអប់', 'បាវ'],
  expense_type: ['ទិញទំនិញ', 'ប្រាក់ខែ', 'ជួលទីតាំង', 'ទឹកភ្លើង', 'ដឹកជញ្ជូន', 'ផ្សព្វផ្សាយ', 'ជួសជុល', 'ផ្សេងៗ'],
  income_type: ['ចំណូលផ្សេងៗ', 'សេវាកម្ម', 'ការប្រាក់', 'ជួលទីតាំង'],
  pay_method: ['សាច់ប្រាក់', 'ABA', 'Wing', 'ធនាគារផ្សេង'],
};
export const DEFAULT_SETTINGS: Record<string, string> = {
  rate: '4100', tpl: 'a4', approve_seller: '1', allow_negative: '0',
  theme_color: '#7c3aed', font_body: 'Battambang', font_head: 'Moul', font_size: '14',
  inv_footer: 'សូមអរគុណ! សូមអញ្ជើញមកម្តងទៀត', default_due_days: '7',
};

export async function seedAccount(c: any, aid: number, shopName: string, bizKey = 'general') {
  const biz = bizOf(bizKey);
  await cq(c, `insert into branches(account_id,code,name,is_main) values($1,'B01','សាខាកណ្ដាល',true)`, [aid]);
  const sv: any[] = [aid]; const sp: string[] = [];
  for (const [k, v] of Object.entries({ ...DEFAULT_SETTINGS, tpl: biz.tpl, biz_type: biz.key, shop_name: shopName })) { sv.push(k, v); sp.push(`($1,$${sv.length - 1},$${sv.length})`); }
  await cq(c, `insert into settings(account_id,key,value) values ${sp.join(',')}`, sv);
  const lv: any[] = [aid]; const lp: string[] = [];
  for (const [t, vals] of Object.entries(biz.lists as Record<string, string[]>)) vals.forEach((v, i) => { lv.push(t, v, i); lp.push(`($1,$${lv.length - 2},$${lv.length - 1},$${lv.length})`); });
  await cq(c, `insert into lists(account_id,type,value,sort) values ${lp.join(',')}`, lv);
}

async function setCookie(uid: number) {
  (await cookies()).set(COOKIE, await signSession(uid), {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 30,
  });
}
const checkUsername = (u: string) => {
  if (!/^[A-Za-z0-9._@-]{3,40}$/.test(u)) throw bad('ឈ្មោះគណនីត្រូវមាន ៣-៤០ តួ (អក្សរឡាតាំង លេខ . _ - @)');
};
const checkPass = (p: string) => {
  if (p.length < 6) throw bad('ពាក្យសម្ងាត់យ៉ាងតិច ៦ តួ');
};

route('GET', 'shop/:slug', 'public', async (c) => {
  const r = await q1<any>(`select a.name, a.slug, a.status, (select value from settings where account_id=a.id and key='shop_logo') as logo from accounts a where lower(a.slug)=lower($1)`, [c.params.slug]);
  if (!r) throw new HttpError(404, 'រកមិនឃើញហាងនេះទេ');
  return { name: r.name, slug: r.slug, logo: r.logo || '', suspended: r.status !== 'active' };
});

route('POST', 'auth/login', 'public', async (c) => {
  const slug = str(c.body.slug, 40).toLowerCase();
  const uname = str(c.body.username, 60);
  let u: any = null;
  if (slug) {
    u = await q1<any>(`select u.* from users u join accounts a on a.id=u.account_id where lower(a.slug)=$1 and lower(u.username)=lower($2)`, [slug, uname]);
  } else {
    const rows = await q<any>(`select * from users where lower(username)=lower($1) order by (role='super') desc limit 2`, [uname]);
    if (rows.length > 1 && rows[0].role !== 'super') throw bad('មានគណនីឈ្មោះនេះច្រើនហាង សូមចូលតាមតំណរបស់ហាងអ្នក');
    u = rows[0] || null;
  }
  const fail = (reason: string, e: HttpError) => { logLogin(c.meta, { user_id: u?.id, account_id: u?.account_id, username: uname, event: 'fail', reason }); return e; };
  if (!u || !(await bcrypt.compare(String(c.body.password || ''), u.password_hash))) throw fail(u ? 'ពាក្យសម្ងាត់ខុស' : 'មិនមានគណនី', new HttpError(401, 'ឈ្មោះគណនី ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវ'));
  if (u.status !== 'active') throw fail('គណនីត្រូវបានផ្អាក', new HttpError(403, 'គណនីត្រូវបានផ្អាក'));
  if (u.account_id) {
    const a = await q1<any>(`select status from accounts where id=$1`, [u.account_id]);
    if (a?.status !== 'active') throw fail('ហាងត្រូវបានផ្អាក', new HttpError(403, 'ហាងនេះត្រូវបានផ្អាក សូមទាក់ទងអ្នកគ្រប់គ្រងប្រព័ន្ធ'));
  }
  const chs = channelsOf(u);
  if (u.twofa && u.role !== 'super' && chs.length && !(await isTrusted(u.id))) {
    const code = await newOtp(u.id, 'login');
    const sent = await Promise.all(chs.map((x) => deliver(x.ch, x.target, `កូដចូលប្រើ ${u.name}: ${code} (មានសុពលភាព ១០ នាទី)។ កុំចែករំលែកកូដនេះ។`, 'កូដចូលប្រើប្រព័ន្ធ')));
    if (!sent.some(Boolean)) throw new HttpError(503, 'មិនអាចផ្ញើកូដផ្ទៀងផ្ទាត់បានទេ សូមទាក់ទងអ្នកគ្រប់គ្រង');
    logLogin(c.meta, { user_id: u.id, account_id: u.account_id, username: u.username, event: 'twofa', reason: 'device ថ្មី — ស្នើកូដ 2FA' });
    return { need2fa: true, ticket: await signTicket(u.id), channels: chs.filter((_, i) => sent[i]).map((x) => x.label) };
  }
  return finishLogin(c, u);
});

async function finishLogin(c: any, u: any) {
  const m = c.meta;
  await q(`update users set last_login=now(), login_count=login_count+1, last_seen=now(), last_ip=$2, last_geo=$3, last_browser=$4, last_os=$5, last_device=$6 where id=$1`, [u.id, m.ip, m.geo, m.browser, m.os, m.device]);
  logLogin(m, { user_id: u.id, account_id: u.account_id, username: u.username, event: 'login' });
  await setCookie(u.id);
  return { ok: true, role: u.role };
}

route('POST', 'auth/verify-2fa', 'public', async (c) => {
  const uid = await readTicket(String(c.body.ticket || ''));
  if (!uid) throw new HttpError(401, 'សម័យផ្ទៀងផ្ទាត់ផុតកំណត់ សូមចូលម្តងទៀត');
  const u = await q1<any>(`select * from users where id=$1 and status='active'`, [uid]);
  if (!u) throw new HttpError(401, 'រកមិនឃើញគណនី');
  const r = await checkOtp(uid, 'login', String(c.body.code || ''));
  if (!r.ok) { logLogin(c.meta, { user_id: uid, account_id: u.account_id, username: u.username, event: 'fail', reason: '2FA: ' + r.err }); throw bad(r.err || 'កូដមិនត្រឹមត្រូវ'); }
  if (c.body.trust) await trustDevice(uid, `${c.meta.browser} · ${c.meta.os} · ${c.meta.device}`, c.meta.ip);
  return finishLogin(c, u);
});
route('POST', 'auth/resend-2fa', 'public', async (c) => {
  const uid = await readTicket(String(c.body.ticket || ''));
  if (!uid) throw new HttpError(401, 'សម័យផ្ទៀងផ្ទាត់ផុតកំណត់ សូមចូលម្តងទៀត');
  const u = await q1<any>(`select * from users where id=$1 and status='active'`, [uid]);
  const last = await q1<any>(`select created_at from otp where user_id=$1 and purpose='login' order by id desc limit 1`, [uid]);
  if (last && Date.now() - new Date(last.created_at).getTime() < 30000) throw bad('សូមរង់ចាំ ៣០ វិនាទី មុនស្នើកូដថ្មី');
  const code = await newOtp(uid, 'login');
  const sent = await Promise.all(channelsOf(u).map((x) => deliver(x.ch, x.target, `កូដចូលប្រើ: ${code} (មានសុពលភាព ១០ នាទី)`, 'កូដចូលប្រើប្រព័ន្ធ')));
  if (!sent.some(Boolean)) throw new HttpError(503, 'មិនអាចផ្ញើកូដបានទេ');
  return { ok: true };
});

route('POST', 'auth/logout', 'public', async (c) => {
  const ck = await cookies();
  const uid = await readSession(ck.get(COOKIE)?.value);
  if (uid && c.body?.silent !== true) {
    const lu = await q1<any>(`select username, account_id from users where id=$1`, [uid]);
    if (lu) logLogin(c.meta, { user_id: uid, account_id: lu.account_id, username: lu.username, event: 'logout' });
  }
  ck.delete(COOKIE);
  return { ok: true };
});

route('POST', 'auth/register', 'public', async (c) => {
  if (process.env.ALLOW_REGISTER === '0') throw new HttpError(403, 'ការចុះឈ្មោះបានបិទ');
  const shop = str(c.body.shop_name, 100), name = str(c.body.name, 100), username = str(c.body.username, 60);
  const password = String(c.body.password || '');
  if (!shop || !name) throw bad('សូមបញ្ចូលឈ្មោះហាង និងឈ្មោះរបស់អ្នក');
  checkUsername(username); checkPass(password);
  const slug = cleanSlug(c.body.slug);
  if (await q1(`select 1 from accounts where lower(slug)=$1`, [slug])) throw bad('តំណនេះមានអ្នកប្រើរួចហើយ សូមជ្រើសឈ្មោះផ្សេង');
  const hash = await bcrypt.hash(password, 10);
  const uid = await tx(async (cl) => {
    const [a] = await cq(cl, `insert into accounts(name,slug) values($1,$2) returning id`, [shop, slug]);
    const [u] = await cq(cl, `insert into users(account_id,name,username,phone,password_hash,role) values($1,$2,$3,$4,$5,'owner') returning id`,
      [a.id, name, username, str(c.body.phone, 30), hash]);
    await seedAccount(cl, a.id, shop, BIZ_TYPES.some((b) => b.key === c.body.biz) ? c.body.biz : 'general');
    return u.id as number;
  });
  const email = str(c.body.email, 120).toLowerCase();
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw bad('អ៊ីមែលមិនត្រឹមត្រូវ');
  const m = c.meta;
  await q(`update users set last_login=now(), login_count=1, last_seen=now(), last_ip=$2, last_geo=$3, last_browser=$4, last_os=$5, last_device=$6 where id=$1`, [uid, m.ip, m.geo, m.browser, m.os, m.device]);
  const acc = await q1<any>(`select account_id from users where id=$1`, [uid]);
  logActivity(m, { user_id: uid, account_id: acc?.account_id, username, user_name: name, role: 'owner', shop, action: 'POST auth/register', label: 'ចុះឈ្មោះបង្កើតហាងថ្មី', detail: `slug=${slug}` });
  logLogin(m, { user_id: uid, account_id: acc?.account_id, username, event: 'register' });
  let email_sent = false;
  if (email) {
    await q(`update users set email=$2 where id=$1`, [uid, email]);
    const code = await newOtp(uid, 'verify_email', email);
    email_sent = await deliver('email', email, `កូដផ្ទៀងផ្ទាត់អ៊ីមែលរបស់អ្នក: ${code} (មានសុពលភាព ១០ នាទី)`, 'ផ្ទៀងផ្ទាត់អ៊ីមែល');
  }
  await setCookie(uid);
  return { ok: true, slug, email_sent };
});

route('POST', 'auth/password', 'viewer', async (c) => {
  const u = await q1<any>(`select * from users where id=$1`, [c.uid]);
  if (!(await bcrypt.compare(String(c.body.old || ''), u.password_hash))) throw bad('ពាក្យសម្ងាត់ចាស់មិនត្រឹមត្រូវ');
  checkPass(String(c.body.next || ''));
  await q(`update users set password_hash=$1 where id=$2`, [await bcrypt.hash(String(c.body.next), 10), c.uid]);
  return { ok: true };
});
// super admin can also use this one
route('POST', 'auth/password-super', 'super', async (c) => {
  const u = await q1<any>(`select * from users where id=$1`, [c.uid]);
  if (!(await bcrypt.compare(String(c.body.old || ''), u.password_hash))) throw bad('ពាក្យសម្ងាត់ចាស់មិនត្រឹមត្រូវ');
  checkPass(String(c.body.next || ''));
  await q(`update users set password_hash=$1 where id=$2`, [await bcrypt.hash(String(c.body.next), 10), c.uid]);
  return { ok: true };
});

route('GET', 'me', 'public', async (c) => {
  // lightweight: used by login-state checks (does not throw)
  const { cookies: ck } = await import('next/headers');
  const { readSession } = await import('@/lib/auth');
  const uid = await readSession((await ck()).get(COOKIE)?.value);
  if (!uid) return { user: null };
  const u = await q1<any>(`select id,name,username,role,account_id from users where id=$1 and status='active'`, [uid]);
  return { user: u };
});

route('GET', 'bootstrap', 'viewer', async (c) => {
  const [account, branches, settings, lists] = await Promise.all([
    q1<any>(`select id,name,status,slug from accounts where id=$1`, [c.aid]),
    q<any>(`select id,code,name,address,phone,is_main,status from branches where account_id=$1 and status='active' order by is_main desc,id`, [c.aid]),
    getSettings(c.aid),
    q<any>(`select type,value from lists where account_id=$1 order by type,sort,id`, [c.aid]),
  ]);
  const L: Record<string, string[]> = {};
  lists.forEach((r) => (L[r.type] ||= []).push(r.value));
  const mine = branches.filter((b) => c.branchIds.includes(b.id));
  let pending = 0;
  if (RANK[c.role] >= RANK.manager && c.branchIds.length) {
    const r = await q1<any>(
      `select (select count(*) from invoices where account_id=$1 and status='pending' and branch_id=any($2))
            + (select count(*) from payments where account_id=$1 and status='pending' and branch_id=any($2))
            + (select count(*) from cash_entries where account_id=$1 and status='pending' and branch_id=any($2)) as n`,
      [c.aid, c.branchIds]
    );
    pending = r?.n || 0;
  }
  delete (settings as any).shop_logo_big;
  return { user: { ...c.user, role: c.role }, account, branches: mine, settings, lists: L, pending };
});

/* settings & lists */
const SETTING_KEYS = ['shop_name','shop_addr','shop_phone','shop_logo','rate','tpl','inv_footer','theme_color','font_body','font_head','font_size','approve_seller','allow_negative','default_due_days','inv_note','auto_print','copies','backup_freq','backup_email','show_recv'];
route('PUT', 'settings', 'owner', async (c) => {
  for (const k of Object.keys(c.body || {})) {
    if (!SETTING_KEYS.includes(k)) continue;
    const v = String(c.body[k] ?? '').slice(0, k === 'shop_logo' ? 400000 : 500);
    if (k === 'rate' && !(parseFloat(v) > 0)) throw bad('អត្រាប្តូរប្រាក់មិនត្រឹមត្រូវ');
    await q(`insert into settings(account_id,key,value) values($1,$2,$3) on conflict(account_id,key) do update set value=excluded.value`, [c.aid, k, v]);
  }
  return { ok: true };
});
route('PUT', 'lists/:type', 'owner', async (c) => {
  const type = c.params.type;
  if (!(type in DEFAULT_LISTS)) throw bad('ប្រភេទបញ្ជីមិនត្រឹមត្រូវ');
  const vals = Array.from(new Set((c.body.values || []).map((v: any) => str(v, 60)).filter(Boolean))) as string[];
  await tx(async (cl) => {
    await cq(cl, `delete from lists where account_id=$1 and type=$2`, [c.aid, type]);
    for (let i = 0; i < vals.length; i++) await cq(cl, `insert into lists(account_id,type,value,sort) values($1,$2,$3,$4)`, [c.aid, type, vals[i], i]);
  });
  return { ok: true };
});

/* branches */
route('GET', 'branches', 'viewer', async (c) => {
  if (c.role === 'owner') return q(`select * from branches where account_id=$1 order by is_main desc,id`, [c.aid]);
  return q(`select * from branches where account_id=$1 and id=any($2) order by is_main desc,id`, [c.aid, c.branchIds]);
});
route('POST', 'branches', 'owner', async (c) => {
  const name = str(c.body.name, 100);
  if (!name) throw bad('សូមបញ្ចូលឈ្មោះសាខា');
  const r = await q1<any>(`insert into branches(account_id,code,name,address,phone) values($1,$2,$3,$4,$5) returning *`,
    [c.aid, str(c.body.code, 20), name, str(c.body.address, 200), str(c.body.phone, 30)]);
  return r;
});
route('PUT', 'branches/:id', 'owner', async (c) => {
  const r = await q1<any>(`update branches set code=$3,name=$4,address=$5,phone=$6,status=$7 where id=$1 and account_id=$2 returning *`,
    [c.params.id, c.aid, str(c.body.code, 20), str(c.body.name, 100), str(c.body.address, 200), str(c.body.phone, 30), c.body.status === 'inactive' ? 'inactive' : 'active']);
  if (!r) throw new HttpError(404, 'រកមិនឃើញសាខា');
  return r;
});
route('DELETE', 'branches/:id', 'owner', async (c) => {
  const b = await q1<any>(`select * from branches where id=$1 and account_id=$2`, [c.params.id, c.aid]);
  if (!b) throw new HttpError(404, 'រកមិនឃើញសាខា');
  if (b.is_main) throw bad('មិនអាចលុបសាខាមេបានទេ');
  const used = await q1<any>(`select (select count(*) from invoices where branch_id=$1)+(select count(*) from stock_moves where branch_id=$1)+(select count(*) from cash_entries where branch_id=$1) as n`, [b.id]);
  if (used.n > 0) throw bad('សាខានេះមានប្រតិបត្តិការរួចហើយ មិនអាចលុបបានទេ សូមប្តូរស្ថានភាពជា "ផ្អាក" ជំនួស');
  await q(`delete from branches where id=$1`, [b.id]);
  return { ok: true };
});

/* users (team) */
route('GET', 'users', 'manager', async (c) => {
  const rows = await q<any>(
    `select u.id,u.name,u.username,u.phone,u.role,u.status,u.last_login,u.login_count,u.created_at,
       coalesce((select array_agg(branch_id order by branch_id) from user_branches where user_id=u.id),'{}') as branch_ids
     from users u where u.account_id=$1 order by u.id`, [c.aid]);
  if (c.role === 'owner') return rows;
  // manager sees only users sharing one of their branches
  return rows.filter((r) => r.role !== 'owner' && (r.branch_ids as number[]).some((b) => c.branchIds.includes(b)));
});
async function setUserBranches(cl: any, uid: number, aid: number, ids: number[]) {
  await cq(cl, `delete from user_branches where user_id=$1`, [uid]);
  for (const b of ids) {
    const ok = await cq(cl, `select 1 from branches where id=$1 and account_id=$2`, [b, aid]);
    if (ok.length) await cq(cl, `insert into user_branches(user_id,branch_id) values($1,$2) on conflict do nothing`, [uid, b]);
  }
}
function checkRoleAllowed(c: any, role: string, branchIds: number[]) {
  if (!['owner', 'manager', 'seller', 'viewer'].includes(role)) throw bad('តួនាទីមិនត្រឹមត្រូវ');
  if (c.role === 'manager') {
    if (!['seller', 'viewer'].includes(role)) throw new HttpError(403, 'ម្ចាស់សាខាបង្កើតបានតែអ្នកលក់ ឬអ្នកមើលប៉ុណ្ណោះ');
    if (!branchIds.length || branchIds.some((b) => !c.branchIds.includes(b))) throw new HttpError(403, 'សូមជ្រើសតែសាខាដែលអ្នកគ្រប់គ្រង');
  }
}
route('POST', 'users', 'manager', async (c) => {
  const b = c.body;
  const username = str(b.username, 60), name = str(b.name, 100), role = str(b.role, 20);
  const branchIds = (b.branch_ids || []).map(Number).filter(Boolean);
  if (!name) throw bad('សូមបញ្ចូលឈ្មោះ');
  checkUsername(username); checkPass(String(b.password || ''));
  checkRoleAllowed(c, role, branchIds);
  if (role !== 'owner' && !branchIds.length) throw bad('សូមជ្រើសយ៉ាងតិចមួយសាខា');
  if (await q1(`select 1 from users where account_id=$2 and lower(username)=lower($1)`, [username, c.aid])) throw bad('ឈ្មោះគណនីនេះមានរួចហើយក្នុងហាងរបស់អ្នក');
  const hash = await bcrypt.hash(String(b.password), 10);
  return tx(async (cl) => {
    const [u] = await cq(cl, `insert into users(account_id,name,username,phone,password_hash,role,created_by) values($1,$2,$3,$4,$5,$6,$7) returning id`,
      [c.aid, name, username, str(b.phone, 30), hash, role, c.uid]);
    await setUserBranches(cl, u.id, c.aid, branchIds);
    return { id: u.id };
  });
});
route('PUT', 'users/:id', 'manager', async (c) => {
  const id = Number(c.params.id), b = c.body;
  const u = await q1<any>(`select u.*, coalesce((select array_agg(branch_id) from user_branches where user_id=u.id),'{}') as bids from users u where id=$1 and account_id=$2`, [id, c.aid]);
  if (!u) throw new HttpError(404, 'រកមិនឃើញអ្នកប្រើ');
  const role = str(b.role || u.role, 20);
  const branchIds = (b.branch_ids || u.bids).map(Number).filter(Boolean);
  if (c.role === 'manager' && (u.role === 'owner' || u.role === 'manager' || !(u.bids as number[]).some((x) => c.branchIds.includes(x))))
    throw new HttpError(403, 'អ្នកមិនមានសិទ្ធិកែអ្នកប្រើនេះទេ');
  checkRoleAllowed(c, role, branchIds);
  if (id === c.uid && (role !== u.role || b.status === 'inactive')) throw bad('មិនអាចប្តូរតួនាទី ឬផ្អាកគណនីខ្លួនឯងបានទេ');
  await tx(async (cl) => {
    await cq(cl, `update users set name=$2,phone=$3,role=$4,status=$5 where id=$1`, [id, str(b.name ?? u.name, 100), str(b.phone ?? u.phone, 30), role, b.status === 'inactive' ? 'inactive' : 'active']);
    if (b.password) { checkPass(String(b.password)); await cq(cl, `update users set password_hash=$2 where id=$1`, [id, await bcrypt.hash(String(b.password), 10)]); }
    if (b.branch_ids) await setUserBranches(cl, id, c.aid, branchIds);
  });
  return { ok: true };
});
route('DELETE', 'users/:id', 'owner', async (c) => {
  const id = Number(c.params.id);
  if (id === c.uid) throw bad('មិនអាចលុបគណនីខ្លួនឯងបានទេ');
  await q(`delete from users where id=$1 and account_id=$2`, [id, c.aid]);
  return { ok: true };
});

route('PUT', 'account/slug', 'owner', async (c) => {
  const slug = cleanSlug(c.body.slug);
  if (await q1(`select 1 from accounts where lower(slug)=$1 and id<>$2`, [slug, c.aid])) throw bad('តំណនេះមានអ្នកប្រើរួចហើយ');
  await q(`update accounts set slug=$2 where id=$1`, [c.aid, slug]);
  return { ok: true, slug };
});
