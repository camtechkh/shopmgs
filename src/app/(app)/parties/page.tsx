'use client';
import { useCallback, useEffect, useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { Col, DataTable } from '@/components/DataTable';
import { Field, Modal, confirmKh, useAction } from '@/components/ui';
import { api } from '@/lib/client';

export default function Parties() {
  const app = useApp();
  const { run, busy } = useAction();
  const [kind, setKind] = useState('customer');
  const [rows, setRows] = useState<any[]>([]);
  const [e, setE] = useState<any>(null);
  const load = useCallback(async () => { try { setRows(await api('parties', { qs: { kind } })); } catch {} }, [kind]);
  useEffect(() => { load(); }, [load]);
  const cols: Col<any>[] = [{ key: 'name', label: 'ឈ្មោះ' }, { key: 'phone', label: 'ទូរស័ព្ទ' }, { key: 'addr', label: 'អាសយដ្ឋាន' }];
  const save = async () => { if (await run(() => api(e.id ? 'parties/' + e.id : 'parties', { method: e.id ? 'PUT' : 'POST', body: { ...e, kind } }), 'បានរក្សាទុក')) { setE(null); load(); } };
  const del = async (r: any) => { if (confirmKh(`លុប ${r.name}?`)) { await run(() => api('parties/' + r.id, { method: 'DELETE' })); load(); } };
  return (
    <div className="card">
      <div className="tabs"><div className={'tab ' + (kind === 'customer' ? 'on' : '')} onClick={() => setKind('customer')}>អតិថិជន</div>{app.isMgr && <div className={'tab ' + (kind === 'supplier' ? 'on' : '')} onClick={() => setKind('supplier')}>អ្នកផ្គត់ផ្គង់</div>}</div>
      <DataTable title={kind === 'customer' ? 'អតិថិជន' : 'អ្នកផ្គត់ផ្គង់'} cols={cols} rows={rows} rowKey={(r) => r.id}
        toolbar={app.canWrite ? <button className="btn pri" onClick={() => setE({ name: '', phone: '', addr: '' })}>＋ បន្ថែម</button> : undefined}
        actions={app.isMgr ? (r) => <><button className="btn sm" onClick={() => setE(r)}>កែ</button> <button className="btn sm danger" onClick={() => del(r)}>លុប</button></> : undefined} />
      {e && <Modal title="ព័ត៌មានទំនាក់ទំនង" onClose={() => setE(null)} foot={<><button className="btn" onClick={() => setE(null)}>បោះបង់</button><button className="btn pri" disabled={busy} onClick={save}>រក្សាទុក</button></>}>
        <div className="grid"><Field label="ឈ្មោះ" req><input value={e.name} onChange={(x) => setE({ ...e, name: x.target.value })} /></Field>
          <Field label="ទូរស័ព្ទ"><input value={e.phone} onChange={(x) => setE({ ...e, phone: x.target.value })} /></Field>
          <Field label="អាសយដ្ឋាន"><input value={e.addr} onChange={(x) => setE({ ...e, addr: x.target.value })} /></Field></div></Modal>}
    </div>
  );
}
