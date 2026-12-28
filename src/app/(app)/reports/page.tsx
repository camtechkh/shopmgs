'use client';
import { useCallback, useEffect, useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { Col, DataTable, Period, PeriodPicker, periodPreset } from '@/components/DataTable';
import { api, fdate, nq, usd } from '@/lib/client';

const BY: [string, string][] = [['day', 'តាមថ្ងៃ'], ['month', 'តាមខែ'], ['item', 'តាមទំនិញ'], ['cat', 'តាមក្រុមទំនិញ'], ['party', 'តាមអតិថិជន/អ្នកផ្គត់ផ្គង់'], ['seller', 'តាមអ្នកលក់'], ['branch', 'តាមសាខា'], ['pay', 'តាមវិធីបង់']];

export default function Reports() {
  const app = useApp();
  const [type, setType] = useState('sale');
  const [by, setBy] = useState('day');
  const [per, setPer] = useState<Period>(periodPreset('month'));
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [chart, setChart] = useState(false);
  const load = useCallback(async () => { setLoading(true); try { setRows((await api<any>('report/group', { qs: { type, by, branch: app.branch, from: per.from, to: per.to } })).rows); } catch {} setLoading(false); }, [type, by, app.branch, per]);
  useEffect(() => { load(); }, [load]);
  const isSale = type === 'sale';
  const label = BY.find((b) => b[0] === by)![1];
  const cols: Col<any>[] = [
    { key: 'k', label: label.replace('តាម', ''), render: (r) => (by === 'day' ? fdate(r.k) : r.k) },
    { key: 'n', label: 'វិក្កយបត្រ', total: true, fmt: '#,##0' }, { key: 'qty', label: 'ចំនួន', total: true },
    { key: 'amount', label: isSale ? 'ទឹកប្រាក់លក់ ($)' : 'ទឹកប្រាក់ទិញ ($)', total: true },
    ...(isSale && !app.isSeller ? [{ key: 'cost', label: 'ថ្លៃដើម ($)', total: true } as Col<any>, { key: 'profit', label: 'ចំណេញ ($)', total: true, val: (r: any) => r.amount - r.cost } as Col<any>] : []),
  ];
  const max = Math.max(1, ...rows.map((r) => r.amount));
  const tot = rows.reduce((a, r) => a + r.amount, 0);
  return (
    <div className="card">
      <DataTable title={(isSale ? 'របាយការណ៍លក់ ' : 'របាយការណ៍ទិញ ') + label} sub={`${fdate(per.from)} - ${fdate(per.to)}`} cols={cols} rows={chart ? [] : rows} loading={loading}
        toolbar={<>
          <select value={type} onChange={(e) => setType(e.target.value)}><option value="sale">លក់ចេញ</option>{app.isMgr && <option value="buy">ទិញចូល</option>}</select>
          <select value={by} onChange={(e) => setBy(e.target.value)}>{BY.filter((b) => !(app.isSeller && ['seller', 'branch'].includes(b[0]))).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <PeriodPicker value={per} onChange={setPer} />
          <label className="row"><input type="checkbox" checked={chart} onChange={(e) => setChart(e.target.checked)} />ក្រាហ្វ</label></>} />
      {chart && (
        <div style={{ marginTop: 10 }}>
          {rows.slice(0, 40).map((r) => <div key={r.k} style={{ marginBottom: 7 }}><div className="row"><span>{by === 'day' ? fdate(r.k) : r.k}</span><span className="sp" /><b>{usd(r.amount)}</b><span className="mut">{tot ? ((r.amount / tot) * 100).toFixed(1) : 0}% · ×{nq(r.qty)}</span></div><div className="bar"><i style={{ width: (r.amount / max) * 100 + '%' }} /></div></div>)}
          {!rows.length && <div className="empty">មិនមានទិន្នន័យ</div>}
        </div>)}
    </div>
  );
}
