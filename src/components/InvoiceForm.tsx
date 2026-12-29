'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { addDays, api, khr, n0, n2, nq, todayStr, usd } from '@/lib/client';
import { useApp } from './AppProvider';
import { Field, useAction, useToast } from './ui';
import { InvoiceView } from './InvoiceView';

type Line = { pid: number; qty: number; unit: 'base' | 'pack'; price: number; disc: number; free: boolean };

export function InvoiceForm({ type }: { type: 'sale' | 'buy' }) {
  const app = useApp();
  const { rate, settings, lists, isMgr, isSeller, branches, user } = app;
  const toast = useToast();
  const { busy, run } = useAction();
  const isSale = type === 'sale';
  const [branchId, setBranchId] = useState<number>(app.branchOne);
  useEffect(() => { if (app.branch !== 'all') setBranchId(Number(app.branch)); }, [app.branch]);
  const [prods, setProds] = useState<any[]>([]);
  const [parties, setParties] = useState<any[]>([]);
  const [team, setTeam] = useState<any[]>([]);
  const [q, setQ] = useState(''); const [cat, setCat] = useState('');
  const [cart, setCart] = useState<Line[]>([]);
  const mkForm = () => ({ date: todayStr(), party: '', phone: '', addr: '', ptype: 'retail', pay_method: '', recv_usd: '', recv_khr: '', due_date: addDays(todayStr(), Number(settings.default_due_days) || 7), note: '', seller_id: '' });
  const [f, setF] = useState(mkForm());
  const [view, setView] = useState<number | null>(null);
  const [printNow, setPrintNow] = useState(false);
  const loadProds = () => api<any[]>('products', { qs: { branch: branchId } }).then((r) => setProds(r.filter((p) => p.active)));
  useEffect(() => { if (branchId) loadProds().catch(() => {}); /* eslint-disable-next-line */ }, [branchId]);
  useEffect(() => { api<any[]>('parties', { qs: { kind: isSale ? 'customer' : 'supplier' } }).then(setParties).catch(() => {}); }, [isSale]);
  useEffect(() => { if (isMgr) api<any[]>('users').then((u) => setTeam(u.filter((x) => x.status === 'active'))).catch(() => {}); }, [isMgr]);

  const pm = useMemo(() => new Map(prods.map((p) => [p.id, p])), [prods]);
  const cats = useMemo(() => Array.from(new Set(prods.map((p) => p.cat).filter(Boolean))), [prods]);
  const shown = prods.filter((p) => (!cat || p.cat === cat) && (!q || (p.name + p.code + (p.name_en || '')).toLowerCase().includes(q.toLowerCase())));
  const unitPrice = (p: any, ptype = f.ptype) => (isSale ? (ptype === 'wholesale' && p.wprice > 0 ? p.wprice : p.price) : p.cost);

  const add = (p: any) => setCart((c) => {
    const i = c.findIndex((x) => x.pid === p.id && !x.free);
    if (i >= 0) return c.map((x, j) => (j === i ? { ...x, qty: x.qty + 1 } : x));
    return [...c, { pid: p.id, qty: 1, unit: 'base', price: unitPrice(p), disc: 0, free: false }];
  });
  const upd = (i: number, patch: Partial<Line>) => setCart((c) => c.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const setUnit = (i: number, unit: 'base' | 'pack') => {
    const l = cart[i], p = pm.get(l.pid); if (!p) return;
    const base = unitPrice(p);
    upd(i, { unit, price: unit === 'pack' ? +(base * p.packqty).toFixed(4) : base });
  };
  useEffect(() => { // re-price when retail/wholesale changes
    setCart((c) => c.map((l) => { const p = pm.get(l.pid); if (!p) return l; const b = unitPrice(p); return { ...l, price: l.unit === 'pack' ? +(b * p.packqty).toFixed(4) : b }; }));
    // eslint-disable-next-line
  }, [f.ptype]);

  const lineUsd = (l: Line) => { const p = pm.get(l.pid); if (!p || l.free) return 0; const o = l.qty * l.price * (1 - l.disc / 100); return p.cur === 'KHR' ? o / rate : o; };
  const total = cart.reduce((a, l) => a + lineUsd(l), 0);
  const recvUsd = Number(f.recv_usd) || 0, recvKhr = Number(f.recv_khr) || 0;
  const recvEq = recvUsd + recvKhr / rate;
  const paid = Math.min(total, recvEq);                       // amount applied to the invoice
  const debt = Math.max(0, total - recvEq);
  const change = Math.max(0, recvEq - total);                 // លុយអាប់ (change to give back)
  const changeKhr = Math.round((change * rate) / 100) * 100;  // rounded to 100៛
  // net cash kept = received − change (change is taken from the USD first, then KHR)
  const applied = () => { let u = recvUsd, k = recvKhr, ch = change; const fromU = Math.min(u, ch); u -= fromU; ch -= fromU; k = Math.max(0, k - ch * rate); return { u: +u.toFixed(2), k: Math.round(k) }; };
  const needApproval = isSale && isSeller && settings.approve_seller !== '0';

  const submit = async () => {
    if (!cart.length) return toast('សូមជ្រើសទំនិញយ៉ាងតិចមួយ', 'err');
    const r = await run(() => api<any>('invoices', { body: { type, branch_id: branchId, ...f, paid_usd: applied().u, paid_khr: applied().k, seller_id: f.seller_id || undefined, lines: cart.map((l) => ({ product_id: l.pid, qty: l.qty, unit: l.unit, price: l.price, disc: l.disc, free: l.free })) } }));
    if (r) {
      toast(r.status === 'pending' ? `បានកត់ត្រា ${r.inv_no} — រង់ចាំអនុម័ត` : `បានរក្សាទុក ${r.inv_no}`, 'ok');
      setCart([]); setF(mkForm()); loadProds(); app.reload(); setView(r.id); setPrintNow(settings.auto_print === '1');
    }
  };
  const fillFull = () => setF({ ...f, recv_usd: total.toFixed(2), recv_khr: '' });
  const addCash = (cur: 'usd' | 'khr', v: number) => setF((x) => ({ ...x, [cur === 'usd' ? 'recv_usd' : 'recv_khr']: String((Number(cur === 'usd' ? x.recv_usd : x.recv_khr) || 0) + v) }));
  // keyboard: Enter in search adds the exact code match, or the only/first result
  const onSearchEnter = (e: React.KeyboardEvent) => {
    if (e.key !== 'Enter' || !q.trim()) return;
    const ex = prods.find((p) => p.code.toLowerCase() === q.trim().toLowerCase()) || (shown.length ? shown[0] : null);
    if (ex) { add(ex); setQ(''); }
  };
  const [cur, setCur] = useState<'usd' | 'khr'>('usd');

  return (
    <div>
      {needApproval && <div className="tag warn" style={{ marginBottom: 10, padding: '4px 12px' }}>⏳ ការលក់របស់អ្នកនឹងរង់ចាំការអនុម័តពីម្ចាស់សាខា/Admin ទើបកាត់ស្ដុក និងកត់ត្រាប្រាក់</div>}
      <div className="pos">
        <div className="card">
          <div className="toolbar">
            <input className="search" placeholder="🔍 ស្វែងរកទំនិញ ឬស្កែនកូដ រួចចុច Enter..." value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onSearchEnter} autoFocus />
                        {branches.length > 1 && <select value={branchId} onChange={(e) => setBranchId(Number(e.target.value))}>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>}
          </div>
          <div className="chips"><span className={'chip ' + (!cat ? 'on' : '')} onClick={() => setCat('')}>ទាំងអស់</span>{cats.map((c) => <span key={c} className={'chip ' + (cat === c ? 'on' : '')} onClick={() => setCat(c)}>{c}</span>)}</div>
          <div className="pgrid">
            {shown.map((p) => {
              const low = isSale && p.kind === 'stock' && p.stock <= 0;
              return (
                <div key={p.id} className="pcard" onClick={() => add(p)} title={p.name}>
                  <div className="im">{p.img ? <img src={p.img} alt="" /> : p.kind === 'service' ? '🛠' : '📦'}</div>
                  <div className="in">
                    <div className="nm">{p.name}</div>
                    <div className="pr">{p.cur === 'KHR' ? n0(unitPrice(p)) + '៛' : usd(unitPrice(p))}</div>
                    <div className="mut" style={{ fontSize: 12 }}>{p.kind === 'service' ? 'សេវាកម្ម' : <span className={low ? 'err' : ''}>ស្ដុក {nq(p.stock)} {p.unit}</span>}</div>
                  </div>
                </div>
              );
            })}
            {!shown.length && <div className="empty" style={{ gridColumn: '1/-1' }}>មិនមានទំនិញ — សូមបន្ថែមក្នុងម៉ឺនុយ "ទំនិញ & សេវា"</div>}
          </div>
        </div>

        <div className="card posbox">
          <h3>{isSale ? '🛒 វិក្កយបត្រលក់' : '📥 វិក្កយបត្រទិញចូល'}</h3>
          <div className="grid g2" style={{ marginBottom: 10 }}>
            <Field label="កាលបរិច្ឆេទ"><input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
            {isSale && <Field label="តម្លៃ"><select value={f.ptype} onChange={(e) => setF({ ...f, ptype: e.target.value })}><option value="retail">លក់រាយ</option><option value="wholesale">លក់ដុំ</option></select></Field>}
            <Field label={isSale ? 'អតិថិជន' : 'អ្នកផ្គត់ផ្គង់'}>
              <input list="parties" value={f.party} onChange={(e) => { const p = parties.find((x) => x.name === e.target.value); setF({ ...f, party: e.target.value, phone: p?.phone || f.phone, addr: p?.addr || f.addr }); }} placeholder="ឈ្មោះ (មិនបំពាក់ ប្រសិនបើបង់ពេញ)" />
              <datalist id="parties">{parties.map((p) => <option key={p.id} value={p.name} />)}</datalist>
            </Field>
            <Field label="ទូរស័ព្ទ"><input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
            {isSale && isMgr && <Field label="អ្នកលក់" span={2}><select value={f.seller_id} onChange={(e) => setF({ ...f, seller_id: e.target.value })}><option value="">ខ្លួនខ្ញុំ ({user.name})</option>{team.filter((t) => t.role === 'seller' || t.role === 'manager' || t.role === 'owner').map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>}
          </div>
          <div className="cartbox">
            {!cart.length && <div className="empty">ចុចលើទំនិញដើម្បីបន្ថែម</div>}
            {cart.map((l, i) => {
              const p = pm.get(l.pid); if (!p) return null;
              const over = isSale && p.kind === 'stock' && (l.unit === 'pack' ? l.qty * p.packqty : l.qty) > p.stock;
              return (
                <div key={i} style={{ borderBottom: '1px dashed var(--bd)', padding: '6px 0' }}>
                  <div className="cart-row" style={{ borderBottom: 0, padding: 0 }}>
                    <div><b>{p.name}</b>{over && <span className="tag err" style={{ marginLeft: 6 }}>លើសស្ដុក</span>}</div>
                    <input type="number" min="0" step="any" value={l.qty} onChange={(e) => upd(i, { qty: Number(e.target.value) })} />
                    <div className="r b">{p.cur === 'KHR' ? n0(l.free ? 0 : l.qty * l.price * (1 - l.disc / 100)) + '៛' : usd(lineUsd(l))}</div>
                    <button className="x" onClick={() => setCart(cart.filter((_, j) => j !== i))}>×</button>
                  </div>
                  <div className="row" style={{ gap: 6, marginTop: 3, fontSize: 12.5 }}>
                    <select style={{ width: 'auto', padding: '1px 6px' }} value={l.unit} onChange={(e) => setUnit(i, e.target.value as any)}>
                      <option value="base">{p.unit || 'ឯកតា'}</option>{p.packqty > 1 && <option value="pack">{p.pack || 'កេស'} (×{p.packqty})</option>}
                    </select>
                    <span className="mut">តម្លៃ{p.cur === 'KHR' ? '៛' : '$'}</span>
                    <input style={{ width: 80, padding: '1px 6px' }} type="number" step="any" value={l.price} onChange={(e) => upd(i, { price: Number(e.target.value) })} />
                    {isSale && <><span className="mut">-%</span><input style={{ width: 54, padding: '1px 6px' }} type="number" value={l.disc || ''} onChange={(e) => upd(i, { disc: Number(e.target.value) })} />
                      <label className="row" style={{ gap: 3 }}><input type="checkbox" checked={l.free} onChange={(e) => upd(i, { free: e.target.checked })} />ឥតគិតថ្លៃ</label></>}
                  </div>
                </div>
              );
            })}
          </div>
          <div style={{ marginTop: 10 }}>
            <div className="totbox"><div className="l">សរុបត្រូវបង់</div><div className="v">{usd(total)}</div><div className="k">{khr(total, rate)}</div></div>
            <div className="seg"><button className={cur === 'usd' ? 'on' : ''} onClick={() => setCur('usd')}>💵 ដុល្លារ ($)</button><button className={cur === 'khr' ? 'on' : ''} onClick={() => setCur('khr')}>៛ រៀល</button></div>
            <div className="quick">
              {(cur === 'usd' ? [1, 2, 5, 10, 20, 50, 100] : [1000, 2000, 5000, 10000, 20000, 50000, 100000]).map((v) => <button key={v} className="btn sm" onClick={() => addCash(cur, v)}>+{cur === 'usd' ? '$' + v : n0(v) + '៛'}</button>)}
              <button className="btn sm pri" onClick={fillFull} disabled={!total}>បង់ពេញ</button>
            </div>
            <div className="grid g2" style={{ marginTop: 6 }}>
              <Field label={isSale ? 'ទទួលប្រាក់ ($)' : 'បានបង់ ($)'}><input type="number" step="0.01" inputMode="decimal" value={f.recv_usd} onChange={(e) => setF({ ...f, recv_usd: e.target.value })} /></Field>
              <Field label={isSale ? 'ទទួលប្រាក់ (៛)' : 'បានបង់ (៛)'}><input type="number" step="100" inputMode="numeric" value={f.recv_khr} onChange={(e) => setF({ ...f, recv_khr: e.target.value })} /></Field>
            </div>
            {change > 0.004 && <div className="changebox"><span>💰 លុយអាប់ (សងអតិថិជន)</span><b>{usd(change)} <span className="mut">≈</span> {n0(changeKhr)}៛</b></div>}
            <Field label="វិធីបង់"><select value={f.pay_method} onChange={(e) => setF({ ...f, pay_method: e.target.value })}><option value="">-</option>{(lists.pay_method || []).map((m) => <option key={m}>{m}</option>)}</select></Field>
            {debt > 0.005 && (
              <div className="card" style={{ background: '#fff7ed', marginTop: 8, padding: 10 }}>
                <div className="sum"><span>នៅជំពាក់</span><b className="err">{usd(debt)} ({khr(debt, rate)})</b></div>
                <Field label={isSale ? 'ថ្ងៃកំណត់ទារប្រាក់' : 'ថ្ងៃកំណត់បង់ប្រាក់'}><input type="date" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} /></Field>
                {!f.party && <div className="err" style={{ fontSize: 12 }}>⚠ សូមបញ្ចូលឈ្មោះ{isSale ? 'អតិថិជន' : 'អ្នកផ្គត់ផ្គង់'}</div>}
              </div>
            )}
            <Field label="កំណត់ចំណាំ"><input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn" onClick={() => { setCart([]); setF(mkForm()); }}>សម្អាត</button>
              <button className="btn pri sp" style={{ justifyContent: 'center' }} disabled={busy || !cart.length} onClick={submit}>{busy ? 'កំពុងរក្សាទុក...' : needApproval ? '📤 បញ្ជូនដើម្បីអនុម័ត' : '💾 រក្សាទុក'}</button>
            </div>
          </div>
        </div>
      </div>
      {view && <InvoiceView id={view} autoPrint={printNow} onClose={() => { setView(null); setPrintNow(false); }} />}
    </div>
  );
}
