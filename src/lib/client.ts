'use client';

export class ApiError extends Error { constructor(public status: number, m: string) { super(m); } }

// GET cache (10s) + in-flight de-duplication; any write clears it. Makes page switching instant.
const GC = new Map<string, { t: number; d: any }>();
const INFLIGHT = new Map<string, Promise<any>>();
export function api<T = any>(path: string, opts: { method?: string; body?: any; qs?: Record<string, any>; fresh?: boolean } = {}): Promise<T> {
  const method = opts.method || (opts.body !== undefined ? 'POST' : 'GET');
  if (method !== 'GET') {
    GC.clear(); INFLIGHT.clear();
    return apiRaw<T>(path, opts).finally(() => GC.clear());
  }
  const key = path + '?' + JSON.stringify(opts.qs || {});
  if (!opts.fresh) {
    const h = GC.get(key);
    if (h && Date.now() - h.t < 10000) return Promise.resolve(structuredClone(h.d));
    const f = INFLIGHT.get(key);
    if (f) return f.then((d) => structuredClone(d));
  }
  const p = apiRaw<T>(path, opts).then((d) => { GC.set(key, { t: Date.now(), d }); return d; }).finally(() => INFLIGHT.delete(key));
  INFLIGHT.set(key, p);
  return p.then((d) => structuredClone(d));
}
async function apiRaw<T = any>(path: string, opts: { method?: string; body?: any; qs?: Record<string, any> } = {}): Promise<T> {
  let url = '/api/' + path;
  if (opts.qs) {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(opts.qs)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
    const s = p.toString();
    if (s) url += '?' + s;
  }
  const r = await fetch(url, {
    method: opts.method || (opts.body !== undefined ? 'POST' : 'GET'),
    headers: opts.body !== undefined ? { 'content-type': 'application/json' } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    cache: 'no-store',
  });
  let data: any = null;
  try { data = await r.json(); } catch {}
  if (!r.ok) {
    if (r.status === 401 && typeof window !== 'undefined' && !path.startsWith('auth/') && !/^\/(login|register|s\/)/.test(location.pathname)) {
      // session cookie is stale (user deleted/suspended): clear it first, otherwise middleware bounces /login back to the app
      let back = '/login';
      try { const sl = localStorage.getItem('shop_slug'); if (sl) back = '/s/' + sl; } catch {}
      try { await fetch('/api/auth/logout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); } catch {}
      location.href = back;
      return new Promise<T>(() => {});
    }
    throw new ApiError(r.status, data?.error || 'កំហុស ' + r.status);
  }
  return data as T;
}

export const n2 = (n: any) => (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const n0 = (n: any) => (Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
export const nq = (n: any) => (Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 3 });
export const usd = (n: any) => '$' + n2(n);
export const khr = (n: any, rate: number) => n0((Number(n) || 0) * rate) + '៛';
export function fdate(d?: string | null) {
  if (!d) return '';
  const m = String(d).slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(d);
}
export const todayStr = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
export const monthStart = () => todayStr().slice(0, 8) + '01';
export function addDays(d: string, n: number) { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }

export const ROLE_KH: Record<string, string> = { super: 'អ្នកគ្រប់គ្រងប្រព័ន្ធ', owner: 'ម្ចាស់ហាង', manager: 'ម្ចាស់សាខា', seller: 'អ្នកលក់', viewer: 'អ្នកមើល' };
export const STATUS_KH: Record<string, string> = { pending: 'រង់ចាំអនុម័ត', approved: 'បានអនុម័ត', rejected: 'បានបដិសេធ', active: 'សកម្ម', suspended: 'ផ្អាក', inactive: 'ផ្អាក' };
export const RANK: Record<string, number> = { viewer: 1, seller: 2, manager: 3, owner: 4, super: 5 };

export function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
export function resizeImage(file: File, max = 360, quality = 0.8): Promise<string> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      res(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => rej(new Error('រូបភាពមិនត្រឹមត្រូវ'));
    img.src = URL.createObjectURL(file);
  });
}

export const FONTS_BODY = ['Battambang', 'Hanuman', 'Kantumruy Pro', 'Noto Sans Khmer', 'Siemreap'];
export const FONTS_HEAD = ['Moul', 'Koulen', 'Battambang', 'Hanuman', 'Kantumruy Pro'];
export function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt))));
  const r = f((n >> 16) & 255), g = f((n >> 8) & 255), b = f(n & 255);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}
export function applyTheme(s: Record<string, string>) {
  const c = /^#[0-9a-f]{6}$/i.test(s.theme_color || '') ? s.theme_color : '#7c3aed';
  const q = (f: string) => `'${f}'`;
  const t = {
    c, d: shade(c, -0.3), l: shade(c, 0.92),
    fb: `${q(s.font_body || 'Battambang')},'Noto Sans Khmer',system-ui,sans-serif`,
    fh: `${q(s.font_head || 'Moul')},'Battambang',system-ui,sans-serif`,
    fs: String(Math.min(18, Math.max(12, Number(s.font_size) || 14))),
  };
  const st = document.documentElement.style;
  st.setProperty('--pri', t.c); st.setProperty('--pri-d', t.d); st.setProperty('--pri-l', t.l);
  st.setProperty('--fb', t.fb); st.setProperty('--fh', t.fh); st.setProperty('--fs', t.fs + 'px');
  try { localStorage.setItem('theme', JSON.stringify(t)); } catch {}
}

// per-device display preferences (brightness / hidden menu / compact), stored in localStorage
export type Prefs = { bright: number; hideMenu: boolean; compact: boolean };
export function getPrefs(): Prefs {
  try { return { bright: 100, hideMenu: false, compact: false, ...JSON.parse(localStorage.getItem('prefs') || '{}') }; } catch { return { bright: 100, hideMenu: false, compact: false }; }
}
export function applyPrefs(p: Prefs = getPrefs()) {
  if (typeof document === 'undefined') return;
  const r = document.documentElement;
  r.style.filter = p.bright === 100 ? '' : `brightness(${p.bright / 100})`;
  r.classList.toggle('nomenu', !!p.hideMenu);
  r.classList.toggle('compact', !!p.compact);
}
export function setPrefs(patch: Partial<Prefs>) { const n = { ...getPrefs(), ...patch }; try { localStorage.setItem('prefs', JSON.stringify(n)); } catch {} applyPrefs(n); return n; }
export async function toggleFullscreen() {
  try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch {}
}
