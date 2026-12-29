'use client';
import { useCallback, useEffect, useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { Col, DataTable } from '@/components/DataTable';
import { Field, Modal, Tag, confirmKh, useAction } from '@/components/ui';
import { api, fdate, ROLE_KH } from '@/lib/client';

const dtm = (v: any) => (v ? new Date(v).toLocaleString('en-GB', { timeZone: 'Asia/Phnom_Penh', hour12: false }).slice(0, 17) : '-');
const ago = (v: any) => { if (!v) return '-'; const s = Math.max(0, (Date.now() - new Date(v).getTime()) / 1000); if (s < 90) return 'ឥឡូវនេះ'; if (s < 3600) return Math.round(s / 60) + ' នាទីមុន'; if (s < 86400) return Math.round(s / 3600) + ' ម៉ោងមុន'; return Math.round(s / 86400) + ' ថ្ងៃមុន'; };

export default function Team() {
  const app = useApp();
  const { run, busy } = useAction();
  const [users, setUsers] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [u, setU] = useState<any>(null);
  const [b, setB] = useState<any>(null);
  const [live, setLive] = useState<any[]>([]);
  const [hist, setHist] = useState<{ acts: any[]; logins: any[] }>({ acts: [], logins: [] });
  const [hf, setHf] = useState({ days: '7', user: '' });
  const [tab, setTab] = useState('staff');
  useEffect(() => { if (!app.isOwner) return; const f = () => api<any[]>('team/online', { fresh: true }).then(setLive).catch(() => {}); f(); const t = setInterval(() => document.visibilityState === 'visible' && f(), 30000); return () => clearInterval(t); }, [app.isOwner]);
  useEffect(() => { if (app.isOwner && tab === 'act') api<any>('team/activity', { qs: hf, fresh: true }).then(setHist).catch(() => {}); }, [tab, hf, app.isOwner]);
  const load = useCallback(async () => { try { const [x, y] = await Promise.all([api<any[]>('users'), api<any[]>('branches')]); setUsers(x); setBranches(y); } catch {} }, []);
  useEffect(() => { load(); }, [load]);
  const bn = (id: number) => branches.find((x) => x.id === id)?.name || id;
  const roles = app.isOwner ? ['owner', 'manager', 'seller', 'viewer'] : ['seller', 'viewer'];
  const saveU = async () => {
    const body = { ...u, branch_ids: u.role === 'owner' ? branches.map((x) => x.id) : u.branch_ids };
    if (await run(() => api(u.id ? 'users/' + u.id : 'users', { method: u.id ? 'PUT' : 'POST', body }), 'បានរក្សាទុក')) { setU(null); load(); app.reload(); }
  };
  const saveB = async () => { if (await run(() => api(b.id ? 'branches/' + b.id : 'branches', { method: b.id ? 'PUT' : 'POST', body: b }), 'បានរក្សាទុក')) { setB(null); load(); app.reload(); } };
  const ucols: Col<any>[] = [
    { key: 'name', label: 'ឈ្មោះ' }, { key: 'username', label: 'គណនី' }, { key: 'phone', label: 'ទូរស័ព្ទ' },
    { key: 'role', label: 'តួនាទី', val: (r) => ROLE_KH[r.role] },
    { key: 'branch_ids', label: 'សាខា', val: (r) => (r.role === 'owner' ? 'ទាំងអស់' : (r.branch_ids as number[]).map(bn).join(', ')) },
    { key: 'last_login', label: 'ចូលចុងក្រោយ', val: (r) => (r.last_login ? String(r.last_login).slice(0, 16).replace('T', ' ') : '-') },
    { key: 'status', label: 'ស្ថានភាព', val: (r) => (r.status === 'active' ? 'សកម្ម' : 'ផ្អាក'), render: (r) => <Tag s={r.status}>{r.status === 'active' ? 'សកម្ម' : 'ផ្អាក'}</Tag> },
  ];
  const bcols: Col<any>[] = [{ key: 'code', label: 'កូដ' }, { key: 'name', label: 'ឈ្មោះសាខា', render: (r) => <span>{r.name} {r.is_main && <Tag s="active">មេ</Tag>}</span>, val: (r) => r.name }, { key: 'address', label: 'អាសយដ្ឋាន' }, { key: 'phone', label: 'ទូរស័ព្ទ' }, { key: 'status', label: 'ស្ថានភាព', val: (r) => (r.status === 'active' ? 'សកម្ម' : 'ផ្អាក') }];
  const liveCols: Col<any>[] = [
    { key: 'name', label: 'ឈ្មោះ', render: (r) => <span><span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 99, marginRight: 6, background: r.online ? '#22c55e' : '#cbd5e1', boxShadow: r.online ? '0 0 0 3px #dcfce7' : 'none' }} />{r.name}</span>, val: (r) => r.name },
    { key: 'username', label: 'គណនី' }, { key: 'role', label: 'តួនាទី', val: (r) => ROLE_KH[r.role] },
    { key: 'last_seen', label: 'ប្រើចុងក្រោយ', val: (r) => (r.online ? '🟢 កំពុងប្រើ' : ago(r.last_seen)) },
    { key: 'last_ip', label: 'IP' }, { key: 'last_geo', label: 'ទីតាំង' }, { key: 'last_browser', label: 'Browser' }, { key: 'last_os', label: 'OS' }, { key: 'last_device', label: 'Device' },
    { key: 'login_count', label: 'ចូល (ដង)', fmt: '#,##0' }, { key: 'status', label: 'ស្ថានភាព', val: (r) => (r.status === 'active' ? 'សកម្ម' : 'ផ្អាក'), render: (r) => <Tag s={r.status}>{r.status === 'active' ? 'សកម្ម' : 'ផ្អាក'}</Tag> },
  ];
  const actCols: Col<any>[] = [
    { key: 'created_at', label: 'ពេលវេលា', val: (r) => dtm(r.created_at) }, { key: 'user_name', label: 'អ្នកធ្វើ', val: (r) => `${r.user_name} (${r.username})` }, { key: 'label', label: 'សកម្មភាព', render: (r) => <b>{r.label}</b>, val: (r) => r.label },
    { key: 'detail', label: 'លម្អិត' }, { key: 'ip', label: 'IP' }, { key: 'browser', label: 'Browser' }, { key: 'device', label: 'Device' },
  ];
  const logCols: Col<any>[] = [
    { key: 'created_at', label: 'ពេលវេលា', val: (r) => dtm(r.created_at) }, { key: 'username', label: 'គណនី' },
    { key: 'event', label: 'ប្រភេទ', val: (r) => ({ login: 'ចូល', fail: 'ចូលមិនបាន', logout: 'ចាកចេញ', register: 'ចុះឈ្មោះ', twofa: 'ស្នើកូដ 2FA' } as any)[r.event] || r.event, render: (r) => <span className={'tag ' + (r.event === 'fail' ? 'err' : r.event === 'login' ? 'ok' : 'info')}>{({ login: 'ចូល', fail: 'ចូលមិនបាន', logout: 'ចាកចេញ', register: 'ចុះឈ្មោះ', twofa: 'ស្នើកូដ 2FA' } as any)[r.event] || r.event}</span> },
    { key: 'ip', label: 'IP' }, { key: 'geo', label: 'ទីតាំង' }, { key: 'browser', label: 'Browser' }, { key: 'os', label: 'OS' }, { key: 'device', label: 'Device' }, { key: 'reason', label: 'មូលហេតុ' },
  ];
  return (
    <div className="grid">
      {app.isOwner && <div className="tabs" style={{ marginBottom: 0 }}>{[['staff', '👥 សាខា & បុគ្គលិក'], ['live', `🟢 កំពុងប្រើ (${live.filter((x) => x.online).length})`], ['act', '📝 សកម្មភាព & ប្រវត្តិចូល']].map(([k, l]) => <div key={k} className={'tab ' + (tab === k ? 'on' : '')} onClick={() => setTab(k)}>{l}</div>)}</div>}
      {app.isOwner && tab === 'live' && <div className="card"><DataTable title="អ្នកប្រើក្នុងហាងរបស់អ្នក" sub="🟢 = មានសកម្មភាពក្នុង ៥ នាទីចុងក្រោយ" cols={liveCols} rows={live} rowKey={(r) => r.id} /></div>}
      {app.isOwner && tab === 'act' && <div className="grid">
        <div className="row"><select style={{ width: 'auto' }} value={hf.user} onChange={(e) => setHf({ ...hf, user: e.target.value })}><option value="">គ្រប់គណនី</option>{live.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.username})</option>)}</select>
          <select style={{ width: 'auto' }} value={hf.days} onChange={(e) => setHf({ ...hf, days: e.target.value })}><option value="1">១ ថ្ងៃ</option><option value="7">៧ ថ្ងៃ</option><option value="30">៣០ ថ្ងៃ</option><option value="90">៩០ ថ្ងៃ</option></select></div>
        <div className="card"><DataTable title="សកម្មភាពបុគ្គលិក (កែ លក់ អនុម័ត ...)" cols={actCols} rows={hist.acts} rowKey={(r) => r.id} /></div>
        <div className="card"><DataTable title="ប្រវត្តិចូល/ចាកចេញ" cols={logCols} rows={hist.logins} rowKey={(r) => r.id} /></div></div>}
      {(!app.isOwner || tab === 'staff') && <>
      {app.isOwner && <div className="card"><h3>🏢 សាខា</h3>
        <DataTable title="សាខា" cols={bcols} rows={branches} rowKey={(r) => r.id} noSearch toolbar={<button className="btn pri" onClick={() => setB({ name: '', code: '', address: '', phone: '', status: 'active' })}>＋ សាខាថ្មី</button>}
          actions={(r) => <><button className="btn sm" onClick={() => setB(r)}>កែ</button>{!r.is_main && <> <button className="btn sm danger" onClick={async () => { if (confirmKh(`លុបសាខា ${r.name}?`)) { await run(() => api('branches/' + r.id, { method: 'DELETE' }), 'បានលុប'); load(); app.reload(); } }}>លុប</button></>}</>} /></div>}
      <div className="card"><h3>👥 បុគ្គលិក / អ្នកប្រើប្រាស់</h3>
        <DataTable title="បុគ្គលិក" cols={ucols} rows={users} rowKey={(r) => r.id} toolbar={<button className="btn pri" onClick={() => setU({ name: '', username: '', password: '', phone: '', role: 'seller', branch_ids: app.branch !== 'all' ? [Number(app.branch)] : [], status: 'active' })}>＋ អ្នកប្រើថ្មី</button>}
          actions={(r) => (r.id === app.user.id || (!app.isOwner && ['owner', 'manager'].includes(r.role))) ? <span className="mut">-</span> : <><button className="btn sm" onClick={() => setU({ ...r, password: '' })}>កែ</button>{app.isOwner && <> <button className="btn sm danger" onClick={async () => { if (confirmKh(`លុប ${r.name}?`)) { await run(() => api('users/' + r.id, { method: 'DELETE' }), 'បានលុប'); load(); } }}>លុប</button></>}</>} />
        <div className="mut" style={{ marginTop: 8, fontSize: 12.5 }}>
          <b>ម្ចាស់ហាង</b>: ធ្វើបានគ្រប់យ៉ាង · <b>ម្ចាស់សាខា</b>: អនុម័ត, ទិញចូល, ស្ដុក, របាយការណ៍ក្នុងសាខារបស់ខ្លួន · <b>អ្នកលក់</b>: លក់ (រង់ចាំអនុម័ត), មើលអតិថិជន/ជំពាក់របស់ខ្លួន · <b>អ្នកមើល</b>: មើលបានតែប៉ុណ្ណោះ</div></div>
      </>}
      {u && <Modal title={u.id ? 'កែអ្នកប្រើ' : 'អ្នកប្រើថ្មី'} onClose={() => setU(null)} foot={<><button className="btn" onClick={() => setU(null)}>បោះបង់</button><button className="btn pri" disabled={busy} onClick={saveU}>រក្សាទុក</button></>}>
        <div className="grid g2">
          <Field label="ឈ្មោះ" req><input value={u.name} onChange={(e) => setU({ ...u, name: e.target.value })} /></Field>
          <Field label="ទូរស័ព្ទ"><input value={u.phone} onChange={(e) => setU({ ...u, phone: e.target.value })} /></Field>
          <Field label="ឈ្មោះគណនី (ចូលប្រើ)" req><input value={u.username} disabled={!!u.id} onChange={(e) => setU({ ...u, username: e.target.value })} /></Field>
          <Field label={u.id ? 'ពាក្យសម្ងាត់ថ្មី (ទុកទទេបើមិនប្តូរ)' : 'ពាក្យសម្ងាត់'} req={!u.id}><input type="text" value={u.password} onChange={(e) => setU({ ...u, password: e.target.value })} /></Field>
          <Field label="តួនាទី"><select value={u.role} onChange={(e) => setU({ ...u, role: e.target.value })}>{roles.map((r) => <option key={r} value={r}>{ROLE_KH[r]}</option>)}</select></Field>
          {u.id && <Field label="ស្ថានភាព"><select value={u.status} onChange={(e) => setU({ ...u, status: e.target.value })}><option value="active">សកម្ម</option><option value="inactive">ផ្អាក</option></select></Field>}
          {u.role !== 'owner' && <Field label="សាខាដែលអាចចូលប្រើ" span={2}><div className="row">{branches.filter((x) => x.status === 'active' && (app.isOwner || app.branches.some((y) => y.id === x.id))).map((x) => <label key={x.id} className="row" style={{ gap: 4 }}><input type="checkbox" checked={u.branch_ids.includes(x.id)} onChange={(e) => setU({ ...u, branch_ids: e.target.checked ? [...u.branch_ids, x.id] : u.branch_ids.filter((i: number) => i !== x.id) })} />{x.name}</label>)}</div></Field>}
        </div></Modal>}
      {b && <Modal title={b.id ? 'កែសាខា' : 'សាខាថ្មី'} onClose={() => setB(null)} foot={<><button className="btn" onClick={() => setB(null)}>បោះបង់</button><button className="btn pri" disabled={busy} onClick={saveB}>រក្សាទុក</button></>}>
        <div className="grid g2"><Field label="ឈ្មោះសាខា" req><input value={b.name} onChange={(e) => setB({ ...b, name: e.target.value })} /></Field><Field label="កូដ"><input value={b.code} onChange={(e) => setB({ ...b, code: e.target.value })} /></Field>
          <Field label="អាសយដ្ឋាន" span={2}><input value={b.address} onChange={(e) => setB({ ...b, address: e.target.value })} /></Field><Field label="ទូរស័ព្ទ"><input value={b.phone} onChange={(e) => setB({ ...b, phone: e.target.value })} /></Field>
          {b.id && <Field label="ស្ថានភាព"><select value={b.status} onChange={(e) => setB({ ...b, status: e.target.value })}><option value="active">សកម្ម</option><option value="inactive">ផ្អាក</option></select></Field>}</div></Modal>}
    </div>
  );
}
