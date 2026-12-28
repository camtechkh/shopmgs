'use client';
import { useCallback, useEffect, useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { Col, DataTable, Period, PeriodPicker, periodPreset } from '@/components/DataTable';
import { DueTag } from '@/components/InvoiceList';
import { InvoiceView, PaymentModal } from '@/components/InvoiceView';
import { Tag, confirmKh, useAction } from '@/components/ui';
import { api, fdate, khr, n0, STATUS_KH, usd } from '@/lib/client';

export default function Debts() {
  const app = useApp();
  const { run, busy } = useAction();
  const [tab, setTab] = useState('sale');
  const [dst, setDst] = useState('');
  const [seller, setSeller] = useState('');
  const [team, setTeam] = useState<any[]>([]);
  const [rows, setRows] = useState<any[]>([]);
  const [pays, setPays] = useState<any[]>([]);
  const [per, setPer] = useState<Period>(periodPreset('month'));
  const [pay, setPay] = useState<any>(null);
  const [view, setView] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (tab === 'log') setPays(await api('payments', { qs: { branch: app.branch, from: per.from, to: per.to } }));
      else setRows((await api<any>('report/debts', { qs: { type: tab, branch: app.branch, status: dst, seller } })).rows);
    } catch {}
    setLoading(false);
  }, [tab, app.branch, dst, seller, per]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (app.isMgr) api<any[]>('users').then(setTeam).catch(() => {}); }, [app.isMgr]);
  const isSale = tab === 'sale';
  const sum = (f: (r: any) => boolean) => rows.filter(f).reduce((a, r) => a + r.outstanding, 0);
  const cols: Col<any>[] = [
    { key: 'inv_no', label: 'វិក្កយបត្រ', render: (r) => <a href="#" onClick={(e) => { e.preventDefault(); setView(r.id); }}>{r.inv_no}</a> },
    { key: 'date', label: 'កាលបរិច្ឆេទ', render: (r) => fdate(r.date) },
    { key: 'party', label: isSale ? 'អតិថិជន' : 'អ្នកផ្គត់ផ្គង់' }, { key: 'phone', label: 'ទូរស័ព្ទ' },
    ...(isSale ? [{ key: 'seller_name', label: 'អ្នកលក់' }] : []),
    ...(app.branches.length > 1 ? [{ key: 'branch', label: 'សាខា' }] : []),
    { key: 'total', label: 'សរុប', total: true }, { key: 'paid', label: 'បានបង់', total: true, val: (r) => r.paid_eq + r.paid_later },
    { key: 'outstanding', label: 'នៅជំពាក់', total: true },
    { key: 'due_date', label: 'កំណត់', val: (r) => r.due_date || '', render: (r) => <span>{fdate(r.due_date)} <DueTag due={r.due_date} out={r.outstanding} /></span> },
  ];
  const pcols: Col<any>[] = [
    { key: 'date', label: 'កាលបរិច្ឆេទ', render: (r) => fdate(r.date) }, { key: 'inv_no', label: 'វិក្កយបត្រ' }, { key: 'party', label: 'ភាគី' },
    { key: 'type', label: 'ប្រភេទ', val: (r) => (r.type === 'sale' ? 'ទទួលពីអតិថិជន' : 'បង់ទៅអ្នកផ្គត់ផ្គង់') },
    { key: 'eq', label: 'ចំនួន ($)', total: true }, { key: 'method', label: 'វិធី' }, { key: 'by', label: 'ដោយ' },
    { key: 'status', label: 'ស្ថានភាព', val: (r) => STATUS_KH[r.status], render: (r) => <Tag s={r.status}>{STATUS_KH[r.status]}</Tag> },
  ];
  const act = (p: string, msg: string, method = 'POST') => run(async () => { await api(p, { method, body: method === 'POST' ? {} : undefined }); await load(); app.reload(); }, msg);
  return (
    <div className="grid">
      <div className="tabs" style={{ margin: 0 }}>
        <div className={'tab ' + (tab === 'sale' ? 'on' : '')} onClick={() => setTab('sale')}>អតិថិជនជំពាក់ (ត្រូវទារ)</div>
        {app.isMgr && <div className={'tab ' + (tab === 'buy' ? 'on' : '')} onClick={() => setTab('buy')}>ជំពាក់អ្នកផ្គត់ផ្គង់ (ត្រូវបង់)</div>}
        <div className={'tab ' + (tab === 'log' ? 'on' : '')} onClick={() => setTab('log')}>ប្រវត្តិទទួល/បង់ប្រាក់</div>
      </div>
      {tab !== 'log' && (
        <div className="grid g4">
          <div className="stat" style={{ ['--c' as any]: '#7c3aed' }}><div className="l">ជំពាក់សរុប</div><div className="v">{usd(sum(() => true))}</div><div className="s">{rows.length} វិក្កយបត្រ · {khr(sum(() => true), app.rate)}</div></div>
          <div className="stat" style={{ ['--c' as any]: '#dc2626' }}><div className="l">ហួសកំណត់</div><div className="v err">{usd(sum((r) => r.dstatus === 'overdue'))}</div><div className="s">{rows.filter((r) => r.dstatus === 'overdue').length} វិក្កយបត្រ</div></div>
          <div className="stat" style={{ ['--c' as any]: '#d97706' }}><div className="l">ដល់ថ្ងៃនេះ</div><div className="v warn">{usd(sum((r) => r.dstatus === 'due_today'))}</div><div className="s">{rows.filter((r) => r.dstatus === 'due_today').length} វិក្កយបត្រ</div></div>
          <div className="stat" style={{ ['--c' as any]: '#16a34a' }}><div className="l">មិនទាន់ដល់កំណត់</div><div className="v ok">{usd(sum((r) => r.dstatus === 'not_due' || r.dstatus === 'no_due'))}</div><div className="s">{rows.filter((r) => r.dstatus === 'not_due' || r.dstatus === 'no_due').length} វិក្កយបត្រ</div></div>
        </div>
      )}
      <div className="card">
        {tab !== 'log' ? (
          <DataTable title={isSale ? 'អតិថិជនជំពាក់' : 'ជំពាក់អ្នកផ្គត់ផ្គង់'} cols={cols} rows={rows} loading={loading} rowKey={(r) => r.id}
            rowClass={(r) => (r.dstatus === 'overdue' ? 'overdue' : '')}
            toolbar={<><select value={dst} onChange={(e) => setDst(e.target.value)}><option value="">គ្រប់ស្ថានភាព</option><option value="overdue">ហួសកំណត់</option><option value="due_today">ដល់ថ្ងៃនេះ</option><option value="not_due">មិនទាន់ដល់</option><option value="no_due">គ្មានកំណត់</option></select>
              {app.isMgr && isSale && <select value={seller} onChange={(e) => setSeller(e.target.value)}><option value="">គ្រប់អ្នកលក់</option>{team.filter((t) => ['seller', 'manager', 'owner'].includes(t.role)).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>}</>}
            actions={app.canWrite ? (r) => <button className="btn sm pri" onClick={() => setPay({ ...r, type: tab })}>{isSale ? 'ទទួលប្រាក់' : 'បង់ប្រាក់'}</button> : undefined} />
        ) : (
          <DataTable title="ប្រវត្តិទទួល/បង់ប្រាក់ជំពាក់" sub={`${fdate(per.from)} - ${fdate(per.to)}`} cols={pcols} rows={pays} loading={loading} rowKey={(r) => r.id}
            toolbar={<PeriodPicker value={per} onChange={setPer} />}
            actions={(r) => <>
              {r.status === 'pending' && app.isMgr && <><button className="btn sm ok" disabled={busy} onClick={() => act(`payments/${r.id}/approve`, 'បានអនុម័ត')}>✔</button> <button className="btn sm err" disabled={busy} onClick={() => act(`payments/${r.id}/reject`, 'បានបដិសេធ')}>✖</button> </>}
              {(app.isMgr || (r.status !== 'approved')) && <button className="btn sm danger" onClick={() => confirmKh('លុបការបង់នេះ?') && act('payments/' + r.id, 'បានលុប', 'DELETE')}>លុប</button>}</>} />
        )}
      </div>
      {pay && <PaymentModal inv={pay} onClose={() => setPay(null)} onDone={() => { load(); app.reload(); }} />}
      {view && <InvoiceView id={view} onClose={() => setView(null)} onChanged={load} />}
    </div>
  );
}
