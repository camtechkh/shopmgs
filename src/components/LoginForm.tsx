'use client';
import { useState } from 'react';
import { api } from '@/lib/client';

export function LoginForm({ slug, name, logo }: { slug?: string; name?: string; logo?: string }) {
  const [u, setU] = useState(''); const [p, setP] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { const r = await api<any>('auth/login', { body: { username: u, password: p, slug } }); location.href = r.role === 'super' ? '/admin' : '/dashboard'; }
    catch (x: any) { setErr(x.message); setBusy(false); }
  };
  return (
    <div className="auth"><form className="card grid" onSubmit={go}>
      <div style={{ textAlign: 'center' }}>
        <div className="brand" style={{ justifyContent: 'center' }}><div className="logo">{logo ? <img src={logo} alt="" /> : (name || 'ហ').slice(0, 1)}</div></div>
        <h2 style={{ fontSize: 16 }}>{name || 'ប្រព័ន្ធគ្រប់គ្រងហាង'}</h2><div className="mut">ចូលគណនីរបស់អ្នក</div>
      </div>
      <label className="f"><span>ឈ្មោះគណនី</span><input value={u} onChange={(e) => setU(e.target.value)} autoFocus autoComplete="username" /></label>
      <label className="f"><span>ពាក្យសម្ងាត់</span><input type="password" value={p} onChange={(e) => setP(e.target.value)} autoComplete="current-password" /></label>
      {err && <div className="err">{err}</div>}
      <button className="btn pri" disabled={busy} style={{ justifyContent: 'center' }}>{busy ? 'កំពុងចូល...' : 'ចូលប្រើ'}</button>
      {!slug && <div className="c mut">មិនទាន់មានហាង? <a href="/register">បង្កើតហាងថ្មី</a></div>}
    </form></div>
  );
}
