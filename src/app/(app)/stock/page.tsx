'use client';
import { useCallback, useEffect, useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { Col, DataTable } from '@/components/DataTable';
import { Field, Modal, useAction } from '@/components/ui';
import { api, fdate, nq, n2 } from '@/lib/client';

export default function Stock() {
  const app = useApp();
  const { run, busy } = useAction();
  const [tab, setTab] = useState('stock');
  const [d, setD] = useState<any>(null);
  const [moves, setMoves] = useState<any[]>([]);
  const [low, setLow] = useState(false);
  const [modal, setModal] = useState<any>(null);
  const load = useCallback(async () => {
    try { setD(await api('stock', { qs: { branch: app.branch } })); if (tab === 'moves') setMoves(await api('stock/moves', { qs: { branch: app.branch } })); } catch {}
  }, [app.branch, tab]);
  useEffect(() => { load(); }, [load]);
  const multi = app.branches.length > 1 && app.branch === 'all';
  const cols: Col<any>[] = [
    { key: 'code', label: 'កូដ' }, { key: 'name', label: 'ទំនិញ' }, { key: 'cat', label: 'ប្រភេទ' }, { key: 'unit', label: 'ឯកតា' },
    ...(multi ? app.branches.map((b) => ({ key: 'b' + b.id, label: b.name, num: true, val: (r: any) => r.by[b.id] || 0, render: (r: any) => nq(r.by[b.id] || 0) } as Col<any>)) : []),
    { key: 'qty', label: 'ស្ដុកសរុប', num: true, render: (r) => <span className={r.minstock > 0 && r.qty <= r.minstock ? 'err b' : ''}>{nq(r.qty)}</span> },
    { key: 'minstock', label: 'អប្បបរមា', num: true, render: (r) => nq(r.minstock) },
    { key: 'value', label: 'តម្លៃស្ដុក ($)', total: true },
    { key: 'expiry', label: 'ផុតកំណត់', render: (r) => fdate(r.expiry), val: (r) => r.expiry || '' },
  ];
  const mcols: Col<any>[] = [
    { key: 'created_at', label: 'ពេលវេលា', val: (r) => String(r.created_at).slice(0, 16).replace('T', ' ') },
    { key: 'branch', label: 'សាខា' }, { key: 'code', label: 'កូដ' }, { key: 'name', label: 'ទំនិញ' },
    { key: 'qty', label: 'ចំនួន', num: true, render: (r) => <b className={r.qty < 0 ? 'err' : 'ok'}>{r.qty > 0 ? '+' : ''}{nq(r.qty)}</b> },
    { key: 'kind', label: 'ប្រភេទ', val: (r) => ({ sale: 'លក់', buy: 'ទិញ', adjust: 'កែតម្រូវ', transfer_in: 'ផ្ទេរចូល', transfer_out: 'ផ្ទេរចេញ' } as any)[r.kind] || r.kind },
    { key: 'ref', label: 'យោង' }, { key: 'note', label: 'ចំណាំ' }, { key: 'by', label: 'ដោយ' },
  ];
  const rows = (d?.rows || []).filter((r: any) => r.active || r.qty !== 0).filter((r: any) => !low || (r.minstock > 0 && r.qty <= r.minstock));
  const m = modal;
  const submit = async () => {
    const ok = await run(() => api(m.type === 'adjust' ? 'stock/adjust' : 'stock/transfer', { body: m }), 'បានរក្សាទុក');
    if (ok) { setModal(null); load(); }
  };
  const totalVal = rows.reduce((a: number, r: any) => a + r.value, 0);
  return (
    <div className="card">
      <div className="tabs"><div className={'tab ' + (tab === 'stock' ? 'on' : '')} onClick={() => setTab('stock')}>ស្ដុកបច្ចុប្បន្ន</div><div className={'tab ' + (tab === 'moves' ? 'on' : '')} onClick={() => setTab('moves')}>ចលនាស្ដុក</div></div>
      {tab === 'stock' ? (
        <DataTable title="ស្ដុកទំនិញ" sub={`តម្លៃសរុប $${n2(totalVal)}`} cols={cols} rows={rows} loading={!d} rowKey={(r) => r.id}
          toolbar={<><label className="row"><input type="checkbox" checked={low} onChange={(e) => setLow(e.target.checked)} />ជិតអស់ស្ដុក</label>
            {app.isMgr && <><button className="btn pri" onClick={() => setModal({ type: 'adjust', branch_id: app.branchOne, mode: 'set', qty: 0, note: '' })}>⚖ កែតម្រូវស្ដុក</button>
              {app.branches.length > 1 && <button className="btn" onClick={() => setModal({ type: 'transfer', from_branch: app.branchOne, to_branch: app.branches.find((b) => b.id !== app.branchOne)?.id, qty: 1, note: '' })}>🔁 ផ្ទេររវាងសាខា</button>}</>}</>}
          actions={app.isMgr ? (r) => <button className="btn sm" onClick={() => setModal({ type: 'adjust', branch_id: app.branchOne, product_id: r.id, mode: 'set', qty: r.by[app.branchOne] || 0, note: '' })}>កែ</button> : undefined} />
      ) : <DataTable title="ចលនាស្ដុក" cols={mcols} rows={moves} rowKey={(r) => r.id} />}
      {m && (
        <Modal title={m.type === 'adjust' ? 'កែតម្រូវស្ដុក' : 'ផ្ទេរស្ដុករវាងសាខា'} onClose={() => setModal(null)} foot={<><button className="btn" onClick={() => setModal(null)}>បោះបង់</button><button className="btn pri" disabled={busy} onClick={submit}>រក្សាទុក</button></>}>
          <div className="grid g2">
            <Field label="ទំនិញ" span={2}><select value={m.product_id || ''} onChange={(e) => setModal({ ...m, product_id: Number(e.target.value) })}><option value="">-- ជ្រើសរើស --</option>{(d?.rows || []).filter((r: any) => r.active).map((r: any) => <option key={r.id} value={r.id}>{r.code} - {r.name}</option>)}</select></Field>
            {m.type === 'adjust' ? <>
              <Field label="សាខា"><select value={m.branch_id} onChange={(e) => setModal({ ...m, branch_id: Number(e.target.value) })}>{app.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
              <Field label="របៀប"><select value={m.mode} onChange={(e) => setModal({ ...m, mode: e.target.value })}><option value="set">កំណត់ចំនួនថ្មី (រាប់ស្ដុកពិត)</option><option value="delta">បូក/ដកចំនួន (+/-)</option></select></Field>
              <Field label={m.mode === 'set' ? 'ចំនួនស្ដុកពិតប្រាកដ' : 'ចំនួនបូក/ដក'}><input type="number" step="any" value={m.qty} onChange={(e) => setModal({ ...m, qty: Number(e.target.value) })} /></Field>
            </> : <>
              <Field label="ពីសាខា"><select value={m.from_branch} onChange={(e) => setModal({ ...m, from_branch: Number(e.target.value) })}>{app.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
              <Field label="ទៅសាខា"><select value={m.to_branch} onChange={(e) => setModal({ ...m, to_branch: Number(e.target.value) })}>{app.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
              <Field label="ចំនួន"><input type="number" min="0" step="any" value={m.qty} onChange={(e) => setModal({ ...m, qty: Number(e.target.value) })} /></Field>
            </>}
            <Field label="ចំណាំ"><input value={m.note} onChange={(e) => setModal({ ...m, note: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
    </div>
  );
}
