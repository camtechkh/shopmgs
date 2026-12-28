'use client';
import React, { useMemo, useState } from 'react';
import { addDays, fdate, monthStart, n2, todayStr } from '@/lib/client';
import { exportExcel, htmlToImage, printHtml, tableHtml } from '@/lib/export';
import { useAppOpt } from './AppProvider';
import { useToast } from './ui';

export type Col<T> = {
  key: string; label: string; r?: boolean; c?: boolean;
  render?: (row: T) => React.ReactNode;
  val?: (row: T) => string | number | null | undefined; // for search/sort/export
  total?: boolean; num?: boolean; fmt?: string; width?: number; noExport?: boolean;
};

export function DataTable<T extends Record<string, any>>({
  title, sub, cols, rows, loading, actions, toolbar, pageSize = 50, rowKey, empty, noExport, noSearch, rowClass,
}: {
  title: string; sub?: string; cols: Col<T>[]; rows: T[]; loading?: boolean;
  actions?: (r: T) => React.ReactNode; toolbar?: React.ReactNode; pageSize?: number; rowKey?: (r: T) => any;
  empty?: string; noExport?: boolean; noSearch?: boolean; rowClass?: (r: T) => string;
}) {
  const settings = useAppOpt()?.settings || ({} as Record<string, string>);
  const toast = useToast();
  const [qs, setQs] = useState('');
  const [sort, setSort] = useState<{ k: string; d: 1 | -1 } | null>(null);
  const [page, setPage] = useState(0);
  const [ps, setPs] = useState(pageSize);
  const [busy, setBusy] = useState('');

  const getV = (c: Col<T>, r: T) => (c.val ? c.val(r) : r[c.key]);
  const filtered = useMemo(() => {
    let a = rows;
    const s = qs.trim().toLowerCase();
    if (s) a = a.filter((r) => cols.some((c) => String(getV(c, r) ?? '').toLowerCase().includes(s)));
    if (sort) {
      const c = cols.find((x) => x.key === sort.k);
      if (c) a = [...a].sort((x, y) => {
        const p = getV(c, x), q = getV(c, y);
        if (typeof p === 'number' && typeof q === 'number') return (p - q) * sort.d;
        return String(p ?? '').localeCompare(String(q ?? ''), 'km') * sort.d;
      });
    }
    return a;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, qs, sort, cols]);
  const pages = Math.max(1, Math.ceil(filtered.length / ps));
  const cur = Math.min(page, pages - 1);
  const view = filtered.slice(cur * ps, cur * ps + ps);
  const totals = cols.map((c) => (c.total ? filtered.reduce((a, r) => a + (Number(getV(c, r)) || 0), 0) : null));
  const hasTotals = totals.some((t) => t !== null);
  const fmtTot = (c: Col<T>, v: number) => (c.fmt === '#,##0' ? Math.round(v).toLocaleString('en-US') : n2(v));

  const exCols = cols.filter((c) => !c.noExport);
  const exText = (c: Col<T>, r: T) => { const v = getV(c, r); return v === null || v === undefined ? '' : typeof v === 'number' ? (c.fmt === '#,##0' ? Math.round(v).toLocaleString('en-US') : n2(v)) : String(v); };
  const subLine = [sub, settings.shop_name, 'ចំនួន ' + filtered.length + ' ជួរ', 'បោះពុម្ព ' + fdate(todayStr())].filter(Boolean).join(' · ');
  const html = () => tableHtml(title, subLine, exCols.map((c) => c.label), filtered.map((r) => exCols.map((c) => exText(c, r))),
    exCols.map((c) => (c.num || c.total || c.r ? 'r' : c.c ? 'c' : '')),
    hasTotals ? cols.map((c, i) => (c.noExport ? null : i === 0 && totals[0] === null ? 'សរុប' : totals[i] === null ? '' : fmtTot(c, totals[i]!))).filter((x) => x !== null) as string[] : undefined);
  const doX = async (kind: string) => {
    setBusy(kind);
    try {
      const fname = `${title}_${todayStr()}`;
      if (kind === 'xlsx') {
        const tots = hasTotals ? cols.map((c, i) => (c.noExport ? undefined : i === 0 && totals[0] === null ? 'សរុប' : totals[i])).filter((x) => x !== undefined) as any[] : undefined;
        await exportExcel(fname, title, exCols.map((c) => ({ label: c.label, num: !!(c.num || c.total), fmt: c.fmt, width: c.width })),
          filtered.map((r) => exCols.map((c) => { const v = getV(c, r); return c.num || c.total ? (typeof v === 'number' ? v : v ?? '') : v ?? ''; })), tots);
      } else if (kind === 'pdf') printHtml(title, html(), exCols.length > 7);
      else await htmlToImage(html(), fname, Math.max(700, exCols.length * 120));
    } catch (e: any) { toast('Export បរាជ័យ: ' + (e.message || e), 'err'); }
    setBusy('');
  };

  return (
    <div>
      <div className="toolbar">
        {!noSearch && <input className="search" placeholder="🔍 ស្វែងរក..." value={qs} onChange={(e) => { setQs(e.target.value); setPage(0); }} />}
        {toolbar}
        <span className="sp" />
        {!noExport && (
          <>
            <button className="btn sm" disabled={!!busy} onClick={() => doX('xlsx')}>📗 Excel</button>
            <button className="btn sm" disabled={!!busy} onClick={() => doX('pdf')}>📕 PDF</button>
            <button className="btn sm" disabled={!!busy} onClick={() => doX('img')}>🖼 រូបភាព</button>
          </>
        )}
      </div>
      <div className="tbl-wrap">
        <table className="t">
          <thead><tr>
            {cols.map((c) => (
              <th key={c.key} className={c.r || c.num || c.total ? 'r' : c.c ? 'c' : ''} onClick={() => setSort((s) => (s?.k === c.key ? (s.d === 1 ? { k: c.key, d: -1 } : null) : { k: c.key, d: 1 }))}>
                {c.label}{sort?.k === c.key ? (sort.d === 1 ? ' ▲' : ' ▼') : ''}
              </th>
            ))}
            {actions && <th className="c" style={{ cursor: 'default' }}>សកម្មភាព</th>}
          </tr></thead>
          <tbody>
            {loading && <tr><td colSpan={cols.length + 1} className="empty">កំពុងផ្ទុក...</td></tr>}
            {!loading && !view.length && <tr><td colSpan={cols.length + 1} className="empty">{empty || 'មិនមានទិន្នន័យ'}</td></tr>}
            {view.map((r, i) => (
              <tr key={rowKey ? rowKey(r) : i} className={rowClass?.(r)}>
                {cols.map((c) => (
                  <td key={c.key} className={(c.r || c.num || c.total ? 'r nw' : c.c ? 'c' : '')}>
                    {c.render ? c.render(r) : (() => { const v = getV(c, r); return typeof v === 'number' ? (c.fmt === '#,##0' ? Math.round(v).toLocaleString('en-US') : n2(v)) : v ?? ''; })()}
                  </td>
                ))}
                {actions && <td className="c nw">{actions(r)}</td>}
              </tr>
            ))}
          </tbody>
          {hasTotals && !loading && filtered.length > 0 && (
            <tfoot><tr>
              {cols.map((c, i) => (
                <td key={c.key} className={c.r || c.num || c.total ? 'r nw' : ''}>{i === 0 && totals[0] === null ? 'សរុប (' + filtered.length + ')' : totals[i] === null ? '' : fmtTot(c, totals[i]!)}</td>
              ))}
              {actions && <td />}
            </tr></tfoot>
          )}
        </table>
      </div>
      {filtered.length > 20 && (
        <div className="pager">
          <span>{filtered.length} ជួរ</span>
          <select value={ps} onChange={(e) => { setPs(Number(e.target.value)); setPage(0); }}>{[25, 50, 100, 250, 1000].map((n) => <option key={n} value={n}>{n} / ទំព័រ</option>)}</select>
          <button className="btn sm" disabled={cur <= 0} onClick={() => setPage(cur - 1)}>‹</button>
          <span>{cur + 1} / {pages}</span>
          <button className="btn sm" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>›</button>
        </div>
      )}
    </div>
  );
}

/* ---------- period picker (server-side filtering) ---------- */
export type Period = { from: string; to: string };
export function periodPreset(k: string): Period {
  const t = todayStr(); const d = new Date(t + 'T00:00:00Z');
  if (k === 'today') return { from: t, to: t };
  if (k === 'yesterday') return { from: addDays(t, -1), to: addDays(t, -1) };
  if (k === 'week') { const wd = (d.getUTCDay() + 6) % 7; return { from: addDays(t, -wd), to: t }; }
  if (k === 'month') return { from: monthStart(), to: t };
  if (k === 'lastmonth') { const e = addDays(monthStart(), -1); return { from: e.slice(0, 8) + '01', to: e }; }
  if (k === 'year') return { from: t.slice(0, 4) + '-01-01', to: t };
  if (k === 'all') return { from: '2000-01-01', to: '2099-12-31' };
  return { from: monthStart(), to: t };
}
const PRESETS: [string, string][] = [['today', 'ថ្ងៃនេះ'], ['yesterday', 'ម្សិលមិញ'], ['week', 'សប្ដាហ៍នេះ'], ['month', 'ខែនេះ'], ['lastmonth', 'ខែមុន'], ['year', 'ឆ្នាំនេះ'], ['all', 'ទាំងអស់']];
export function PeriodPicker({ value, onChange, def = 'month' }: { value: Period; onChange: (p: Period) => void; def?: string }) {
  const [k, setK] = useState(def);
  return (
    <>
      <select value={k} onChange={(e) => { setK(e.target.value); if (e.target.value !== 'custom') onChange(periodPreset(e.target.value)); }}>
        {PRESETS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}<option value="custom">កំណត់ខ្លួនឯង</option>
      </select>
      <input type="date" value={value.from} onChange={(e) => { setK('custom'); onChange({ ...value, from: e.target.value }); }} />
      <span className="mut">ដល់</span>
      <input type="date" value={value.to} onChange={(e) => { setK('custom'); onChange({ ...value, to: e.target.value }); }} />
    </>
  );
}
