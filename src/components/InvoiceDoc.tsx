'use client';
import React from 'react';
import { fdate, khr, n0, n2, nq, usd } from '@/lib/client';

const money = (v: number, cur: string) => (cur === 'KHR' ? n0(v) + '៛' : '$' + n2(v));
export const PAPER: Record<string, string> = { a4: 'A4', a5: 'A5', p80: '80mm 297mm', p58: '58mm 297mm', mart: '80mm 297mm' };
const hhmm = (v: any) => (v ? new Date(v).toLocaleTimeString('en-GB', { timeZone: 'Asia/Phnom_Penh', hour: '2-digit', minute: '2-digit' }) : '');

export function InvoiceDoc({ inv, settings, tpl, paid, innerRef }: { inv: any; settings: Record<string, string>; tpl: string; paid: number; innerRef?: React.Ref<HTMLDivElement> }) {
  const isSale = inv.type === 'sale';
  const title = isSale ? 'វិក្កយបត្រលក់' : 'វិក្កយបត្រទិញចូល';
  const rate = Number(inv.rate) || 4100;
  const due = Math.max(0, inv.total - paid);
  const hasDisc = inv.lines.some((l: any) => l.disc > 0);
  const addr = inv.branch_addr || settings.shop_addr || '';
  const phone = inv.branch_phone || settings.shop_phone || '';
  const recvEq = Number(inv.recv_usd || 0) + Number(inv.recv_khr || 0) / rate;
  const applied = Number(inv.paid_usd || 0) + Number(inv.paid_khr || 0) / rate;
  const change = recvEq > applied + 0.005 ? recvEq - applied : 0;
  const save = inv.lines.reduce((a: number, l: any) => a + (l.disc > 0 ? (Number(l.qty) * Number(l.oprice) * l.disc) / 100 / (l.cur === 'KHR' ? rate : 1) : 0), 0);
  const itemsCount = inv.lines.reduce((a: number, l: any) => a + Number(l.qty), 0);

  /* ---------- receipt layouts (80mm / 58mm / supermarket) ---------- */
  if (tpl === 'p80' || tpl === 'p58' || tpl === 'mart') {
    const mart = tpl === 'mart';
    return (
      <div ref={innerRef} className={'inv rc ' + tpl}>
        <div className="c">
          {settings.shop_logo && <img src={settings.shop_logo} alt="" className="rlogo" />}
          <div className="rname">{settings.shop_name}</div>
          {inv.branch && <div>{inv.branch}</div>}
          {addr && <div>{addr}</div>}
          {phone && <div>☎ {phone}</div>}
        </div>
        <div className="dash" />
        <div className="c b">{title}</div>
        <div className="rrow"><span>លេខ</span><b>{inv.inv_no}</b></div>
        <div className="rrow"><span>កាលបរិច្ឆេទ</span><span>{fdate(inv.date)} {hhmm(inv.created_at)}</span></div>
        <div className="rrow"><span>{isSale ? 'អ្នកលក់' : 'អ្នកកត់ត្រា'}</span><span>{inv.seller_name}</span></div>
        {inv.party && <div className="rrow"><span>{isSale ? 'អតិថិជន' : 'អ្នកផ្គត់ផ្គង់'}</span><span>{inv.party}</span></div>}
        <div className="dash" />
        {mart && <div className="rrow rh"><span>ទំនិញ</span><span>ចំនួន × តម្លៃ = សរុប</span></div>}
        {inv.lines.map((l: any, i: number) => (
          <div key={l.id} className="ritem">
            <div>{mart ? `${i + 1}. ` : ''}{l.name}{l.free ? ' (ឥតគិតថ្លៃ)' : ''}</div>
            <div className="rrow sm"><span>{nq(l.qty)} {l.unit} × {money(l.oprice, l.cur)}{l.disc > 0 ? ` (-${l.disc}%)` : ''}</span><b>{money(l.oamount, l.cur)}</b></div>
          </div>
        ))}
        <div className="dash" />
        {mart && <div className="rrow"><span>ចំនួនទំនិញសរុប</span><span>{nq(itemsCount)}</span></div>}
        {mart && save > 0.004 && <div className="rrow"><span>សន្សំបាន (បញ្ចុះតម្លៃ)</span><span>{usd(save)}</span></div>}
        <div className="rrow rtot"><span>សរុប</span><span>{usd(inv.total)}</span></div>
        <div className="rrow"><span></span><span>{khr(inv.total, rate)}</span></div>
        {recvEq > 0 ? <>
          <div className="rrow"><span>ទទួលប្រាក់</span><span>{[Number(inv.recv_usd) > 0 ? usd(inv.recv_usd) : '', Number(inv.recv_khr) > 0 ? n0(inv.recv_khr) + '៛' : ''].filter(Boolean).join(' + ')}</span></div>
          {change > 0 && <div className="rrow b"><span>អាប់ (ប្រាក់សង)</span><span>{usd(change)} / {khr(change, rate)}</span></div>}
        </> : <div className="rrow"><span>បានបង់</span><span>{usd(paid)}</span></div>}
        {due > 0.005 && <div className="rrow b"><span>នៅជំពាក់</span><span>{usd(due)}</span></div>}
        {inv.pay_method && <div className="rrow"><span>វិធីបង់</span><span>{inv.pay_method}</span></div>}
        {inv.due_date && due > 0.005 && <div className="rrow"><span>កំណត់បង់</span><span>{fdate(inv.due_date)}</span></div>}
        <div className="dash" />
        {inv.note && <div className="sm">ចំណាំ: {inv.note}</div>}
        <div className="c" style={{ marginTop: 4 }}>{settings.inv_footer}</div>
        {mart && <div className="c sm" style={{ marginTop: 4 }}>*** សូមរក្សាទុកវិក្កយបត្រនេះ ***</div>}
        <div className="c sm bar">{'║▌│█║▌│║▌█│║▌│█║'}<div>{inv.inv_no}</div></div>
      </div>
    );
  }

  /* ---------- A4 / A5 formal invoice ---------- */
  return (
    <div ref={innerRef} className={'inv doc ' + tpl}>
      <div className="dhead">
        <div className="dshop">
          {settings.shop_logo && <img src={settings.shop_logo} alt="" className="dlogo" />}
          <div><div className="dname">{settings.shop_name}</div>
            {inv.branch && <div>{inv.branch}</div>}{addr && <div>{addr}</div>}{phone && <div>☎ {phone}</div>}</div>
        </div>
        <div className="dtitle"><h2>{title}</h2>
          <div>លេខ: <b>{inv.inv_no}</b></div><div>កាលបរិច្ឆេទ: {fdate(inv.date)}</div>
          {inv.due_date && due > 0.005 && <div>កំណត់{isSale ? 'ទារ' : 'បង់'}: <b>{fdate(inv.due_date)}</b></div>}</div>
      </div>
      <div className="dbill">
        <div><span className="mut">{isSale ? 'អតិថិជន' : 'អ្នកផ្គត់ផ្គង់'}</span><br /><b>{inv.party || '-'}</b>{inv.phone && <><br />ទូរស័ព្ទ: {inv.phone}</>}{inv.addr && <><br />{inv.addr}</>}</div>
        <div style={{ textAlign: 'right' }}><span className="mut">{isSale ? 'អ្នកលក់' : 'អ្នកកត់ត្រា'}</span><br /><b>{inv.seller_name}</b>{inv.pay_method && <><br />វិធីបង់: {inv.pay_method}</>}</div>
      </div>
      <table>
        <thead><tr><th>#</th><th>បរិយាយ</th><th>ឯកតា</th><th className="r">ចំនួន</th><th className="r">តម្លៃ</th>{hasDisc && <th className="r">បញ្ចុះ%</th>}<th className="r">សរុប</th></tr></thead>
        <tbody>{inv.lines.map((l: any, i: number) => (
          <tr key={l.id}><td>{i + 1}</td><td>{l.name}{l.free ? ' (ឥតគិតថ្លៃ)' : ''}</td><td>{l.unit}</td><td className="r">{nq(l.qty)}</td><td className="r">{money(l.oprice, l.cur)}</td>
            {hasDisc && <td className="r">{l.disc || ''}</td>}<td className="r">{money(l.oamount, l.cur)}</td></tr>))}</tbody>
      </table>
      <div className="dfoot">
        <div className="dnote">{inv.note && <div>ចំណាំ: {inv.note}</div>}</div>
        <div className="dtot">
          <div className="sum"><span>សរុបទឹកប្រាក់</span><b>{usd(inv.total)}</b></div>
          <div className="sum mut"><span></span><span>{khr(inv.total, rate)}</span></div>
          <div className="sum"><span>បានបង់</span><span>{usd(paid)}</span></div>
          {change > 0 && <div className="sum"><span>អាប់</span><span>{usd(change)} / {khr(change, rate)}</span></div>}
          <div className="sum dd"><span>នៅជំពាក់</span><b>{usd(due)}</b></div>
        </div>
      </div>
      <div className="dsign"><div>{isSale ? 'អតិថិជន' : 'អ្នកលក់'}<div className="sigline" /></div><div>{isSale ? 'អ្នកលក់' : 'អ្នកទទួល'}<div className="sigline" /></div></div>
      <div className="c" style={{ marginTop: 10 }}>{settings.inv_footer}</div>
    </div>
  );
}
