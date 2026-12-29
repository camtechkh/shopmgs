import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { COOKIE, readSession } from '@/lib/auth';
import { q, q1 } from '@/lib/db';
import { MIGRATIONS } from '@/lib/schema';
import { LABELS, Meta, bg, clientMeta, detailOf, logActivity } from './audit';

export type Role = 'super' | 'owner' | 'manager' | 'seller' | 'viewer';
export const RANK: Record<Role, number> = { viewer: 1, seller: 2, manager: 3, owner: 4, super: 5 };

export class HttpError extends Error {
  constructor(public status: number, msg: string) {
    super(msg);
  }
}
export const bad = (m: string) => new HttpError(400, m);

export type Ctx = {
  uid: number;
  aid: number; // account id (0 for super)
  role: Role;
  user: { id: number; name: string; username: string };
  branchIds: number[]; // allowed branches
  meta: Meta;
  shop: string;
  noLog?: boolean;
  req: Request;
  url: URL;
  body: any;
  params: Record<string, string>;
  qs: (k: string) => string;
};
export type Handler = (c: Ctx) => Promise<any>;
export type Route = { m: string; p: string; min?: Role | 'public'; h: Handler };

export const routes: Route[] = [];
export function route(m: string, p: string, min: Route['min'], h: Handler) {
  routes.push({ m, p, min, h });
}

function match(pattern: string, parts: string[]): Record<string, string> | null {
  const pp = pattern.split('/');
  if (pp.length !== parts.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < pp.length; i++) {
    if (pp[i].startsWith(':')) params[pp[i].slice(1)] = decodeURIComponent(parts[i]);
    else if (pp[i] !== parts[i]) return null;
  }
  return params;
}

const UCACHE = new Map<number, { t: number; u: any }>();
export const clearUserCache = () => UCACHE.clear();
let VER = 0;
export const mutVer = () => VER;
export async function loadUser(uid: number) {
  const hit = UCACHE.get(uid);
  if (hit && Date.now() - hit.t < 8000) return hit.u;
  const u = await q1<any>(
    `select u.*, a.status as astatus, a.name as aname,
       case when u.role='super' then '{}'::int[]
            when u.role='owner' then array(select id from branches where account_id=u.account_id and status='active')
            else array(select b.id from user_branches ub join branches b on b.id=ub.branch_id where ub.user_id=u.id and b.status='active') end as bids
     from users u left join accounts a on a.id=u.account_id where u.id=$1`,
    [uid]
  );
  if (UCACHE.size > 500) UCACHE.clear();
  if (u) UCACHE.set(uid, { t: Date.now(), u });
  return u;
}

let ensured: Promise<void> | null = null;
export function ensureSchema() {
  // one cheap query on a warm DB; the big migration batch only runs when the version marker is missing/old
  return (ensured ||= (async () => {
    const ver = String(MIGRATIONS.length);
    const cur = await q1<any>(`select to_regclass('public.meta') is not null as ok`).then(async (r) => (r?.ok ? q1<any>(`select v from meta where k='schema'`) : null));
    if (cur?.v === ver) return;
    await q(MIGRATIONS.join(';\n'));
    await q(`create table if not exists meta(k text primary key, v text not null)`);
    await q(`insert into meta(k,v) values('schema',$1) on conflict(k) do update set v=excluded.v`, [ver]);
  })().catch((e) => { ensured = null; throw e; }));
}
const RESERVED = ['admin', 'api', 'login', 'register', 's', 'www', 'app', 'demo-admin'];
export function cleanSlug(v: any): string {
  const s = String(v ?? '').trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{2,29}$/.test(s)) throw new HttpError(400, 'តំណហាង (slug) ត្រូវមាន ៣-៣០ តួ: អក្សរឡាតាំងតូច លេខ និង - ប៉ុណ្ណោះ');
  if (RESERVED.includes(s)) throw new HttpError(400, 'តំណនេះត្រូវបានរក្សាទុក សូមជ្រើសឈ្មោះផ្សេង');
  return s;
}

export async function dispatch(req: Request, parts: string[]) {
  try {
    await ensureSchema();
    const method = req.method.toUpperCase();
    let found: { r: Route; params: Record<string, string> } | null = null;
    for (const r of routes) {
      if (r.m !== method) continue;
      const params = match(r.p, parts);
      if (params) {
        found = { r, params };
        break;
      }
    }
    if (!found) throw new HttpError(404, 'រកមិនឃើញ API');
    const url = new URL(req.url);
    let body: any = {};
    if (method !== 'GET' && method !== 'DELETE') {
      try {
        body = await req.json();
      } catch {
        body = {};
      }
    }
    const ctx: Ctx = {
      uid: 0, aid: 0, role: 'viewer', user: { id: 0, name: '', username: '' }, branchIds: [], meta: clientMeta(req), shop: '',
      req, url, body, params: found.params, qs: (k) => url.searchParams.get(k) || '',
    };
    const min = found.r.min ?? 'viewer';
    if (min !== 'public') {
      const uid = await readSession((await cookies()).get(COOKIE)?.value);
      if (!uid) throw new HttpError(401, 'សូមចូលគណនីសិន');
      const u = await loadUser(uid);
      if (!u || u.status !== 'active') throw new HttpError(401, 'គណនីត្រូវបានផ្អាក ឬមិនមាន');
      if (u.role !== 'super' && u.astatus !== 'active') throw new HttpError(403, 'ហាង/គណនីនេះត្រូវបានផ្អាក សូមទាក់ទងអ្នកគ្រប់គ្រងប្រព័ន្ធ');
      ctx.uid = u.id;
      ctx.aid = u.account_id || 0;
      ctx.role = u.role;
      ctx.user = { id: u.id, name: u.name, username: u.username };
      ctx.shop = u.aname || '';
      const m = ctx.meta;
      if (!u.last_seen || Date.now() - new Date(u.last_seen).getTime() > 120000) {
        u.last_seen = new Date();
        bg(() => q(`update users set last_seen=now(), last_ip=$2, last_geo=$3, last_browser=$4, last_os=$5, last_device=$6 where id=$1`, [u.id, m.ip, m.geo, m.browser, m.os, m.device]));
      }
      if (min === 'super') {
        if (u.role !== 'super') throw new HttpError(403, 'សម្រាប់អ្នកគ្រប់គ្រងប្រព័ន្ធតែប៉ុណ្ណោះ');
      } else {
        if (u.role === 'super') throw new HttpError(403, 'គណនី Super Admin ប្រើបានតែទំព័រ /admin');
        if (RANK[u.role as Role] < RANK[min as Role]) throw new HttpError(403, 'អ្នកមិនមានសិទ្ធិធ្វើសកម្មភាពនេះទេ');
        ctx.branchIds = (u.bids || []) as number[];
      }
    }
    const data = await found.r.h(ctx);
    if (data instanceof Response) return data;
    if (method !== 'GET') {
      UCACHE.clear(); VER++;
      const key = method + ' ' + found.r.p;
      if (ctx.uid && !ctx.noLog) {
        logActivity(ctx.meta, {
          user_id: ctx.uid, account_id: ctx.aid || null, username: ctx.user.username, user_name: ctx.user.name, role: ctx.role, shop: ctx.shop,
          action: key, label: LABELS[key] || key, detail: detailOf(ctx.body, ctx.params, data),
        });
      }
    }
    return NextResponse.json(data ?? { ok: true });
  } catch (e: any) {
    if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error(e);
    const msg = e?.code === '23505' ? 'ទិន្នន័យស្ទួន (មានរួចហើយ)' : e?.code === '23503' ? 'ទិន្នន័យនេះកំពុងត្រូវបានប្រើ មិនអាចលុបបានទេ' : 'កំហុសម៉ាស៊ីនបម្រើ: ' + (e?.message || e);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

/* ---------- helpers ---------- */
export const isDate = (s: any) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
export const today = () => new Date().toISOString().slice(0, 10);
export const num = (v: any, d = 0) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : d;
};
export const str = (v: any, max = 500) => String(v ?? '').trim().slice(0, max);

/** branches in scope for reads. `b` = 'all' | '' | number */
export function scope(c: Ctx, b?: string | number | null): number[] {
  if (b && b !== 'all') {
    const id = Number(b);
    if (!c.branchIds.includes(id)) throw new HttpError(403, 'អ្នកមិនមានសិទ្ធិលើសាខានេះទេ');
    return [id];
  }
  if (!c.branchIds.length) throw new HttpError(403, 'អ្នកមិនទាន់ត្រូវបានកំណត់សាខាទេ');
  return c.branchIds;
}
export function oneBranch(c: Ctx, b: any): number {
  const id = Number(b);
  if (!id || !c.branchIds.includes(id)) throw new HttpError(403, 'សូមជ្រើសសាខាដែលអ្នកមានសិទ្ធិ');
  return id;
}

export class W {
  p: any[] = [];
  c: string[] = [];
  add(cond: string, ...vals: any[]) {
    let i = 0;
    this.c.push(cond.replace(/\?/g, () => { this.p.push(vals[i++]); return '$' + this.p.length; }));
    return this;
  }
  ref(v: any) { this.p.push(v); return '$' + this.p.length; }
  get where() { return this.c.length ? 'where ' + this.c.join(' and ') : ''; }
}

export async function getSettings(aid: number): Promise<Record<string, string>> {
  const rows = await q<{ key: string; value: string }>('select key,value from settings where account_id=$1', [aid]);
  const o: Record<string, string> = {};
  rows.forEach((r) => (o[r.key] = r.value));
  return o;
}
export async function getRate(aid: number): Promise<number> {
  const s = await getSettings(aid);
  const r = num(s.rate, 4100);
  return r > 0 ? r : 4100;
}
export async function assertOpen(aid: number, date: string, s?: Record<string, string>) {
  s ||= await getSettings(aid);
  if (s.closed_until && date <= s.closed_until)
    throw bad(`ថ្ងៃទី ${date} ស្ថិតក្នុងរយៈពេលដែលបានបិទបញ្ជីរួច (ដល់ ${s.closed_until}) សូមបើកបញ្ជីឡើងវិញសិន`);
}
