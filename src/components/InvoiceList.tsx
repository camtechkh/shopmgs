'use client';
import React, { useCallback, useEffect, useState } from 'react';
import { api, fdate, STATUS_KH, todayStr, usd } from '@/lib/client';
import { useApp } from './AppProvider';
import { Col, DataTable, Period, PeriodPicker, periodPreset } from './DataTable';
import { InvoiceView } from './InvoiceView';
import { Tag } from './ui';

export function DueTag({ due, out }: { due?: string | null; out?: number | null }) {
  if (!out || out <= 0.005) return <span className="mut">-</span>;
  if (!due) return <Tag s="no_due">គ្មានកំណត់</Tag>;
  const days = Math.round((new Date(due + 'T00:00:00Z').getTime() - new Date(todayStr() + 'T00:00:00Z').getTime()) / 86400000);
  if (days < 0) return <Tag s="overdue">ហួស {-days} ថ្ងៃ</Tag>;
  if (days === 0) return <Tag s="due_today">ដល់ថ្ងៃនេះ</Tag>;
  return <Tag s="not_due">នៅ {days} ថ្ងៃ</Tag>;
}

export function InvoiceList({ type }: { type: 'sale' | 'buy' }) {
  const app = useApp();
  const isSale = type === 'sale';
  const [per, setPer] = useState<Period>(periodPreset('month'));
  const [status, setStatus] = useState('');
  const [seller, setSeller] = useState('');
  const [team, setTeam] = useState<any[]>([]);
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<number | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    try { setRows(await api('invoices', { qs: { type, branch: app.branch, from: per.from, to: per.to, status, seller } })); } catch {}
    setLoading(false);
  }, [type, app.branch, per, status, seller]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (app.isMgr && isSale) api<any[]>('users').then(setTeam).catch(() => {}); }, [app.isMgr, isSale]);

  const cols: Col<any>[] = [
    { key: 'date', label: 'កាលបរិច្ឆេទ', val: (r) => r.date, render: (r) => fdate(r.date) },
    { key: 'inv_no', label: 'លេខ', render: (r) => <a href="#" onClick={(e) => { e.preventDefault(); setView(r.id); }}>{r.inv_no}</a> },
    { key: 'party', label: isSale ? 'អតិថិជន' : 'អ្នកផ្គត់ផ្គង់' },
    ...(isSale ? [{ key: 'seller_name', label: 'អ្នកលក់' }] : []),
    ...(app.branches.length > 1 ? [{ key: 'branch', label: 'សាខា' }] : []),
    { key: 'total', label: 'សរុប ($)', total: true },
    { key: 'paid_eq', label: 'បានបង់ ($)', total: true },
    { key: 'outstanding', label: 'នៅជំពាក់ ($)', total: true, val: (r) => (r.status === 'approved' ? Number(r.outstanding) : 0) },
    { key: 'due_date', label: 'កំណត់ទារ', val: (r) => r.due_date || '', render: (r) => (r.status === 'approved' && r.outstanding > 0.005 ? <span>{fdate(r.due_date)} <DueTag due={r.due_date} out={r.outstanding} /></span> : '') },
    { key: 'status', label: 'ស្ថានភាព', val: (r) => STATUS_KH[r.status], render: (r) => <Tag s={r.status}>{STATUS_KH[r.status]}</Tag> },
  ];
  return (
    <div className="card">
      <DataTable title={isSale ? 'បញ្ជីលក់' : 'បញ្ជីទិញចូល'} sub={`${fdate(per.from)} - ${fdate(per.to)}`} cols={cols} rows={rows} loading={loading} rowKey={(r) => r.id}
        toolbar={<>
          <PeriodPicker value={per} onChange={setPer} />
          <select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">គ្រប់ស្ថានភាព</option><option value="pending">រង់ចាំអនុម័ត</option><option value="approved">បានអនុម័ត</option><option value="rejected">បានបដិសេធ</option></select>
          {app.isMgr && isSale && <select value={seller} onChange={(e) => setSeller(e.target.value)}><option value="">គ្រប់អ្នកលក់</option>{team.filter((t) => ['seller', 'manager', 'owner'].includes(t.role)).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>}
        </>}
        actions={(r) => <button className="btn sm" onClick={() => setView(r.id)}>មើល</button>} />
      {view && <InvoiceView id={view} onClose={() => setView(null)} onChanged={load} />}
    </div>
  );
}
