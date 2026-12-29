'use client';
import { useState } from 'react';
import { api } from '@/lib/client';

export function LoginForm({ slug, name, logo }: { slug?: string; name?: string; logo?: string }) {
  const [u, setU] = useState(''); const [p, setP] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [tk, setTk] = useState<any>(null); const [code, setCode] = useState(''); const [trust, setTrust] = useState(true);
  const done = (r: any) => { location.href = r.role === 'super' ? '/admin' : '/dashboard'; };
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      if (tk) { done(await api<any>('auth/verify-2fa', { body: { ticket: tk.ticket, code, trust } })); return; }
      const r = await api<any>('auth/login', { body: { username: u, password: p, slug } });
      if (r.need2fa) { setTk(r); setBusy(false); return; }
      done(r);
    } catch (x: any) { setErr(x.message); setBusy(false); }
  };
  const resend = async () => { try { await api('auth/resend-2fa', { body: { ticket: tk.ticket } }); setErr(''); alert('បានផ្ញើកូដម្តងទៀត'); } catch (x: any) { setErr(x.message); } };
  return (
    <div className="auth"><form className="card grid" onSubmit={go}>
      <div style={{ textAlign: 'center' }}>
        <div className="brand" style={{ justifyContent: 'center' }}><div className="logo">{logo ? <img src={logo} alt="" /> : (name || 'ហ').slice(0, 1)}</div></div>
        <h2 style={{ fontSize: 16 }}>{name || 'ប្រព័ន្ធគ្រប់គ្រងហាង'}</h2><div className="mut">ចូលគណនីរបស់អ្នក</div>
      </div>
      {tk ? <>
        <div className="card" style={{ background: '#f0fdf4' }}>🔐 ឧបករណ៍ថ្មី — យើងបានផ្ញើកូដ ៦ ខ្ទង់ទៅ <b>{tk.channels.join(', ')}</b></div>
        <label className="f"><span>កូដផ្ទៀងផ្ទាត់</span><input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" maxLength={6} autoFocus style={{ fontSize: 22, letterSpacing: 6, textAlign: 'center' }} /></label>
        <label className="row" style={{ gap: 6 }}><input type="checkbox" checked={trust} onChange={(e) => setTrust(e.target.checked)} />ជឿទុកចិត្តឧបករណ៍នេះ (ឆ្នាំ ១)</label>
        {err && <div className="err">{err}</div>}
        <button className="btn pri" disabled={busy || code.length < 6} style={{ justifyContent: 'center' }}>{busy ? 'កំពុងផ្ទៀងផ្ទាត់...' : 'បញ្ជាក់'}</button>
        <div className="c"><a href="#" onClick={(e) => { e.preventDefault(); resend(); }}>ផ្ញើកូដម្តងទៀត</a> · <a href="#" onClick={(e) => { e.preventDefault(); setTk(null); setCode(''); setErr(''); }}>ត្រឡប់ក្រោយ</a></div>
      </> : <>
      <label className="f"><span>ឈ្មោះគណនី</span><input value={u} onChange={(e) => setU(e.target.value)} autoFocus autoComplete="username" /></label>
      <label className="f"><span>ពាក្យសម្ងាត់</span><input type="password" value={p} onChange={(e) => setP(e.target.value)} autoComplete="current-password" /></label>
      {err && <div className="err">{err}</div>}
      <button className="btn pri" disabled={busy} style={{ justifyContent: 'center' }}>{busy ? 'កំពុងចូល...' : 'ចូលប្រើ'}</button></>}
      {!slug && <div className="c mut">មិនទាន់មានហាង? <a href="/register">បង្កើតហាងថ្មី</a></div>}
    </form></div>
  );
}
