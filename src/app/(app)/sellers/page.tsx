'use client';
import { useCallback, useEffect, useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { Col, DataTable, Period, PeriodPicker, periodPreset } from '@/components/DataTable';
import { DueTag } from '@/components/InvoiceList';
import { InvoiceView } from '@/components/InvoiceView';
import { Modal } from '@/components/ui';
import { api, fdate, nq, usd } from '@/lib/client';

export default function Sellers() {
  const app = useApp();
  const [by, setBy] = useState('seller');
  const [per, setPer] = useState<Period>(periodPreset('month'));
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [det, setDet] = useState<any>(null);
  const [inv, setInv] = useState<number | null>(null);
  const load = useCallback(async () => { setLoading(true); try { setRows((await api<any>('report/people', { qs: { by, branch: app.branch, from: per.from, to: per.to } })).rows); } catch {} setLoading(false); }, [by, app.branch, per]);
  useEffect(() => { load(); }, [load]);
  const open = async (r: any) => {
    const qs: any = { branch: app.branch, from: per.from, to: per.to };
    if (by === 'seller') qs.seller = r.id;
    const [items, debts] = await Promise.all([
      api<any>('report/people-items', { qs: by === 'seller' ? qs : { ...qs, branch: r.id } }),
      api<any>('report/debts', { qs: by === 'seller' ? { type: 'sale', branch: app.branch, seller: r.id } : { type: 'sale', branch: r.id } }),
    ]);
    setDet({ r, items: items.rows, debts: debts.rows });
  };
  const cols: Col<any>[] = [
    { key: 'name', label: by === 'seller' ? 'អ្នកលក់' : 'សាខា' },
    { key: 'n', label: 'វិក្កយបត្រ', total: true, fmt: '#,##0' },
    { key: 'sales', label: 'ការលក់ ($)', total: true }, { key: 'collected', label: 'ប្រាក់ទទួលបាន ($)', total: true },
    { key: 'debt', label: 'អតិថិជនជំពាក់ ($)', total: true },
    { key: 'overdue', label: 'ហួសកំណត់ទារ ($)', total: true, render: (r) => <b className={r.overdue > 0 ? 'err' : ''}>{usd(r.overdue)}</b> },
    { key: 'not_due', label: 'មិនទាន់ដល់ ($)', total: true }, { key: 'no_due', label: 'គ្មានកំណត់ ($)', total: true },
    { key: 'owing_customers', label: 'អតិថិជនជំពាក់ (នាក់)', total: true, fmt: '#,##0' },
    { key: 'pending_n', label: 'រង់ចាំអនុម័ត', val: (r) => r.pending_n, render: (r) => (r.pending_n ? <span className="tag warn">{r.pending_n} · {usd(r.pending_total)}</span> : '') },
  ];
  return (
    <div className="card">
      <DataTable title={by === 'seller' ? 'របាយការណ៍តាមអ្នកលក់' : 'របាយការណ៍តាមសាខា'} sub={`${fdate(per.from)} - ${fdate(per.to)} (ជំពាក់ = គិតរហូតមកដល់ពេលនេះ)`} cols={cols} rows={rows} loading={loading} rowKey={(r) => r.id}
        toolbar={<><select value={by} onChange={(e) => setBy(e.target.value)}><option value="seller">តាមអ្នកលក់</option><option value="branch">តាមសាខា</option></select><PeriodPicker value={per} onChange={setPer} /></>}
        actions={(r) => <button className="btn sm" onClick={() => open(r)}>លម្អិត</button>} />
      {det && (
        <Modal size="xl" title={`${by === 'seller' ? 'អ្នកលក់' : 'សាខា'}: ${det.r.name}`} onClose={() => setDet(null)}>
          <div className="grid g2" style={{ gridTemplateColumns: '2fr 3fr', alignItems: 'start' }}>
            <div><h3>ទំនិញដែលបានលក់ ({fdate(per.from)} - {fdate(per.to)})</h3>
              <div className="tbl-wrap"><table className="t"><thead><tr><th>ទំនិញ</th><th className="r">ចំនួន</th><th className="r">ទឹកប្រាក់</th></tr></thead>
                <tbody>{det.items.map((i: any) => <tr key={i.code}><td>{i.name}</td><td className="r">{nq(i.qty)} {i.unit}</td><td className="r">{usd(i.amount)}</td></tr>)}{!det.items.length && <tr><td colSpan={3} className="empty">គ្មាន</td></tr>}</tbody></table></div></div>
            <div><h3>អតិថិជនជំពាក់ & ថ្ងៃទារប្រាក់</h3>
              <div className="tbl-wrap"><table className="t"><thead><tr><th>អតិថិជន</th><th>ទូរស័ព្ទ</th><th>វិក្កយបត្រ</th><th className="r">ជំពាក់</th><th>កំណត់</th></tr></thead>
                <tbody>{det.debts.map((d: any) => <tr key={d.id}><td>{d.party}</td><td>{d.phone}</td><td><a href="#" onClick={(e) => { e.preventDefault(); setInv(d.id); }}>{d.inv_no}</a></td><td className="r">{usd(d.outstanding)}</td><td>{fdate(d.due_date)} <DueTag due={d.due_date} out={d.outstanding} /></td></tr>)}{!det.debts.length && <tr><td colSpan={5} className="empty">គ្មានអ្នកជំពាក់ 🎉</td></tr>}</tbody></table></div></div>
          </div>
        </Modal>)}
      {inv && <InvoiceView id={inv} onClose={() => setInv(null)} onChanged={load} />}
    </div>
  );
}
