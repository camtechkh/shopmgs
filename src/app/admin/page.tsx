'use client';
import { AccountPanels } from '@/components/AccountPanels';
import { useCallback, useEffect, useState } from 'react';
import { Col, DataTable } from '@/components/DataTable';
import { Field, Modal, Tag, ToastProvider, confirmKh, useAction } from '@/components/ui';
import { api, fdate, n2, ROLE_KH } from '@/lib/client';

function Stat({ l, v, s, c }: { l: string; v: any; s?: string; c?: string }) {
  return <div className="stat" style={{ ['--c' as any]: c }}><div className="l">{l}</div><div className="v">{v}</div>{s && <div className="s">{s}</div>}</div>;
}
const dt = (v: any) => (v ? new Date(v).toLocaleString('en-GB', { timeZone: 'Asia/Phnom_Penh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).replace(',', '') : '-');
const ago = (v: any) => { if (!v) return '-'; const s = Math.max(0, (Date.now() - new Date(v).getTime()) / 1000); if (s < 90) return 'ឥឡូវនេះ'; if (s < 3600) return Math.round(s / 60) + ' នាទីមុន'; if (s < 86400) return Math.round(s / 3600) + ' ម៉ោងមុន'; return Math.round(s / 86400) + ' ថ្ងៃមុន'; };
const EV: Record<string, [string, string]> = { login: ['ចូលជោគជ័យ', 'ok'], fail: ['ចូលមិនបាន', 'err'], logout: ['ចាកចេញ', 'info'], register: ['ចុះឈ្មោះថ្មី', 'pri'], twofa: ['ស្នើកូដ 2FA', 'warn'] };
const Dot = ({ on }: { on: boolean }) => <span title={on ? 'កំពុងប្រើ (online)' : 'មិន online'} style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 99, background: on ? '#22c55e' : '#cbd5e1', boxShadow: on ? '0 0 0 3px #dcfce7' : 'none', marginRight: 6 }} />;
const dev = (r: any) => [r.browser || r.last_browser, r.os || r.last_os].filter(Boolean).join(' · ');

function Bars({ data, series, h = 150 }: { data: any[]; series: { k: string; c: string; l: string }[]; h?: number }) {
  const max = Math.max(1, ...data.flatMap((d) => series.map((s) => Number(d[s.k]) || 0)));
  const W = 600, pad = 22, bw = (W - pad) / data.length, sw = Math.max(2, (bw - 4) / series.length);
  return <div>
    <svg viewBox={`0 -8 ${W} ${h + 30}`} style={{ width: '100%', height: 'auto' }}>
      {[0, 0.5, 1].map((f) => <g key={f}><line x1={pad} x2={W} y1={h - h * f} y2={h - h * f} stroke="#e5e7eb" strokeDasharray="3 3" /><text x={0} y={h - h * f + 4} fontSize="10" fill="#94a3b8">{Math.round(max * f)}</text></g>)}
      {data.map((d, i) => <g key={i}>
        {series.map((s, j) => { const v = Number(d[s.k]) || 0; const bh = (v / max) * h; return <rect key={s.k} x={pad + i * bw + 2 + j * sw} y={h - bh} width={sw - 1} height={bh} rx={2} fill={s.c}><title>{`${d.day} · ${s.l}: ${v}`}</title></rect>; })}
        {i % 5 === 0 && <text x={pad + i * bw} y={h + 14} fontSize="10" fill="#94a3b8">{d.day}</text>}
      </g>)}
    </svg>
    <div className="row" style={{ gap: 14, fontSize: 12, color: '#64748b' }}>{series.map((s) => <span key={s.k}><i style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 3, background: s.c, marginRight: 5 }} />{s.l}</span>)}</div>
  </div>;
}

function Admin() {
  const { run, busy } = useAction();
  const [d, setD] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [tab, setTab] = useState('ov');
  const [e, setE] = useState<any>(null);
  const [pw, setPw] = useState<any>(null);
  const [hist, setHist] = useState<any>(null);
  const [prof, setProf] = useState({ name: '', username: '', password: '' });
  const [showMe, setShowMe] = useState(false);
  const [logs, setLogs] = useState<any[]>([]);
  const [acts, setActs] = useState<any[]>([]);
  const [lf, setLf] = useState({ event: '', days: '7', q: '' });
  const [af, setAf] = useState({ account: '', days: '7', q: '' });
  const [loading, setLoading] = useState(false);
  const fail = (x: any) => { if (x.status === 403) location.href = '/dashboard'; };
  const load = useCallback(async (fresh = false) => {
    try { const [o, u] = await Promise.all([api('admin/overview', { fresh, qs: fresh ? { fresh: 1 } : undefined }), api('admin/users', { fresh })]); setD(o); setUsers(u as any[]); } catch (x: any) { fail(x); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (tab === 'br') api<any[]>('admin/branches').then(setBranches).catch(fail); }, [tab]);
  useEffect(() => { if (tab !== 'lg') return; setLoading(true); api<any[]>('admin/logins', { qs: lf, fresh: true }).then(setLogs).catch(fail).finally(() => setLoading(false)); }, [tab, lf]);
  useEffect(() => { if (tab !== 'ac') return; setLoading(true); api<any[]>('admin/activity', { qs: af, fresh: true }).then(setActs).catch(fail).finally(() => setLoading(false)); }, [tab, af]);
  // auto refresh the live parts every 60s while the tab is visible
  useEffect(() => { const t = setInterval(() => { if (document.visibilityState === 'visible' && tab === 'ov') load(true); }, 60000); return () => clearInterval(t); }, [tab, load]);

  const acols: Col<any>[] = [
    { key: 'id', label: 'ID', fmt: '#,##0' },
    { key: 'name', label: 'ឈ្មោះហាង', render: (r) => <span><Dot on={r.online > 0} />{r.name} {r.is_demo && <span className="tag info">គម្រូ</span>}</span>, val: (r) => r.name },
    { key: 'slug', label: 'តំណ', render: (r) => <a href={'/s/' + r.slug} target="_blank">/s/{r.slug}</a> }, { key: 'owner', label: 'ម្ចាស់' }, { key: 'owner_ip', label: 'IP ចុងក្រោយ' },
    { key: 'users', label: 'អ្នកប្រើ', total: true, fmt: '#,##0' }, { key: 'online', label: 'Online', total: true, fmt: '#,##0' }, { key: 'branches', label: 'សាខា', total: true, fmt: '#,##0' }, { key: 'invoices', label: 'វិក្កយបត្រ', total: true, fmt: '#,##0' }, { key: 'sales', label: 'ការលក់ ($)', total: true },
    { key: 'last_login', label: 'ចូលចុងក្រោយ', val: (r) => dt(r.last_login) }, { key: 'created_at', label: 'បង្កើត', val: (r) => dt(r.created_at) },
    { key: 'status', label: 'ស្ថានភាព', val: (r) => (r.status === 'active' ? 'សកម្ម' : 'ផ្អាក'), render: (r) => <Tag s={r.status}>{r.status === 'active' ? 'សកម្ម' : 'ផ្អាក'}</Tag> },
  ];
  const ucols: Col<any>[] = [
    { key: 'name', label: 'ឈ្មោះ', render: (r) => <span><Dot on={r.online} />{r.name}</span>, val: (r) => r.name }, { key: 'username', label: 'គណនី' }, { key: 'account', label: 'ហាង' }, { key: 'role', label: 'តួនាទី', val: (r) => ROLE_KH[r.role] }, { key: 'branches', label: 'សាខា' },
    { key: 'email', label: 'Email', render: (r) => <span>{r.email}{r.email && (r.email_verified ? ' ✔' : ' ?')}</span>, val: (r) => r.email }, { key: 'twofa', label: '2FA', val: (r) => (r.twofa ? 'បើក' : '-') },
    { key: 'last_ip', label: 'IP' }, { key: 'last_geo', label: 'ទីតាំង' }, { key: 'last_browser', label: 'Browser' }, { key: 'last_os', label: 'OS' }, { key: 'last_device', label: 'Device' },
    { key: 'last_seen', label: 'ប្រើចុងក្រោយ', val: (r) => (r.last_seen ? ago(r.last_seen) : '-') },
    { key: 'login_count', label: 'ចូល (ដង)', total: true, fmt: '#,##0' }, { key: 'last_login', label: 'ចូលចុងក្រោយ', val: (r) => dt(r.last_login) },
    { key: 'status', label: 'ស្ថានភាព', val: (r) => (r.status === 'active' ? 'សកម្ម' : 'ផ្អាក'), render: (r) => <Tag s={r.status === 'active' ? 'active' : 'suspended'}>{r.status === 'active' ? 'សកម្ម' : 'ផ្អាក'}</Tag> },
  ];
  const bcols: Col<any>[] = [
    { key: 'id', label: 'ID', fmt: '#,##0' }, { key: 'shop', label: 'ហាង' }, { key: 'name', label: 'សាខា', render: (r) => <span>{r.name} {r.is_main && <span className="tag pri">មេ</span>}</span>, val: (r) => r.name }, { key: 'code', label: 'កូដ' }, { key: 'address', label: 'អាសយដ្ឋាន' }, { key: 'phone', label: 'ទូរស័ព្ទ' },
    { key: 'users', label: 'អ្នកប្រើ', total: true, fmt: '#,##0' }, { key: 'invoices', label: 'វិក្កយបត្រ', total: true, fmt: '#,##0' }, { key: 'sales', label: 'ការលក់ ($)', total: true }, { key: 'created_at', label: 'បង្កើត', val: (r) => dt(r.created_at) },
    { key: 'status', label: 'ស្ថានភាព', val: (r) => (r.status === 'active' ? 'សកម្ម' : 'ផ្អាក'), render: (r) => <Tag s={r.status === 'active' ? 'active' : 'suspended'}>{r.status === 'active' ? 'សកម្ម' : 'ផ្អាក'}</Tag> },
  ];
  const lcols: Col<any>[] = [
    { key: 'created_at', label: 'ពេលវេលា', val: (r) => dt(r.created_at) }, { key: 'event', label: 'ប្រភេទ', val: (r) => EV[r.event]?.[0] || r.event, render: (r) => <span className={'tag ' + (EV[r.event]?.[1] || '')}>{EV[r.event]?.[0] || r.event}</span> },
    { key: 'username', label: 'គណនី' }, { key: 'shop', label: 'ហាង' }, { key: 'ip', label: 'IP' }, { key: 'geo', label: 'ទីតាំង' }, { key: 'browser', label: 'Browser' }, { key: 'os', label: 'OS' }, { key: 'device', label: 'Device' }, { key: 'reason', label: 'មូលហេតុ' },
  ];
  const actcols: Col<any>[] = [
    { key: 'created_at', label: 'ពេលវេលា', val: (r) => dt(r.created_at) }, { key: 'shop', label: 'ហាង' }, { key: 'username', label: 'អ្នកធ្វើ', val: (r) => `${r.user_name || ''} (${r.username})` }, { key: 'role', label: 'តួនាទី', val: (r) => ROLE_KH[r.role] || r.role },
    { key: 'label', label: 'សកម្មភាព', render: (r) => <b>{r.label}</b>, val: (r) => r.label }, { key: 'detail', label: 'លម្អិត' }, { key: 'ip', label: 'IP' }, { key: 'geo', label: 'ទីតាំង' }, { key: 'browser', label: 'Browser' }, { key: 'os', label: 'OS' }, { key: 'device', label: 'Device' },
  ];
  const t = d?.tot;
  const [demoMsg, setDemoMsg] = useState<any>(null);
  const mkDemo = async () => { const r = await run(async () => { const a = await api<any>('admin/demo/create', { body: { only: 0 } }); const b = await api<any>('admin/demo/create', { body: { only: 1 } }); return { password: a.password, results: [...a.results, ...b.results] }; }); if (r) { setDemoMsg(r); } load(true); };
  const rmDemo = async () => { if (!confirmKh('លុបហាងគម្រូទាំងអស់ (និងអ្នកប្រើ ទំនិញ ការលក់របស់ពួកគេ)? ហាងពិតមិនត្រូវបានប៉ះពាល់ទេ')) return; const r = await run(() => api<any>('admin/demo/delete', { body: {} }), 'បានលុបហាងគម្រូ'); if (r) { setDemoMsg(null); load(true); } };
  useEffect(() => { api<any>('me').then((r) => r.user && setProf((p) => ({ ...p, name: r.user.name, username: r.user.username }))).catch(() => {}); }, []);
  const logout = async () => { await api('auth/logout', { body: {} }); location.href = '/login'; };
  const toggleUser = async (r: any) => { const to = r.status === 'active' ? 'suspended' : 'active'; if (to === 'suspended' && !confirmKh(`ផ្អាកគណនី "${r.username}"? គាត់នឹងចូលមិនបាន`)) return; if (await run(() => api(`admin/users/${r.id}/status`, { method: 'PUT', body: { status: to } }), to === 'active' ? 'បានបើកគណនី' : 'បានផ្អាកគណនី')) load(true); };
  const openHist = async (r: any) => { setHist({ u: r, loading: true }); try { const h = await api<any>(`admin/users/${r.id}/history`, { fresh: true }); setHist({ u: r, ...h }); } catch { setHist(null); } };
  const sel = (v: string, f: (x: string) => void, opts: [string, string][]) => <select style={{ width: 'auto' }} value={v} onChange={(x) => f(x.target.value)}>{opts.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>;
  const DAYS: [string, string][] = [['1', '១ ថ្ងៃ'], ['7', '៧ ថ្ងៃ'], ['30', '៣០ ថ្ងៃ'], ['120', '១២០ ថ្ងៃ']];
  const TABS: [string, string][] = [['ov', '📊 ទិដ្ឋភាពទូទៅ'], ['acc', `🏪 ហាង${d ? ' (' + d.accounts.length + ')' : ''}`], ['usr', `👥 អ្នកប្រើ${d ? ' (' + users.length + ')' : ''}`], ['br', '🏬 សាខា'], ['lg', '🔐 ប្រវត្តិចូល'], ['ac', '📝 សកម្មភាព']];
  return (
    <div className="content" style={{ margin: '0 auto' }}>
      <div className="row" style={{ marginBottom: 14 }}><div className="brand" style={{ padding: 0 }}><div className="logo">👑</div><div><b>Super Admin</b><span className="mut" style={{ fontSize: 12 }}>តាមដាន និងគ្រប់គ្រងអ្នកប្រើប្រាស់ប្រព័ន្ធ</span></div></div><span className="sp" />
        <button className="btn" onClick={() => load(true)}>🔄 ផ្ទុកឡើងវិញ</button>
        <button className="btn" disabled={busy} onClick={mkDemo}>🧪 {busy ? 'កំពុងបង្កើត...' : 'បង្កើតហាងគម្រូ'}</button>
        {d?.accounts.some((a: any) => a.is_demo) && <button className="btn danger" disabled={busy} onClick={rmDemo}>🗑 លុបហាងគម្រូទាំងអស់</button>}
        <button className="btn" onClick={() => setShowMe(true)}>👤 គណនីខ្ញុំ</button><button className="btn" onClick={logout}>🚪 ចាកចេញ</button></div>
      {demoMsg && <div className="card" style={{ marginBottom: 12, background: '#f0fdf4' }}><b>បានបង្កើតហាងគម្រូ</b> — ពាក្យសម្ងាត់ទាំងអស់: <b>{demoMsg.password}</b><br />
        ម្ចាស់ហាង: <b>demo1_owner</b> (១ សាខា) · <b>demo2_owner</b> (៣ សាខា) · អ្នកលក់: demo1_seller1, demo2_seller1 ... · ម្ចាស់សាខា: demo2_mgr_sr, demo2_mgr_btb · អ្នកមើល: demo2_viewer
        {demoMsg.results.some((r: any) => r.skipped) && <div className="mut">(ហាងខ្លះមានរួចហើយ ត្រូវបានរំលង)</div>}</div>}
      {!d ? <div className="grid g4">{[0, 1, 2, 3].map((i) => <div key={i} className="stat" style={{ height: 78, opacity: 0.5 }} />)}</div> : <>
        <div className="grid g4" style={{ marginBottom: 14 }}>
          <Stat l="ហាង (គណនីធំ)" v={t.accounts} s={`សកម្ម ${t.active_accounts} · ថ្មី ៣០ថ្ងៃ ${t.new30}`} />
          <Stat l="អ្នកប្រើប្រាស់សរុប" v={t.users} s={d.roles.map((r: any) => `${ROLE_KH[r.role]} ${r.n}`).join(' · ')} c="#0284c7" />
          <Stat l="🟢 កំពុង online (៥ នាទី)" v={t.online} s={`ចូល ១ ថ្ងៃ ${t.active1} · ៧ ថ្ងៃ ${t.active7}`} c="#16a34a" />
          <Stat l="សាខា · ទំនិញ · វិក្កយបត្រ" v={`${t.branches} · ${t.products} · ${t.invoices}`} s={`ការលក់សរុប $${n2(t.sales_total)}`} c="#d97706" />
        </div>
        <div className="card" style={{ marginBottom: 14, padding: '8px 14px' }}><div className="row" style={{ fontSize: 13 }}><b>សេវាផ្ញើសារ:</b>
          {([['email', '📧 Email (SMTP)'], ['telegram', '✈️ Telegram'], ['sms', '📱 SMS'], ['cron', '⏱ Auto-backup (CRON_SECRET)']] as [string, string][]).map(([k, l]) => <span key={k} className={'tag ' + (d.services?.[k] ? 'ok' : 'warn')}>{l}: {d.services?.[k] ? 'បើក' : 'មិនទាន់កំណត់'}</span>)}</div></div>
        <div className="card">
          <div className="tabs">{TABS.map(([k, l]) => <div key={k} className={'tab ' + (tab === k ? 'on' : '')} onClick={() => setTab(k)}>{l}</div>)}</div>
          {tab === 'ov' && <>
            <div className="grid g4" style={{ marginBottom: 14 }}>
              <Stat l="ចូលជោគជ័យ (២៤ម៉ោង)" v={t.logins1} c="#16a34a" /><Stat l="ចូលមិនបាន (២៤ម៉ោង)" v={t.fails1} s={t.fails1 > 10 ? '⚠ ច្រើនខុសប្រក្រតី' : 'ធម្មតា'} c={t.fails1 > 10 ? '#dc2626' : '#94a3b8'} />
              <Stat l="សកម្មភាព (២៤ម៉ោង)" v={t.acts1} c="#7c3aed" /><Stat l="អ្នកប្រើសកម្ម/សរុប" v={`${t.active_users} / ${t.users}`} c="#0891b2" />
            </div>
            <div className="grid g2" style={{ marginBottom: 14 }}>
              <div className="card"><b>ចូលប្រើ · ចូលមិនបាន (៣០ ថ្ងៃ)</b><Bars data={d.series} series={[{ k: 'logins', c: '#22c55e', l: 'ចូលជោគជ័យ' }, { k: 'fails', c: '#ef4444', l: 'ចូលមិនបាន' }]} /></div>
              <div className="card"><b>ហាង · អ្នកប្រើថ្មី · សកម្មភាព (៣០ ថ្ងៃ)</b><Bars data={d.series} series={[{ k: 'shops', c: '#7c3aed', l: 'ហាងថ្មី' }, { k: 'users', c: '#0ea5e9', l: 'អ្នកប្រើថ្មី' }, { k: 'acts', c: '#f59e0b', l: 'សកម្មភាព' }]} /></div>
            </div>
            <div className="grid g2">
              <div><b>🟢 កំពុង online ({d.online.length})</b>
                <div className="tbl-wrap" style={{ marginTop: 6 }}><table className="t"><thead><tr><th>អ្នកប្រើ</th><th>ហាង</th><th>IP / ទីតាំង</th><th>Browser · OS</th><th>Device</th><th>ពេល</th></tr></thead>
                  <tbody>{d.online.length ? d.online.map((u: any) => <tr key={u.id}><td><b>{u.name}</b><div className="mut" style={{ fontSize: 11 }}>{u.username} · {ROLE_KH[u.role]}</div></td><td>{u.shop}</td><td>{u.last_ip}<div className="mut" style={{ fontSize: 11 }}>{u.last_geo}</div></td><td>{u.last_browser}<div className="mut" style={{ fontSize: 11 }}>{u.last_os}</div></td><td>{u.last_device}</td><td>{ago(u.last_seen)}</td></tr>) : <tr><td colSpan={6} className="mut" style={{ textAlign: 'center', padding: 16 }}>គ្មាននរណា online ទេ</td></tr>}</tbody></table></div></div>
              <div><b>📝 សកម្មភាពថ្មីៗ</b>
                <div className="tbl-wrap" style={{ marginTop: 6 }}><table className="t"><thead><tr><th>ពេល</th><th>អ្នកធ្វើ</th><th>សកម្មភាព</th><th>IP</th></tr></thead>
                  <tbody>{d.recent.length ? d.recent.map((r: any) => <tr key={r.id}><td style={{ whiteSpace: 'nowrap' }}>{ago(r.created_at)}</td><td>{r.user_name || r.username}<div className="mut" style={{ fontSize: 11 }}>{r.shop}</div></td><td><b>{r.label}</b><div className="mut" style={{ fontSize: 11 }}>{r.detail}</div></td><td>{r.ip}<div className="mut" style={{ fontSize: 11 }}>{r.browser}</div></td></tr>) : <tr><td colSpan={4} className="mut" style={{ textAlign: 'center', padding: 16 }}>មិនទាន់មានសកម្មភាព</td></tr>}</tbody></table></div>
                <a className="mut" style={{ cursor: 'pointer', fontSize: 13 }} onClick={() => setTab('ac')}>មើលទាំងអស់ →</a></div>
            </div></>}
          {tab === 'acc' && <DataTable title="ហាងទាំងអស់" cols={acols} rows={d.accounts} rowKey={(r) => r.id} actions={(r) => <div style={{ display: "flex", gap: 4, flexWrap: "nowrap" }}><button className="btn sm" onClick={() => setE({ ...r })}>គ្រប់គ្រង</button><button className="btn sm" onClick={() => { setAf({ account: String(r.id), days: '30', q: '' }); setTab('ac'); }}>សកម្មភាព</button></div>} />}
          {tab === 'usr' && <DataTable title="អ្នកប្រើទាំងអស់" cols={ucols} rows={users} rowKey={(r) => r.id} actions={(r) => <div style={{ display: "flex", gap: 4, flexWrap: "nowrap" }}><button className="btn sm" onClick={() => openHist(r)}>ប្រវត្តិ</button><button className={'btn sm' + (r.status === 'active' ? ' danger' : '')} onClick={() => toggleUser(r)}>{r.status === 'active' ? 'ផ្អាក' : 'បើក'}</button><button className="btn sm" onClick={() => setPw({ id: r.id, name: r.name, password: '' })}>ពាក្យសម្ងាត់</button>{r.twofa && <button className="btn sm" title="បិទ 2FA (ករណីភ្លេច/បាត់ទូរស័ព្ទ)" onClick={async () => { if (confirmKh(`បិទ 2FA របស់ ${r.username}?`) && await run(() => api(`admin/users/${r.id}/twofa-off`, { method: 'PUT', body: {} }), 'បានបិទ 2FA')) load(true); }}>បិទ 2FA</button>}</div>} />}
          {tab === 'br' && <DataTable title="សាខាទាំងអស់" cols={bcols} rows={branches} rowKey={(r) => r.id} />}
          {tab === 'lg' && <DataTable title="ប្រវត្តិចូល/ចាកចេញ" loading={loading} cols={lcols} rows={logs} rowKey={(r) => r.id} toolbar={<div className="row">
            {sel(lf.event, (v) => setLf({ ...lf, event: v }), [['', 'ទាំងអស់'], ['login', 'ចូលជោគជ័យ'], ['fail', 'ចូលមិនបាន'], ['logout', 'ចាកចេញ'], ['register', 'ចុះឈ្មោះថ្មី'], ['twofa', 'ស្នើកូដ 2FA']])}{sel(lf.days, (v) => setLf({ ...lf, days: v }), DAYS)}</div>} />}
          {tab === 'ac' && <DataTable title="សកម្មភាពអ្នកប្រើ (បង្កើតហាង សាខា ការលក់ ...)" loading={loading} cols={actcols} rows={acts} rowKey={(r) => r.id} toolbar={<div className="row">
            {sel(af.account, (v) => setAf({ ...af, account: v }), [['', 'គ្រប់ហាង'], ...d.accounts.map((a: any) => [String(a.id), a.name] as [string, string])])}{sel(af.days, (v) => setAf({ ...af, days: v }), DAYS)}</div>} />}
        </div>
      </>}
      {hist && <Modal title={`ប្រវត្តិ: ${hist.u.name} (${hist.u.username})`} onClose={() => setHist(null)}>
        <div className="mut" style={{ marginBottom: 8 }}>IP: <b>{hist.u.last_ip || '-'}</b> · {hist.u.last_geo || '-'} · {dev({ browser: hist.u.last_browser, os: hist.u.last_os })} · {hist.u.last_device || '-'}</div>
        {hist.loading ? <div className="empty">កំពុងផ្ទុក...</div> : <>
          <b>ចូល/ចាកចេញ ចុងក្រោយ</b><div className="tbl-wrap" style={{ margin: '6px 0 12px', maxHeight: 220, overflow: 'auto' }}><table className="t"><tbody>{hist.logins.map((l: any) => <tr key={l.id}><td>{dt(l.created_at)}</td><td><span className={'tag ' + (EV[l.event]?.[1] || '')}>{EV[l.event]?.[0] || l.event}</span></td><td>{l.ip}</td><td>{dev(l)}</td><td>{l.device}</td></tr>)}</tbody></table></div>
          <b>សកម្មភាពចុងក្រោយ</b><div className="tbl-wrap" style={{ marginTop: 6, maxHeight: 240, overflow: 'auto' }}><table className="t"><tbody>{hist.acts.length ? hist.acts.map((l: any) => <tr key={l.id}><td>{dt(l.created_at)}</td><td><b>{l.label}</b></td><td className="mut">{l.detail}</td><td>{l.ip}</td></tr>) : <tr><td className="mut">គ្មាន</td></tr>}</tbody></table></div></>}
      </Modal>}
      {e && <Modal title={'គ្រប់គ្រងហាង: ' + e.name} onClose={() => setE(null)} foot={<>
        <button className="btn danger" disabled={busy} onClick={async () => { if (confirmKh(`លុបហាង "${e.name}" និងទិន្នន័យទាំងអស់? មិនអាចត្រឡប់វិញ!`) && await run(() => api('admin/accounts/' + e.id + '?confirm=DELETE', { method: 'DELETE' }), 'បានលុប')) { setE(null); load(true); } }}>លុបហាង</button>
        <button className="btn" onClick={() => setE(null)}>បោះបង់</button>
        <button className="btn pri" disabled={busy} onClick={async () => { if (await run(() => api('admin/accounts/' + e.id, { method: 'PUT', body: e }), 'បានរក្សាទុក')) { setE(null); load(true); } }}>រក្សាទុក</button></>}>
        <div className="grid g2"><Field label="ឈ្មោះហាង"><input value={e.name} onChange={(x) => setE({ ...e, name: x.target.value })} /></Field>
          <Field label="ស្ថានភាព"><select value={e.status} onChange={(x) => setE({ ...e, status: x.target.value })}><option value="active">សកម្ម</option><option value="suspended">ផ្អាក (មិនអាចចូលបាន)</option></select></Field>
          <Field label="គម្រោង (Plan)"><input value={e.plan} onChange={(x) => setE({ ...e, plan: x.target.value })} /></Field>
          <Field label="កំណត់ចំណាំ"><input value={e.note} onChange={(x) => setE({ ...e, note: x.target.value })} /></Field></div></Modal>}
      {pw && <Modal title={'កំណត់ពាក្យសម្ងាត់ថ្មី: ' + pw.name} onClose={() => setPw(null)} foot={<><button className="btn" onClick={() => setPw(null)}>បោះបង់</button><button className="btn pri" disabled={busy} onClick={async () => { if (await run(() => api(`admin/users/${pw.id}/password`, { method: 'PUT', body: { password: pw.password } }), 'បានប្តូរ')) setPw(null); }}>រក្សាទុក</button></>}>
        <Field label="ពាក្យសម្ងាត់ថ្មី (យ៉ាងតិច ៦ តួ)"><input value={pw.password} onChange={(x) => setPw({ ...pw, password: x.target.value })} /></Field></Modal>}
      {showMe && <Modal title="👤 គណនី Super Admin របស់ខ្ញុំ" size="lg" onClose={() => setShowMe(false)}>
        <div className="card" style={{ marginBottom: 12 }}><h3>ឈ្មោះ & ឈ្មោះគណនី</h3>
          <div className="grid g2"><Field label="ឈ្មោះបង្ហាញ"><input value={prof.name} onChange={(x) => setProf({ ...prof, name: x.target.value })} /></Field>
            <Field label="ឈ្មោះគណនី (ចូលប្រើ)"><input value={prof.username} onChange={(x) => setProf({ ...prof, username: x.target.value })} /></Field>
            <Field label="ពាក្យសម្ងាត់បច្ចុប្បន្ន (ចាំបាច់ពេលប្តូរឈ្មោះគណនី)" span={2}><input type="password" value={prof.password} onChange={(x) => setProf({ ...prof, password: x.target.value })} /></Field></div>
          <button className="btn pri" style={{ marginTop: 8 }} disabled={busy} onClick={async () => { if (await run(() => api('admin/me', { method: 'PUT', body: prof }), 'បានរក្សាទុក — ចូលលើកក្រោយប្រើឈ្មោះថ្មី')) setProf({ ...prof, password: '' }); }}>រក្សាទុក</button></div>
        <AccountPanels base="admin/" hideDisplay />
      </Modal>}
    </div>
  );
}

export default function Page() {
  return <ToastProvider><Admin /></ToastProvider>;
}
