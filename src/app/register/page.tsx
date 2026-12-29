'use client';
import { useState } from 'react';
import { api } from '@/lib/client';
import { BIZ_TYPES } from '@/lib/bizTypes';

export default function Register() {
  const [f, setF] = useState({ shop_name: '', slug: '', biz: 'general', name: '', phone: '', email: '', username: '', password: '' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<'form' | 'verify'>('form'); const [code, setCode] = useState(''); const [msg, setMsg] = useState('');
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      const r = await api<any>('auth/register', { body: f });
      if (f.email && r.email_sent) { setStep('verify'); setBusy(false); return; }
      location.href = '/dashboard';
    } catch (x: any) { setErr(x.message); setBusy(false); }
  };
  const verify = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api('contact/verify', { body: { channel: 'email', code } }); location.href = '/dashboard'; } catch (x: any) { setErr(x.message); setBusy(false); }
  };
  if (step === 'verify') return (
    <div className="auth"><form className="card grid" onSubmit={verify}>
      <div style={{ textAlign: 'center' }}><div className="brand" style={{ justifyContent: 'center' }}><div className="logo">✉</div></div><h2 style={{ fontSize: 16 }}>ផ្ទៀងផ្ទាត់អ៊ីមែល</h2><div className="mut">យើងបានផ្ញើកូដ ៦ ខ្ទង់ទៅ <b>{f.email}</b></div></div>
      <label className="f"><span>កូដផ្ទៀងផ្ទាត់</span><input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" maxLength={6} autoFocus style={{ fontSize: 22, letterSpacing: 6, textAlign: 'center' }} /></label>
      {err && <div className="err">{err}</div>}{msg && <div className="mut">{msg}</div>}
      <button className="btn pri" disabled={busy || code.length < 6} style={{ justifyContent: 'center' }}>បញ្ជាក់</button>
      <div className="c"><a href="#" onClick={async (e) => { e.preventDefault(); try { await api('contact/send', { body: { channel: 'email', target: f.email } }); setMsg('បានផ្ញើកូដម្តងទៀត'); } catch (x: any) { setErr(x.message); } }}>ផ្ញើកូដម្តងទៀត</a> · <a href="/dashboard">រំលង (ធ្វើពេលក្រោយ)</a></div>
    </form></div>);
  return (
    <div className="auth"><form className="card grid" onSubmit={go}>
      <div style={{ textAlign: 'center' }}><div className="brand" style={{ justifyContent: 'center' }}><div className="logo">ហ</div></div><h2 style={{ fontSize: 16 }}>បង្កើតហាងថ្មី</h2><div className="mut">អ្នកនឹងក្លាយជាម្ចាស់ហាង (Admin ធំ) អាចបន្ថែមសាខា និងបុគ្គលិកបាន</div></div>
      <label className="f"><span>ឈ្មោះហាង <b className="err">*</b></span><input value={f.shop_name} onChange={set('shop_name')} /></label>
      <label className="f"><span>ប្រភេទអាជីវកម្ម (ប្រព័ន្ធរៀបចំខ្នាត/ប្រភេទទំនិញឲ្យអូតូ)</span><select value={f.biz} onChange={set('biz')}>{BIZ_TYPES.map((b) => <option key={b.key} value={b.key}>{b.ic} {b.label}</option>)}</select></label>
      <label className="f"><span>តំណហាងរបស់អ្នក (អក្សរឡាតាំងតូច លេខ -) <b className="err">*</b></span><input value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })} placeholder="ឧ. sokha-shop" />
        <span className="mut" style={{ fontSize: 12 }}>តំណចូលប្រើ: {typeof location !== 'undefined' ? location.origin : ''}/s/<b>{f.slug || '...'}</b></span></label>
      <label className="f"><span>ឈ្មោះរបស់អ្នក <b className="err">*</b></span><input value={f.name} onChange={set('name')} /></label>
      <label className="f"><span>លេខទូរស័ព្ទ</span><input value={f.phone} onChange={set('phone')} /></label>
      <label className="f"><span>អ៊ីមែលផ្លូវការ (សម្រាប់ផ្ទៀងផ្ទាត់ 2FA និងទទួល Backup)</span><input type="email" value={f.email} onChange={set('email')} placeholder="name@gmail.com" autoComplete="email" /></label>
      <label className="f"><span>ឈ្មោះគណនី (អក្សរឡាតាំង/លេខ) <b className="err">*</b></span><input value={f.username} onChange={set('username')} autoComplete="username" /></label>
      <label className="f"><span>ពាក្យសម្ងាត់ (យ៉ាងតិច ៦ តួ) <b className="err">*</b></span><input type="password" value={f.password} onChange={set('password')} autoComplete="new-password" /></label>
      {err && <div className="err">{err}</div>}
      <button className="btn pri" disabled={busy} style={{ justifyContent: 'center' }}>{busy ? 'កំពុងបង្កើត...' : 'បង្កើតហាង'}</button>
      <div className="c mut">មានគណនីរួចហើយ? <a href="/login">ចូលប្រើ</a></div>
    </form></div>
  );
}
