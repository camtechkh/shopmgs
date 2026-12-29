'use client';
import React, { useCallback, useEffect, useState } from 'react';
import { api, fdate, getPrefs, setPrefs, toggleFullscreen } from '@/lib/client';
import { useAppOpt } from './AppProvider';
import { Field, confirmKh, useAction, useToast } from './ui';

const when = (v: any) => (v ? new Date(v).toLocaleString('en-GB', { timeZone: 'Asia/Phnom_Penh', hour12: false }).slice(0, 17) : '-');

function Contact({ base, ch, title, ph, value, verified, enabled, onChange, hint }: { ch: 'email' | 'tg' | 'sms'; title: string; ph: string; value: string; verified: boolean; enabled: boolean; onChange: () => void; hint?: string; base: string }) {
  const { run, busy } = useAction();
  const [v, setV] = useState(value); const [code, setCode] = useState(''); const [sent, setSent] = useState(false);
  useEffect(() => setV(value), [value]);
  return (
    <div className="card" style={{ background: '#faf9ff', padding: 12 }}>
      <div className="row"><b>{title}</b>{verified && v === value ? <span className="tag ok">✔ បានផ្ទៀងផ្ទាត់</span> : <span className="tag warn">មិនទាន់ផ្ទៀងផ្ទាត់</span>}</div>
      {hint && <div className="mut" style={{ fontSize: 12, margin: '4px 0' }}>{hint}</div>}
      <div className="row" style={{ marginTop: 6 }}>
        <input style={{ flex: 1, minWidth: 160 }} value={v} placeholder={ph} onChange={(e) => setV(e.target.value)} />
        <button className="btn" disabled={busy || !v || !enabled} onClick={async () => { if (await run(() => api(base + 'contact/send', { body: { channel: ch, target: v } }), 'បានផ្ញើកូដ')) setSent(true); }}>ផ្ញើកូដ</button>
      </div>
      {!enabled && <div className="err" style={{ fontSize: 12, marginTop: 4 }}>ប្រព័ន្ធមិនទាន់បើកសេវានេះទេ (Super Admin ត្រូវកំណត់ក្នុង Vercel)</div>}
      {sent && <div className="row" style={{ marginTop: 6 }}><input style={{ width: 130 }} inputMode="numeric" maxLength={6} placeholder="កូដ ៦ ខ្ទង់" value={code} onChange={(e) => setCode(e.target.value)} />
        <button className="btn pri" disabled={busy || code.length < 6} onClick={async () => { if (await run(() => api(base + 'contact/verify', { body: { channel: ch, code } }), 'ផ្ទៀងផ្ទាត់ជោគជ័យ')) { setSent(false); setCode(''); onChange(); } }}>ផ្ទៀងផ្ទាត់</button></div>}
    </div>
  );
}

export function AccountPanels({ base = '', hideDisplay = false }: { base?: '' | 'admin/'; hideDisplay?: boolean }) {
  const app = useAppOpt();
  const { run, busy } = useAction();
  const toast = useToast();
  const [pw, setPw] = useState({ old: '', next: '' });
  const [sec, setSec] = useState<any>(null);
  const [pf, setPf] = useState(getPrefs());
  const load = useCallback(() => api(base + 'security', { fresh: true }).then(setSec).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);
  return (
    <div className="grid" style={{ maxWidth: 760 }}>
      {app && <div className="mut">{app.user.name} · {app.user.username}</div>}

      {!hideDisplay && <div className="card"><h3>🖥 ការបង្ហាញ (សម្រាប់ឧបករណ៍នេះ)</h3>
        <Field label={`ពន្លឺអេក្រង់ (${pf.bright}%)`}><input type="range" min="50" max="110" value={pf.bright} onChange={(e) => setPf(setPrefs({ bright: Number(e.target.value) }))} /></Field>
        <div className="row" style={{ marginTop: 8 }}>
          <label className="row" style={{ gap: 6 }}><input type="checkbox" checked={pf.hideMenu} onChange={(e) => setPf(setPrefs({ hideMenu: e.target.checked }))} />លាក់ម៉ឺនុយខាងឆ្វេង (ទំហំធំជាង)</label>
          <label className="row" style={{ gap: 6 }}><input type="checkbox" checked={pf.compact} onChange={(e) => setPf(setPrefs({ compact: e.target.checked }))} />បង្រួមគម្លាត (បង្ហាញទិន្នន័យបានច្រើន)</label>
          <button className="btn" onClick={toggleFullscreen}>⛶ ពេញអេក្រង់ / ចេញ</button>
          <button className="btn" onClick={() => setPf(setPrefs({ bright: 100, hideMenu: false, compact: false }))}>កំណត់ឡើងវិញ</button></div>
      </div>}

      <div className="card"><h3>🔐 សុវត្ថិភាព & 2FA</h3>
        {!sec ? <div className="mut">កំពុងផ្ទុក...</div> : <div className="grid">
          <div className="mut" style={{ fontSize: 13 }}>ផ្ទៀងផ្ទាត់ទំនាក់ទំនងយ៉ាងតិចមួយ រួចបើក 2FA។ ពេលចូលពី <b>ឧបករណ៍ថ្មី</b> ប្រព័ន្ធនឹងផ្ញើកូដ ៦ ខ្ទង់ទៅអ៊ីមែល / Telegram / SMS របស់អ្នក។</div>
          <Contact base={base} ch="email" title="📧 អ៊ីមែល (ក៏ប្រើទទួល Backup ដែរ)" ph="name@gmail.com" value={sec.email} verified={sec.email_verified} enabled={sec.services.email} onChange={load} />
          <Contact base={base} ch="tg" title="✈️ Telegram" ph="Chat ID (លេខ)" value={sec.tg_chat} verified={sec.tg_verified} enabled={sec.services.telegram} onChange={load}
            hint="ឥតគិតថ្លៃ: ស្វែងរក @userinfobot ក្នុង Telegram ដើម្បីដឹង Chat ID របស់អ្នក រួចចុច Start ជាមួយ Bot របស់ហាង/ប្រព័ន្ធ។" />
          <Contact base={base} ch="sms" title="📱 SMS ទូរស័ព្ទ" ph="096 43 88 547" value={sec.phone} verified={sec.phone_verified} enabled={sec.services.sms} onChange={load} hint="SMS គិតថ្លៃតាមអ្នកផ្តល់សេវា (Twilio)។" />
          <div className="card" style={{ borderColor: sec.twofa ? '#86efac' : undefined }}>
            <div className="row"><b>ការផ្ទៀងផ្ទាត់ ២ ជំហាន (2FA)</b><span className="sp" />
              <button className={'btn ' + (sec.twofa ? 'danger' : 'pri')} disabled={busy} onClick={async () => { if (await run(() => api(base + 'security/twofa', { method: 'PUT', body: { enabled: !sec.twofa } }), sec.twofa ? 'បានបិទ 2FA' : 'បានបើក 2FA')) load(); }}>{sec.twofa ? 'បិទ 2FA' : 'បើក 2FA'}</button></div>
            <div className="mut" style={{ fontSize: 12.5 }}>{sec.twofa ? `កំពុងបើក — កូដនឹងផ្ញើទៅ: ${sec.channels.join(', ')}` : 'កំពុងបិទ'}</div>
            {sec.devices.length > 0 && <div style={{ marginTop: 8 }}><b style={{ fontSize: 13 }}>ឧបករណ៍ដែលជឿទុកចិត្ត</b>
              {sec.devices.map((d: any) => <div key={d.id} className="row" style={{ fontSize: 12.5, padding: '3px 0' }}><span>{d.label}</span><span className="mut">{d.ip} · {when(d.last_used)}</span><span className="sp" />
                <button className="btn sm danger" onClick={async () => { if (confirmKh('ដកឧបករណ៍នេះចេញ?')) { await api(`${base}security/devices/${d.id}`, { method: 'DELETE' }); load(); } }}>ដកចេញ</button></div>)}</div>}
          </div>
        </div>}
      </div>

      <div className="card"><h3>🔑 ប្តូរពាក្យសម្ងាត់</h3><div className="grid g2">
        <Field label="ពាក្យសម្ងាត់ចាស់"><input type="password" value={pw.old} onChange={(e) => setPw({ ...pw, old: e.target.value })} /></Field>
        <Field label="ពាក្យសម្ងាត់ថ្មី"><input type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field></div>
        <button className="btn pri" style={{ marginTop: 8 }} disabled={busy} onClick={async () => { if (await run(() => api(base ? 'auth/password-super' : 'auth/password', { body: pw }), 'បានប្តូរពាក្យសម្ងាត់')) setPw({ old: '', next: '' }); }}>ប្តូរពាក្យសម្ងាត់</button></div>
    </div>
  );
}
