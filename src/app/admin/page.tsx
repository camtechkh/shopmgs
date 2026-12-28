'use client';
import { useCallback, useEffect, useState } from 'react';
import { Col, DataTable } from '@/components/DataTable';
import { Field, Modal, Tag, ToastProvider, confirmKh, useAction } from '@/components/ui';
import { api, fdate, n2, ROLE_KH } from '@/lib/client';

function Stat({ l, v, s, c }: { l: string; v: any; s?: string; c?: string }) {
  return <div className="stat" style={{ ['--c' as any]: c }}><div className="l">{l}</div><div className="v">{v}</div>{s && <div className="s">{s}</div>}</div>;
}
const dt = (v: any) => (v ? String(v).slice(0, 16).replace('T', ' ') : '-');

function Admin() {
  const { run, busy } = useAction();
  const [d, setD] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [tab, setTab] = useState('acc');
  const [e, setE] = useState<any>(null);
  const [pw, setPw] = useState<any>(null);
  const [me, setMe] = useState({ old: '', next: '' });
  const [showMe, setShowMe] = useState(false);
  const load = useCallback(async () => { try { setD(await api('admin/overview')); setUsers(await api('admin/users')); } catch (x: any) { if (x.status === 403) location.href = '/dashboard'; } }, []);
  useEffect(() => { load(); }, [load]);
  const acols: Col<any>[] = [
    { key: 'id', label: 'ID', fmt: '#,##0' }, { key: 'name', label: 'ឈ្មោះហាង', render: (r) => <span>{r.name} {r.is_demo && <span className="tag info">គម្រូ</span>}</span>, val: (r) => r.name }, { key: 'slug', label: 'តំណ', render: (r) => <a href={'/s/' + r.slug} target="_blank">/s/{r.slug}</a> }, { key: 'owner', label: 'ម្ចាស់' },
    { key: 'users', label: 'អ្នកប្រើ', total: true, fmt: '#,##0' }, { key: 'branches', label: 'សាខា', total: true, fmt: '#,##0' }, { key: 'invoices', label: 'វិក្កយបត្រ', total: true, fmt: '#,##0' }, { key: 'sales', label: 'ការលក់ ($)', total: true },
    { key: 'last_login', label: 'ប្រើចុងក្រោយ', val: (r) => dt(r.last_login) }, { key: 'created_at', label: 'បង្កើត', val: (r) => fdate(String(r.created_at).slice(0, 10)) },
    { key: 'status', label: 'ស្ថានភាព', val: (r) => (r.status === 'active' ? 'សកម្ម' : 'ផ្អាក'), render: (r) => <Tag s={r.status}>{r.status === 'active' ? 'សកម្ម' : 'ផ្អាក'}</Tag> },
  ];
  const ucols: Col<any>[] = [
    { key: 'name', label: 'ឈ្មោះ' }, { key: 'username', label: 'គណនី' }, { key: 'account', label: 'ហាង' }, { key: 'role', label: 'តួនាទី', val: (r) => ROLE_KH[r.role] }, { key: 'phone', label: 'ទូរស័ព្ទ' },
    { key: 'login_count', label: 'ចូល (ដង)', total: true, fmt: '#,##0' }, { key: 'last_login', label: 'ចូលចុងក្រោយ', val: (r) => dt(r.last_login) },
    { key: 'status', label: 'ស្ថានភាព', val: (r) => (r.status === 'active' ? 'សកម្ម' : 'ផ្អាក') },
  ];
  const t = d?.tot;
  const [demoMsg, setDemoMsg] = useState<any>(null);
  const mkDemo = async () => { const r = await run(async () => { const a = await api<any>('admin/demo/create', { body: { only: 0 } }); const b = await api<any>('admin/demo/create', { body: { only: 1 } }); return { password: a.password, results: [...a.results, ...b.results] }; }); if (r) { setDemoMsg(r); } load(); };
  const rmDemo = async () => { if (!confirmKh('លុបហាងគម្រូទាំងអស់ (និងអ្នកប្រើ ទំនិញ ការលក់របស់ពួកគេ)? ហាងពិតមិនត្រូវបានប៉ះពាល់ទេ')) return; const r = await run(() => api<any>('admin/demo/delete', { body: {} }), 'បានលុបហាងគម្រូ'); if (r) { setDemoMsg(null); load(); } };
  const logout = async () => { await api('auth/logout', { body: {} }); location.href = '/login'; };
  return (
    <div className="content" style={{ margin: '0 auto' }}>
      <div className="row" style={{ marginBottom: 14 }}><div className="brand" style={{ padding: 0 }}><div className="logo">👑</div><div><b>Super Admin</b><span className="mut" style={{ fontSize: 12 }}>តាមដានអ្នកប្រើប្រាស់ប្រព័ន្ធ</span></div></div><span className="sp" />
        <button className="btn" disabled={busy} onClick={mkDemo}>🧪 {busy ? 'កំពុងបង្កើត...' : 'បង្កើតហាងគម្រូ'}</button>
        {d?.accounts.some((a: any) => a.is_demo) && <button className="btn danger" disabled={busy} onClick={rmDemo}>🗑 លុបហាងគម្រូទាំងអស់</button>}
        <button className="btn" onClick={() => setShowMe(true)}>🔑 ប្តូរពាក្យសម្ងាត់</button><button className="btn" onClick={logout}>🚪 ចាកចេញ</button></div>
      {demoMsg && <div className="card" style={{ marginBottom: 12, background: '#f0fdf4' }}><b>បានបង្កើតហាងគម្រូ</b> — ពាក្យសម្ងាត់ទាំងអស់: <b>{demoMsg.password}</b><br />
        ម្ចាស់ហាង: <b>demo1_owner</b> (១ សាខា) · <b>demo2_owner</b> (៣ សាខា) · អ្នកលក់: demo1_seller1, demo2_seller1 ... · ម្ចាស់សាខា: demo2_mgr_sr, demo2_mgr_btb · អ្នកមើល: demo2_viewer
        {demoMsg.results.some((r: any) => r.skipped) && <div className="mut">(ហាងខ្លះមានរួចហើយ ត្រូវបានរំលង)</div>}</div>}
      {!d ? <div className="empty">កំពុងផ្ទុក...</div> : <>
        <div className="grid g4" style={{ marginBottom: 14 }}>
          <Stat l="ហាង (គណនីធំ)" v={t.accounts} s={`សកម្ម ${t.active_accounts} · ថ្មី ៣០ថ្ងៃ ${t.new30}`} />
          <Stat l="អ្នកប្រើប្រាស់សរុប" v={t.users} s={d.roles.map((r: any) => `${ROLE_KH[r.role]} ${r.n}`).join(' · ')} c="#0284c7" />
          <Stat l="ចូលប្រើ ១ ថ្ងៃ / ៧ ថ្ងៃ" v={`${t.active1} / ${t.active7}`} s="អ្នកប្រើសកម្ម" c="#16a34a" />
          <Stat l="សាខា · ទំនិញ · វិក្កយបត្រ" v={`${t.branches} · ${t.products} · ${t.invoices}`} s={`ការលក់សរុប $${n2(t.sales_total)}`} c="#d97706" />
        </div>
        <div className="card">
          <div className="tabs"><div className={'tab ' + (tab === 'acc' ? 'on' : '')} onClick={() => setTab('acc')}>ហាង ({d.accounts.length})</div><div className={'tab ' + (tab === 'usr' ? 'on' : '')} onClick={() => setTab('usr')}>អ្នកប្រើទាំងអស់ ({users.length})</div></div>
          {tab === 'acc' ? <DataTable title="ហាងទាំងអស់" cols={acols} rows={d.accounts} rowKey={(r) => r.id} actions={(r) => <button className="btn sm" onClick={() => setE({ ...r })}>គ្រប់គ្រង</button>} />
            : <DataTable title="អ្នកប្រើទាំងអស់" cols={ucols} rows={users} rowKey={(r) => r.id} actions={(r) => <button className="btn sm" onClick={() => setPw({ id: r.id, name: r.name, password: '' })}>កំណត់ពាក្យសម្ងាត់</button>} />}
        </div>
      </>}
      {e && <Modal title={'គ្រប់គ្រងហាង: ' + e.name} onClose={() => setE(null)} foot={<>
        <button className="btn danger" disabled={busy} onClick={async () => { if (confirmKh(`លុបហាង "${e.name}" និងទិន្នន័យទាំងអស់? មិនអាចត្រឡប់វិញ!`) && await run(() => api('admin/accounts/' + e.id + '?confirm=DELETE', { method: 'DELETE' }), 'បានលុប')) { setE(null); load(); } }}>លុបហាង</button>
        <button className="btn" onClick={() => setE(null)}>បោះបង់</button>
        <button className="btn pri" disabled={busy} onClick={async () => { if (await run(() => api('admin/accounts/' + e.id, { method: 'PUT', body: e }), 'បានរក្សាទុក')) { setE(null); load(); } }}>រក្សាទុក</button></>}>
        <div className="grid g2"><Field label="ឈ្មោះហាង"><input value={e.name} onChange={(x) => setE({ ...e, name: x.target.value })} /></Field>
          <Field label="ស្ថានភាព"><select value={e.status} onChange={(x) => setE({ ...e, status: x.target.value })}><option value="active">សកម្ម</option><option value="suspended">ផ្អាក (មិនអាចចូលបាន)</option></select></Field>
          <Field label="គម្រោង (Plan)"><input value={e.plan} onChange={(x) => setE({ ...e, plan: x.target.value })} /></Field>
          <Field label="កំណត់ចំណាំ"><input value={e.note} onChange={(x) => setE({ ...e, note: x.target.value })} /></Field></div></Modal>}
      {pw && <Modal title={'កំណត់ពាក្យសម្ងាត់ថ្មី: ' + pw.name} onClose={() => setPw(null)} foot={<><button className="btn" onClick={() => setPw(null)}>បោះបង់</button><button className="btn pri" disabled={busy} onClick={async () => { if (await run(() => api(`admin/users/${pw.id}/password`, { method: 'PUT', body: { password: pw.password } }), 'បានប្តូរ')) setPw(null); }}>រក្សាទុក</button></>}>
        <Field label="ពាក្យសម្ងាត់ថ្មី (យ៉ាងតិច ៦ តួ)"><input value={pw.password} onChange={(x) => setPw({ ...pw, password: x.target.value })} /></Field></Modal>}
      {showMe && <Modal title="ប្តូរពាក្យសម្ងាត់របស់ខ្ញុំ" onClose={() => setShowMe(false)} foot={<button className="btn pri" disabled={busy} onClick={async () => { if (await run(() => api('auth/password-super', { body: me }), 'បានប្តូរ')) setShowMe(false); }}>រក្សាទុក</button>}>
        <div className="grid"><Field label="ពាក្យសម្ងាត់ចាស់"><input type="password" value={me.old} onChange={(x) => setMe({ ...me, old: x.target.value })} /></Field><Field label="ពាក្យសម្ងាត់ថ្មី"><input type="password" value={me.next} onChange={(x) => setMe({ ...me, next: x.target.value })} /></Field></div></Modal>}
    </div>
  );
}

export default function Page() {
  return <ToastProvider><Admin /></ToastProvider>;
}
