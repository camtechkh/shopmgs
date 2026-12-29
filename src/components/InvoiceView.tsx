'use client';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api, fdate, khr, n0, n2, nq, STATUS_KH, todayStr, usd } from '@/lib/client';
import { elementToImage, printElement } from '@/lib/export';
import { useApp } from './AppProvider';
import { Field, Modal, Tag, confirmKh, useAction } from './ui';
import { InvoiceDoc, PAPER } from './InvoiceDoc';
import { TEMPLATES } from '@/lib/bizTypes';

const money = (v: number, cur: string) => (cur === 'KHR' ? n0(v) + '៛' : '$' + n2(v));

export function PaymentModal({ inv, onClose, onDone }: { inv: any; onClose: () => void; onDone: () => void }) {
  const { rate, settings } = useApp();
  const { busy, run } = useAction();
  const out = Number(inv.outstanding);
  const [f, setF] = useState({ usd: out.toFixed(2), khr: '', method: '', note: '', date: todayStr() });
  const methods = useApp().lists.pay_method || [];
  const eq = (Number(f.usd) || 0) + (Number(f.khr) || 0) / rate;
  const save = async () => { if (await run(() => api('payments', { body: { invoice_id: inv.id, ...f } }), 'បានកត់ត្រាការបង់ប្រាក់')) { onDone(); onClose(); } };
  return (
    <Modal title={(inv.type === 'sale' ? 'ទទួលប្រាក់ជំពាក់ · ' : 'បង់ប្រាក់ជំពាក់ · ') + inv.inv_no} onClose={onClose}
      foot={<><button className="btn" onClick={onClose}>បោះបង់</button><button className="btn pri" disabled={busy} onClick={save}>រក្សាទុក</button></>}>
      <div className="mut" style={{ marginBottom: 8 }}>{inv.party} · នៅជំពាក់ <b className="err">{usd(out)}</b> ({khr(out, rate)})</div>
      <div className="grid g2">
        <Field label="កាលបរិច្ឆេទ"><input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label="វិធីបង់"><select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}><option value="">-</option>{methods.map((m) => <option key={m}>{m}</option>)}</select></Field>
        <Field label="ប្រាក់ដុល្លារ ($)"><input type="number" step="0.01" value={f.usd} onChange={(e) => setF({ ...f, usd: e.target.value })} /></Field>
        <Field label="ប្រាក់រៀល (៛)"><input type="number" step="100" value={f.khr} onChange={(e) => setF({ ...f, khr: e.target.value })} /></Field>
        <Field label="កំណត់ចំណាំ" span={2}><input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
      </div>
      <div style={{ marginTop: 8 }}>សរុបបង់: <b>{usd(eq)}</b> · នៅសល់: <b>{usd(Math.max(0, out - eq))}</b></div>
    </Modal>
  );
}

export function InvoiceView({ id, onClose, onChanged, autoPrint }: { id: number; onClose: () => void; onChanged?: () => void; autoPrint?: boolean }) {
  const { settings, rate, isMgr, canWrite, user, reload } = useApp();
  const { busy, run } = useAction();
  const [inv, setInv] = useState<any>(null);
  const [tpl, setTpl] = useState(settings.tpl || 'a4');
  const [pay, setPay] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const load = useCallback(async () => { setInv(await api('invoices/' + id)); }, [id]);
  useEffect(() => { load().catch(() => onClose()); }, [load, onClose]);
  const printed = useRef(false);
  useEffect(() => { // POS: open the print dialog right after a sale (setting "auto_print")
    if (autoPrint && inv && !printed.current && ref.current) { printed.current = true; setTimeout(() => ref.current && printElement(ref.current, inv.inv_no, PAPER[tpl] || 'A4'), 400); }
  }, [autoPrint, inv, tpl]);
  if (!inv) return <Modal title="វិក្កយបត្រ" onClose={onClose}><div className="empty">កំពុងផ្ទុក...</div></Modal>;
  const changed = () => { onChanged?.(); reload(); load().catch(() => {}); };
  const isSale = inv.type === 'sale';
  const paper = PAPER[tpl] || 'A4';
  const act = (p: string, msg: string, body: any = {}) => run(async () => { await api(p, { method: 'POST', body }); changed(); }, msg);
  const del = async () => { if (!confirmKh('លុបវិក្កយបត្រនេះ? ស្ដុក និងការបង់ប្រាក់ពាក់ព័ន្ធនឹងត្រូវលុបតាម')) return; if (await run(() => api('invoices/' + inv.id, { method: 'DELETE' }), 'បានលុប')) { onChanged?.(); reload(); onClose(); } };
  const paid = Number(inv.paid_eq) + inv.payments.filter((p: any) => p.status === 'approved').reduce((a: number, p: any) => a + Number(p.eq), 0);
  const canDel = isMgr || (inv.created_by === user.id && inv.status !== 'approved');
  return (
    <Modal size="lg" title={<>{isSale ? 'វិក្កយបត្រលក់' : 'វិក្កយបត្រទិញ'} {inv.inv_no} <Tag s={inv.status}>{STATUS_KH[inv.status]}</Tag></>} onClose={onClose}
      foot={<>
        <select style={{ width: 'auto' }} value={tpl} onChange={(e) => setTpl(e.target.value)}>{TEMPLATES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <button className="btn" onClick={() => ref.current && printElement(ref.current, inv.inv_no, paper)}>🖨 បោះពុម្ព / PDF</button>
        <button className="btn" onClick={() => ref.current && elementToImage(ref.current, inv.inv_no)}>🖼 រូបភាព</button>
        {inv.status === 'pending' && isMgr && <>
          <button className="btn ok" disabled={busy} onClick={() => act(`invoices/${inv.id}/approve`, 'បានអនុម័ត · ស្ដុក/ប្រាក់ត្រូវបានកត់ត្រា')}>✔ អនុម័ត</button>
          <button className="btn err" disabled={busy} onClick={() => { const r = prompt('មូលហេតុបដិសេធ?') ; if (r !== null) act(`invoices/${inv.id}/reject`, 'បានបដិសេធ', { reason: r }); }}>✖ បដិសេធ</button></>}
        {inv.status === 'approved' && Number(inv.outstanding) > 0.005 && canWrite && <button className="btn pri" onClick={() => setPay(true)}>{isSale ? '💵 ទទួលប្រាក់' : '💵 បង់ប្រាក់'}</button>}
        {canDel && <button className="btn danger" disabled={busy} onClick={del}>🗑 លុប</button>}
      </>}>
      {inv.status === 'rejected' && <div className="tag err" style={{ marginBottom: 8 }}>បដិសេធ: {inv.reject_reason || '-'}</div>}
      {inv.status === 'pending' && <div className="tag warn" style={{ marginBottom: 8 }}>កំពុងរង់ចាំអនុម័ត — ស្ដុកមិនទាន់កាត់ ហើយប្រាក់មិនទាន់កត់ត្រា</div>}
      <div style={{ overflow: 'auto', background: '#f3f3f3', padding: 8, borderRadius: 8 }}>
        <InvoiceDoc innerRef={ref} inv={inv} settings={settings} tpl={tpl} paid={paid} />
      </div>
      {inv.payments.length > 0 && (
        <div style={{ marginTop: 12 }}><h3>ប្រវត្តិការបង់ប្រាក់</h3>
          <table className="t"><thead><tr><th>កាលបរិច្ឆេទ</th><th className="r">ចំនួន ($ សមមូល)</th><th>វិធី</th><th>ដោយ</th><th>ស្ថានភាព</th></tr></thead>
            <tbody>{inv.payments.map((p: any) => <tr key={p.id}><td>{fdate(p.date)}</td><td className="r">{usd(p.eq)}{p.khr > 0 && <span className="mut"> ({n0(p.khr)}៛)</span>}</td><td>{p.method}</td><td>{p.by}</td><td><Tag s={p.status}>{STATUS_KH[p.status]}</Tag></td></tr>)}</tbody></table>
        </div>)}
      {pay && <PaymentModal inv={inv} onClose={() => setPay(false)} onDone={changed} />}
    </Modal>
  );
}
