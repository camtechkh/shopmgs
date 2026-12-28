'use client';
import { useCallback, useEffect, useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { Col, DataTable, Period, PeriodPicker, periodPreset } from '@/components/DataTable';
import { Field, Modal, Tag, confirmKh, useAction } from '@/components/ui';
import { api, fdate, n0, n2, STATUS_KH, todayStr } from '@/lib/client';

export default function Cash() {
  const app = useApp();
  const { run, busy } = useAction();
  const [kind, setKind] = useState('expense');
  const [per, setPer] = useState<Period>(periodPreset('month'));
  const [rows, setRows] = useState<any[]>([]);
  const [m, setM] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => { setLoading(true); try { setRows(await api('cash', { qs: { kind, branch: app.branch, from: per.from, to: per.to } })); } catch {} setLoading(false); }, [kind, app.branch, per]);
  useEffect(() => { load(); }, [load]);
  const L = app.lists[kind === 'expense' ? 'expense_type' : 'income_type'] || [];
  const cols: Col<any>[] = [
    { key: 'date', label: 'កាលបរិច្ឆេទ', render: (r) => fdate(r.date) },
    ...(app.branches.length > 1 ? [{ key: 'branch', label: 'សាខា' }] : []),
    { key: 'etype', label: 'ប្រភេទ' }, { key: 'descr', label: 'ពិពណ៌នា' },
    { key: 'amount', label: 'ចំនួន', num: true, render: (r) => (r.cur === 'KHR' ? n0(r.amount) + '៛' : '$' + n2(r.amount)), val: (r) => r.amount },
    { key: 'eq', label: 'សមមូល ($)', total: true }, { key: 'method', label: 'វិធី' }, { key: 'by', label: 'ដោយ' },
    { key: 'status', label: 'ស្ថានភាព', val: (r) => STATUS_KH[r.status], render: (r) => <Tag s={r.status}>{STATUS_KH[r.status]}</Tag> },
  ];
  const save = async () => { if (await run(() => api('cash', { body: { ...m, kind } }), app.isSeller ? 'បានបញ្ជូនរង់ចាំអនុម័ត' : 'បានរក្សាទុក')) { setM(null); load(); app.reload(); } };
  const act = (p: string, msg: string, method = 'POST') => run(async () => { await api(p, { method, body: method === 'POST' ? {} : undefined }); await load(); app.reload(); }, msg);
  const title = kind === 'expense' ? 'ចំណាយ' : 'ចំណូលផ្សេងៗ';
  return (
    <div className="card">
      <div className="tabs"><div className={'tab ' + (kind === 'expense' ? 'on' : '')} onClick={() => setKind('expense')}>ចំណាយ</div><div className={'tab ' + (kind === 'income' ? 'on' : '')} onClick={() => setKind('income')}>ចំណូលផ្សេងៗ</div></div>
      <DataTable title={title} sub={`${fdate(per.from)} - ${fdate(per.to)}`} cols={cols} rows={rows} loading={loading} rowKey={(r) => r.id}
        toolbar={<><PeriodPicker value={per} onChange={setPer} />{app.canWrite && <button className="btn pri" onClick={() => setM({ branch_id: app.branchOne, date: todayStr(), etype: L[0] || '', descr: '', amount: '', cur: 'USD', method: '' })}>＋ កត់ត្រា{title}</button>}</>}
        actions={(r) => <>
          {r.status === 'pending' && app.isMgr && <><button className="btn sm ok" disabled={busy} onClick={() => act(`cash/${r.id}/approve`, 'បានអនុម័ត')}>✔</button> <button className="btn sm err" disabled={busy} onClick={() => act(`cash/${r.id}/reject`, 'បានបដិសេធ')}>✖</button> </>}
          {(app.isMgr || (r.created_by === app.user.id && r.status !== 'approved')) && <button className="btn sm danger" onClick={() => confirmKh('លុបរបស់នេះ?') && act('cash/' + r.id, 'បានលុប', 'DELETE')}>លុប</button>}</>} />
      {m && <Modal title={'កត់ត្រា' + title} onClose={() => setM(null)} foot={<><button className="btn" onClick={() => setM(null)}>បោះបង់</button><button className="btn pri" disabled={busy} onClick={save}>រក្សាទុក</button></>}>
        {app.isSeller && <div className="tag warn" style={{ marginBottom: 8 }}>នឹងរង់ចាំការអនុម័តពីម្ចាស់សាខា</div>}
        <div className="grid g2">
          <Field label="កាលបរិច្ឆេទ"><input type="date" value={m.date} onChange={(e) => setM({ ...m, date: e.target.value })} /></Field>
          {app.branches.length > 1 && <Field label="សាខា"><select value={m.branch_id} onChange={(e) => setM({ ...m, branch_id: Number(e.target.value) })}>{app.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>}
          <Field label="ប្រភេទ"><input list="etl" value={m.etype} onChange={(e) => setM({ ...m, etype: e.target.value })} /><datalist id="etl">{L.map((x) => <option key={x} value={x} />)}</datalist></Field>
          <Field label="វិធី"><select value={m.method} onChange={(e) => setM({ ...m, method: e.target.value })}><option value="">-</option>{(app.lists.pay_method || []).map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="ចំនួនទឹកប្រាក់" req><input type="number" step="any" value={m.amount} onChange={(e) => setM({ ...m, amount: e.target.value })} /></Field>
          <Field label="រូបិយប័ណ្ណ"><select value={m.cur} onChange={(e) => setM({ ...m, cur: e.target.value })}><option value="USD">ដុល្លារ ($)</option><option value="KHR">រៀល (៛)</option></select></Field>
          <Field label="ពិពណ៌នា" span={2}><input value={m.descr} onChange={(e) => setM({ ...m, descr: e.target.value })} /></Field>
        </div></Modal>}
    </div>
  );
}
