'use client';
import { useCallback, useEffect, useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { InvoiceView } from '@/components/InvoiceView';
import { useAction } from '@/components/ui';
import { api, fdate, n0, usd } from '@/lib/client';

export default function Approvals() {
  const app = useApp();
  const { run, busy } = useAction();
  const [d, setD] = useState<any>(null);
  const [view, setView] = useState<number | null>(null);
  const load = useCallback(() => api('approvals', { qs: { branch: app.branch } }).then(setD).catch(() => {}), [app.branch]);
  useEffect(() => { load(); }, [load]);
  const act = (p: string, msg: string, body: any = {}) => run(async () => { await api(p, { method: 'POST', body }); await load(); await app.reload(); }, msg);
  const rej = (p: string) => { const r = prompt('មូលហេតុបដិសេធ? (អាចទុកទទេ)'); if (r !== null) act(p, 'បានបដិសេធ', { reason: r }); };
  if (!d) return <div className="empty">កំពុងផ្ទុក...</div>;
  const none = !d.invoices.length && !d.payments.length && !d.cash.length;
  return (
    <div className="grid">
      {none && <div className="card empty">🎉 មិនមានអ្វីរង់ចាំអនុម័តទេ</div>}
      {d.invoices.length > 0 && <div className="card"><h3>វិក្កយបត្រលក់រង់ចាំអនុម័ត ({d.invoices.length}) — ស្ដុក និងប្រាក់នឹងកត់ត្រាពេលអនុម័ត</h3>
        <div className="tbl-wrap"><table className="t"><thead><tr><th>កាលបរិច្ឆេទ</th><th>លេខ</th><th>អ្នកលក់</th><th>អតិថិជន</th><th>សាខា</th><th>ទំនិញ</th><th className="r">សរុប</th><th className="r">បានបង់</th><th>កំណត់ទារ</th><th></th></tr></thead>
          <tbody>{d.invoices.map((i: any) => <tr key={i.id}><td>{fdate(i.date)}</td><td><a href="#" onClick={(e) => { e.preventDefault(); setView(i.id); }}>{i.inv_no}</a></td><td>{i.seller_name}</td><td>{i.party}</td><td>{i.branch}</td><td style={{ maxWidth: 260 }}>{i.items}</td><td className="r">{usd(i.total)}</td><td className="r">{usd(i.paid_eq)}</td><td>{fdate(i.due_date)}</td>
            <td className="nw"><button className="btn sm ok" disabled={busy} onClick={() => act(`invoices/${i.id}/approve`, 'បានអនុម័ត')}>✔ អនុម័ត</button> <button className="btn sm err" disabled={busy} onClick={() => rej(`invoices/${i.id}/reject`)}>✖</button></td></tr>)}</tbody></table></div></div>}
      {d.payments.length > 0 && <div className="card"><h3>ការទទួលប្រាក់ជំពាក់រង់ចាំអនុម័ត ({d.payments.length})</h3>
        <div className="tbl-wrap"><table className="t"><thead><tr><th>កាលបរិច្ឆេទ</th><th>វិក្កយបត្រ</th><th>អតិថិជន</th><th>ដោយ</th><th className="r">ចំនួន ($)</th><th>វិធី</th><th></th></tr></thead>
          <tbody>{d.payments.map((p: any) => <tr key={p.id}><td>{fdate(p.date)}</td><td>{p.inv_no}</td><td>{p.party}</td><td>{p.by}</td><td className="r">{usd(p.eq)}{p.khr > 0 && <span className="mut"> ({n0(p.khr)}៛)</span>}</td><td>{p.method}</td>
            <td className="nw"><button className="btn sm ok" disabled={busy} onClick={() => act(`payments/${p.id}/approve`, 'បានអនុម័ត')}>✔ អនុម័ត</button> <button className="btn sm err" disabled={busy} onClick={() => rej(`payments/${p.id}/reject`)}>✖</button></td></tr>)}</tbody></table></div></div>}
      {d.cash.length > 0 && <div className="card"><h3>ចំណូល/ចំណាយរង់ចាំអនុម័ត ({d.cash.length})</h3>
        <div className="tbl-wrap"><table className="t"><thead><tr><th>កាលបរិច្ឆេទ</th><th>ប្រភេទ</th><th>ប្រភេទទូទៅ</th><th>ពិពណ៌នា</th><th>ដោយ</th><th className="r">ចំនួន ($)</th><th></th></tr></thead>
          <tbody>{d.cash.map((e: any) => <tr key={e.id}><td>{fdate(e.date)}</td><td>{e.kind === 'income' ? 'ចំណូល' : 'ចំណាយ'}</td><td>{e.etype}</td><td>{e.descr}</td><td>{e.by}</td><td className="r">{usd(e.eq)}</td>
            <td className="nw"><button className="btn sm ok" disabled={busy} onClick={() => act(`cash/${e.id}/approve`, 'បានអនុម័ត')}>✔ អនុម័ត</button> <button className="btn sm err" disabled={busy} onClick={() => rej(`cash/${e.id}/reject`)}>✖</button></td></tr>)}</tbody></table></div></div>}
      {view && <InvoiceView id={view} onClose={() => setView(null)} onChanged={load} />}
    </div>
  );
}
