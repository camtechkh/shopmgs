'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { Period, PeriodPicker, periodPreset } from '@/components/DataTable';
import { confirmKh, useAction } from '@/components/ui';
import { api, fdate, khr, todayStr, usd } from '@/lib/client';
import { elementToImage, printElement } from '@/lib/export';

export default function Closing() {
  const app = useApp();
  const { run, busy } = useAction();
  const [per, setPer] = useState<Period>(periodPreset('month'));
  const [d, setD] = useState<any>(null);
  const [cd, setCd] = useState(todayStr());
  const ref = useRef<HTMLDivElement>(null);
  const load = useCallback(() => api('report/closing', { qs: { branch: app.branch, from: per.from, to: per.to } }).then(setD).catch(() => {}), [app.branch, per]);
  useEffect(() => { load(); }, [load]);
  const row = (l: string, v: number, b = false, c = '') => <tr className={b ? 'b' : ''}><td>{l}</td><td className={'r ' + c}>{usd(v)}</td></tr>;
  const closeBooks = async () => { if (confirmKh(`បិទបញ្ជីដល់ថ្ងៃ ${fdate(cd)}? ប្រតិបត្តិការមុនថ្ងៃនេះនឹងមិនអាចបន្ថែម/លុបបានទេ`) && await run(() => api('closing/close', { body: { date: cd } }), 'បានបិទបញ្ជី')) load(); };
  const reopen = async () => { if (confirmKh('បើកបញ្ជីឡើងវិញ?') && await run(() => api('closing/reopen', { body: {} }), 'បានបើកបញ្ជីឡើងវិញ')) load(); };
  const branchLabel = app.branch === 'all' ? 'គ្រប់សាខា' : app.branchName(Number(app.branch));
  return (
    <div className="grid">
      <div className="toolbar" style={{ margin: 0 }}><PeriodPicker value={per} onChange={setPer} /><span className="sp" />
        <button className="btn" onClick={() => ref.current && printElement(ref.current, 'បិទបញ្ជី')}>🖨 បោះពុម្ព / PDF</button>
        <button className="btn" onClick={() => ref.current && elementToImage(ref.current, 'បិទបញ្ជី_' + per.to)}>🖼 រូបភាព</button></div>
      {!d ? <div className="empty">កំពុងផ្ទុក...</div> : <>
        {d.pendingInvoices > 0 && <div className="tag warn" style={{ padding: '6px 12px' }}>⚠ មាន {d.pendingInvoices} វិក្កយបត្រនៅរង់ចាំអនុម័តក្នុងអំឡុងពេលនេះ — មិនទាន់រួមក្នុងរបាយការណ៍</div>}
        <div className="card"><div ref={ref} className="inv a4" style={{ margin: '0 auto', width: '100%' }}>
          <h2>{app.settings.shop_name}</h2><div style={{ textAlign: 'center' }}>{branchLabel}</div>
          <h2 style={{ marginTop: 6 }}>របាយការណ៍បិទបញ្ជី</h2><div style={{ textAlign: 'center' }}>ចាប់ពី {fdate(d.from)} ដល់ {fdate(d.to)}</div>
          <table><tbody>
            <tr><th colSpan={2}>១. ការលក់ និងចំណេញ</th></tr>
            {row(`ការលក់សរុប (${d.sale.n} វិក្កយបត្រ)`, d.sale.total)}{row('ថ្លៃដើមទំនិញលក់', -d.cogs)}{row('ប្រាក់ចំណេញដុល', d.gross, true)}
            {row('បូក: ចំណូលផ្សេងៗ', d.incTot)}
            {d.income.map((i: any) => <tr key={'i' + i.etype}><td style={{ paddingLeft: 24 }}>• {i.etype || 'ផ្សេងៗ'}</td><td className="r">{usd(i.v)}</td></tr>)}
            {row('ដក: ចំណាយ', -d.expTot)}
            {d.expense.map((i: any) => <tr key={'e' + i.etype}><td style={{ paddingLeft: 24 }}>• {i.etype || 'ផ្សេងៗ'}</td><td className="r">{usd(i.v)}</td></tr>)}
            {row('ប្រាក់ចំណេញសុទ្ធ', d.net, true, d.net < 0 ? 'err' : 'ok')}
            <tr><th colSpan={2}>២. លំហូរសាច់ប្រាក់</th></tr>
            {row('ទទួលពីការលក់ (បង់ភ្លាមៗ)', d.sale.paid_now)}{row('ទទួលប្រាក់ជំពាក់ពីអតិថិជន', d.collections)}{row('ចំណូលផ្សេងៗ', d.incTot)}{row('សរុបចូល', d.cashIn, true)}
            {row('បង់ពេលទិញចូល', d.buy.paid_now)}{row('បង់ជំពាក់អ្នកផ្គត់ផ្គង់', d.supplierPayments)}{row('ចំណាយ', d.expTot)}{row('សរុបចេញ', d.cashOut, true)}
            {row('សាច់ប្រាក់សុទ្ធ', d.cashNet, true, d.cashNet < 0 ? 'err' : 'ok')}
            <tr><th colSpan={2}>៣. សមតុល្យ (គិតមកដល់ពេលនេះ)</th></tr>
            {row('ទិញចូលក្នុងអំឡុងពេល', d.buy.total)}{row('តម្លៃស្ដុកនៅសល់ (តាមតម្លៃដើម)', d.stockValue)}{row('អតិថិជនជំពាក់យើង', d.receivable)}{row('យើងជំពាក់អ្នកផ្គត់ផ្គង់', d.payable)}
          </tbody></table>
          <div className="mut" style={{ fontSize: 11 }}>អត្រា: $1 = {d.rate.toLocaleString()}៛ · សាច់ប្រាក់សុទ្ធ {khr(d.cashNet, d.rate)}</div>
          <div style={{ display: 'flex', justifyContent: 'space-around', marginTop: 28 }}><div className="c">អ្នកធ្វើ<br /><br /><br />.........</div><div className="c">អ្នកត្រួតពិនិត្យ<br /><br /><br />.........</div></div>
        </div></div>
        {app.isOwner && (
          <div className="card"><h3>🔒 បិទបញ្ជី (ចាក់សោទិន្នន័យ)</h3>
            <div className="mut" style={{ marginBottom: 8 }}>{d.closed_until ? <>បានបិទបញ្ជីដល់ថ្ងៃ <b>{fdate(d.closed_until)}</b> — មិនអាចបន្ថែម/លុប/អនុម័តប្រតិបត្តិការក្នុង ឬមុនថ្ងៃនេះបានទេ</> : 'មិនទាន់បានបិទបញ្ជីទេ'}</div>
            <div className="row"><input type="date" style={{ width: 'auto' }} value={cd} onChange={(e) => setCd(e.target.value)} /><button className="btn pri" disabled={busy} onClick={closeBooks}>បិទបញ្ជីដល់ថ្ងៃនេះ</button>
              {d.closed_until && <button className="btn" disabled={busy} onClick={reopen}>បើកបញ្ជីឡើងវិញ</button>}</div></div>)}
      </>}
    </div>
  );
}
