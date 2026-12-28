'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { Period, PeriodPicker, periodPreset } from '@/components/DataTable';
import { api, fdate, khr, n0, nq, usd } from '@/lib/client';

function Stat({ l, v, s, c }: { l: string; v: string; s?: string; c?: string }) {
  return <div className="stat" style={{ ['--c' as any]: c }}><div className="l">{l}</div><div className="v">{v}</div>{s && <div className="s">{s}</div>}</div>;
}
export default function Dashboard() {
  const app = useApp();
  const [per, setPer] = useState<Period>(periodPreset('month'));
  const [d, setD] = useState<any>(null);
  const load = useCallback(() => api('report/summary', { qs: { branch: app.branch, from: per.from, to: per.to } }).then(setD).catch(() => {}), [app.branch, per]);
  useEffect(() => { load(); }, [load]);
  const r = app.rate;
  const max = d ? Math.max(1, ...d.byDay.map((x: any) => x.total)) : 1;
  const topMax = d ? Math.max(1, ...d.top.map((x: any) => x.amount)) : 1;
  return (
    <div className="grid">
      <div className="toolbar" style={{ margin: 0 }}><PeriodPicker value={per} onChange={setPer} /><span className="sp" />
        {app.canWrite && <Link className="btn pri" href="/sell">🛒 លក់ថ្មី</Link>}{app.isMgr && <Link className="btn" href="/buy">📥 ទិញចូល</Link>}</div>
      {app.isMgr && d?.pending.n > 0 && <Link href="/approvals" className="card" style={{ background: '#fffbeb', borderColor: '#fcd34d' }}>⏳ មាន <b>{d.pending.n}</b> វិក្កយបត្រ ({usd(d.pending.total)}) កំពុងរង់ចាំអនុម័ត — ចុចដើម្បីពិនិត្យ</Link>}
      {!d ? <div className="empty">កំពុងផ្ទុក...</div> : <>
        <div className="grid g4">
          <Stat l="ការលក់" v={usd(d.sale.total)} s={`${d.sale.n} វិក្កយបត្រ · ${khr(d.sale.total, r)}`} />
          {!app.isSeller && <Stat l="ការទិញចូល" v={usd(d.buy.total)} s={`${d.buy.n} វិក្កយបត្រ`} c="#0284c7" />}
          {!app.isSeller && <Stat l="ប្រាក់ចំណេញដុល" v={usd(d.profit)} s={`ថ្លៃដើម ${usd(d.cogs)}`} c="#16a34a" />}
          <Stat l="អតិថិជនជំពាក់" v={usd(d.receivable.out)} s={d.receivable.overdue > 0 ? `ហួសកំណត់ ${usd(d.receivable.overdue)}` : 'មិនមានហួសកំណត់'} c="#dc2626" />
          {!app.isSeller && <Stat l="ជំពាក់អ្នកផ្គត់ផ្គង់" v={usd(d.payable.out)} s={d.payable.overdue > 0 ? `ហួសកំណត់ ${usd(d.payable.overdue)}` : ''} c="#d97706" />}
          {!app.isSeller && <Stat l="ចំណូលផ្សេង" v={usd(d.cash.inc)} c="#0d9488" />}
          {!app.isSeller && <Stat l="ចំណាយ" v={usd(d.cash.exp)} c="#e11d48" />}
          {!app.isSeller && <Stat l="ស្ដុកជិតអស់" v={n0(d.lowStock) + ' មុខ'} s="≤ ចំនួនអប្បបរមា" c="#9333ea" />}
        </div>
        <div className="grid g2" style={{ gridTemplateColumns: '3fr 2fr' }}>
          <div className="card"><h3>ការលក់ប្រចាំថ្ងៃ</h3>
            {!d.byDay.length ? <div className="empty">មិនមានទិន្នន័យ</div> :
              <div className="chart">{d.byDay.map((x: any) => <div key={x.d} className="col" title={`${fdate(x.d)}: ${usd(x.total)}`}><i style={{ height: (x.total / max) * 100 + '%' }} /><small>{x.d.slice(5)}</small></div>)}</div>}
          </div>
          <div className="card"><h3>ទំនិញលក់ដាច់ (តាមទឹកប្រាក់)</h3>
            {!d.top.length ? <div className="empty">មិនមានទិន្នន័យ</div> : d.top.map((t: any) => (
              <div key={t.name} style={{ marginBottom: 8 }}><div className="row"><span>{t.name}</span><span className="sp" /><b>{usd(t.amount)}</b><span className="mut">×{nq(t.qty)}</span></div><div className="bar"><i style={{ width: (t.amount / topMax) * 100 + '%' }} /></div></div>))}
          </div>
        </div>
      </>}
    </div>
  );
}
