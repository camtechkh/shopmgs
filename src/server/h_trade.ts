import { q, q1, tx, cq } from '@/lib/db';
import { bad, route, str, num, scope, oneBranch, W, HttpError, getSettings, isDate, today, assertOpen, RANK, Ctx } from './core';
import { stockOf } from './h_catalog';

const r4 = (n: number) => Math.round(n * 10000) / 10000;

/* outstanding of an approved invoice = total - initial paid - approved payments */
export const OUT_JOIN = `left join (select invoice_id, sum(eq) s from payments where status='approved' group by invoice_id) pp on pp.invoice_id=i.id`;
export const OUT_EXPR = `(i.total - i.paid_eq - coalesce(pp.s,0))`;

async function nextNo(cl: any, aid: number, type: string) {
  const key = type === 'sale' ? 'S' : 'B';
  const r = await cq(cl, `insert into counters(account_id,key,val) values($1,$2,1) on conflict(account_id,key) do update set val=counters.val+1 returning val`, [aid, key]);
  return key + '-' + String(r[0].val).padStart(6, '0');
}

async function applyApproval(cl: any, c: Ctx, inv: any, s: Record<string, string>) {
  const lines = await cq(cl, `select l.*, p.kind from invoice_lines l left join products p on p.id=l.product_id where l.invoice_id=$1`, [inv.id]);
  const need = new Map<number, number>();
  for (const l of lines) if (l.product_id && l.kind === 'stock') need.set(l.product_id, (need.get(l.product_id) || 0) + Number(l.baseqty));
  if (inv.type === 'sale' && s.allow_negative !== '1') {
    for (const [pid, qty] of need) {
      const have = await stockOf(cl, inv.account_id, inv.branch_id, pid);
      if (have < qty - 1e-9) {
        const nm = lines.find((l: any) => l.product_id === pid)?.name;
        throw bad(`ស្ដុក "${nm}" មិនគ្រប់គ្រាន់ (មាន ${have} ត្រូវការ ${qty}) មិនអាចអនុម័តបានទេ`);
      }
    }
  }
  for (const [pid, qty] of need)
    await cq(cl, `insert into stock_moves(account_id,branch_id,product_id,qty,kind,invoice_id,ref,created_by) values($1,$2,$3,$4,$5,$6,$7,$8)`,
      [inv.account_id, inv.branch_id, pid, inv.type === 'sale' ? -qty : qty, inv.type, inv.id, inv.inv_no, c.uid]);
  await cq(cl, `update invoices set status='approved', approved_by=$2, approved_at=now(), reject_reason='' where id=$1`, [inv.id, c.uid]);
}

route('POST', 'invoices', 'seller', async (c) => {
  const b = c.body;
  const type = b.type === 'buy' ? 'buy' : 'sale';
  if (type === 'buy' && RANK[c.role] < RANK.manager) throw new HttpError(403, 'មានតែម្ចាស់សាខាទេដែលអាចកត់ត្រាទិញចូល');
  const branch = oneBranch(c, b.branch_id);
  const date = isDate(b.date) ? b.date : today();
  const s = await getSettings(c.aid);
  await assertOpen(c.aid, date, s);
  const rate = num(s.rate, 4100) || 4100;
  const items: any[] = Array.isArray(b.lines) ? b.lines : [];
  if (!items.length) throw bad('សូមបញ្ចូលទំនិញយ៉ាងតិចមួយ');
  const due = isDate(b.due_date) ? b.due_date : null;
  const sellerId = RANK[c.role] >= RANK.manager && b.seller_id ? Number(b.seller_id) : c.uid;
  const seller = await q1<any>(`select id,name from users where id=$1 and account_id=$2`, [sellerId, c.aid]);

  return tx(async (cl) => {
    const ids = items.map((i) => Number(i.product_id));
    const prods = await cq(cl, `select * from products where account_id=$1 and id=any($2)`, [c.aid, ids]);
    const pm = new Map(prods.map((p: any) => [p.id, p]));
    let total = 0;
    const built = items.map((it) => {
      const p: any = pm.get(Number(it.product_id));
      if (!p) throw bad('មានទំនិញមិនត្រឹមត្រូវក្នុងវិក្កយបត្រ');
      const qty = num(it.qty);
      if (qty <= 0) throw bad(`ចំនួនរបស់ "${p.name}" ត្រូវធំជាងសូន្យ`);
      const usePack = it.unit === 'pack' && p.packqty > 1;
      const baseqty = r4(usePack ? qty * p.packqty : qty);
      const disc = Math.min(100, Math.max(0, num(it.disc)));
      const free = !!it.free;
      const price = Math.max(0, num(it.price));
      const oamount = free ? 0 : r4(qty * price * (1 - disc / 100));
      const amount = p.cur === 'KHR' ? r4(oamount / rate) : oamount;
      const costBase = p.cur === 'KHR' ? p.cost / rate : p.cost;
      total += amount;
      return { p, qty, baseqty, price, disc, free, oamount, amount, unit: usePack ? p.pack : p.unit, cost: r4(costBase) };
    });
    total = r4(total);
    const paidUsd = Math.max(0, num(b.paid_usd)), paidKhr = Math.max(0, num(b.paid_khr));
    const paidEq = r4(paidUsd + paidKhr / rate);
    if (paidEq > total + 0.01) throw bad('ប្រាក់បានបង់លើសសរុបវិក្កយបត្រ');
    const owing = total - paidEq > 0.005;
    if (owing && !str(b.party)) throw bad('សូមបញ្ចូលឈ្មោះអតិថិជន/អ្នកផ្គត់ផ្គង់ ពេលមានប្រាក់ជំពាក់');
    const needApproval = type === 'sale' && c.role === 'seller' && s.approve_seller !== '0';
    const no = await nextNo(cl, c.aid, type);
    const [inv] = await cq(cl,
      `insert into invoices(account_id,branch_id,inv_no,type,date,party,phone,addr,seller_id,seller_name,pay_method,ptype,total,paid_usd,paid_khr,paid_eq,rate,due_date,note,status,created_by,recv_usd,recv_khr)
       values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23) returning *`,
      [c.aid, branch, no, type, date, str(b.party, 150), str(b.phone, 30), str(b.addr, 200), seller?.id ?? c.uid, seller?.name ?? c.user.name, str(b.pay_method, 40),
       b.ptype === 'wholesale' ? 'wholesale' : 'retail', total, paidUsd, paidKhr, paidEq, rate, owing ? due : null, str(b.note, 300),
       needApproval ? 'pending' : 'approved', c.uid, Math.max(0, num(b.recv_usd)), Math.max(0, num(b.recv_khr))]);
    for (const l of built)
      await cq(cl, `insert into invoice_lines(invoice_id,product_id,code,name,name_en,unit,qty,baseqty,price,disc,free,amount,cost,cur,oprice,oamount)
        values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
        [inv.id, l.p.id, l.p.code, l.p.name, l.p.name_en, l.unit, l.qty, l.baseqty, l.p.cur === 'KHR' ? r4(l.price / rate) : l.price, l.disc, l.free, l.amount, l.cost, l.p.cur, l.price, l.oamount]);
    if (str(b.party))
      await cq(cl, `insert into parties(account_id,kind,name,phone,addr) values($1,$2,$3,$4,$5) on conflict(account_id,kind,name) do update set phone=case when excluded.phone<>'' then excluded.phone else parties.phone end`,
        [c.aid, type === 'sale' ? 'customer' : 'supplier', str(b.party, 150), str(b.phone, 30), str(b.addr, 200)]);
    if (!needApproval) await applyApproval(cl, c, inv, s);
    return { id: inv.id, inv_no: no, status: needApproval ? 'pending' : 'approved', total };
  });
});

function invFilters(c: Ctx, type?: string) {
  const br = scope(c, c.qs('branch'));
  const w = new W().add('i.account_id=?', c.aid).add('i.branch_id=any(?)', br);
  if (type) w.add('i.type=?', type);
  if (isDate(c.qs('from'))) w.add('i.date>=?', c.qs('from'));
  if (isDate(c.qs('to'))) w.add('i.date<=?', c.qs('to'));
  if (c.qs('status')) w.add('i.status=?', c.qs('status'));
  if (c.qs('seller')) w.add('i.seller_id=?', Number(c.qs('seller')));
  if (c.role === 'seller') w.add('(i.seller_id=? or i.created_by=?)', c.uid, c.uid);
  return w;
}
route('GET', 'invoices', 'viewer', async (c) => {
  const type = c.qs('type') === 'buy' ? 'buy' : 'sale';
  const w = invFilters(c, type);
  return q(`select i.id,i.inv_no,i.type,i.date,i.party,i.phone,i.seller_id,i.seller_name,i.pay_method,i.total,i.paid_eq,i.due_date,i.status,i.note,i.reject_reason,i.created_at,
      b.name as branch, i.branch_id,
      case when i.status='approved' then ${OUT_EXPR} else null end as outstanding,
      (select count(*) from invoice_lines l where l.invoice_id=i.id) as nlines
    from invoices i join branches b on b.id=i.branch_id ${OUT_JOIN} ${w.where} order by i.date desc, i.id desc limit 3000`, w.p);
});
route('GET', 'invoices/:id', 'viewer', async (c) => {
  const w = new W().add('i.id=?', Number(c.params.id)).add('i.account_id=?', c.aid).add('i.branch_id=any(?)', c.branchIds);
  if (c.role === 'seller') w.add('(i.seller_id=? or i.created_by=?)', c.uid, c.uid);
  const inv = await q1<any>(`select i.*, b.name as branch, b.address as branch_addr, b.phone as branch_phone, ${OUT_EXPR} as outstanding
    from invoices i join branches b on b.id=i.branch_id ${OUT_JOIN} ${w.where}`, w.p);
  if (!inv) throw new HttpError(404, 'រកមិនឃើញវិក្កយបត្រ');
  const [lines, payments] = await Promise.all([
    q(`select * from invoice_lines where invoice_id=$1 order by id`, [inv.id]),
    q(`select p.*, u.name as by from payments p left join users u on u.id=p.created_by where p.invoice_id=$1 order by p.id`, [inv.id]),
  ]);
  return { ...inv, lines, payments };
});

async function loadForAction(c: Ctx, id: any) {
  const inv = await q1<any>(`select * from invoices where id=$1 and account_id=$2`, [id, c.aid]);
  if (!inv) throw new HttpError(404, 'រកមិនឃើញវិក្កយបត្រ');
  if (!c.branchIds.includes(inv.branch_id)) throw new HttpError(403, 'អ្នកមិនមានសិទ្ធិលើសាខានេះទេ');
  return inv;
}
route('POST', 'invoices/:id/approve', 'manager', async (c) => {
  const s = await getSettings(c.aid);
  return tx(async (cl) => {
    const inv0 = await loadForAction(c, c.params.id);
    const [inv] = await cq(cl, `select * from invoices where id=$1 for update`, [inv0.id]);
    if (inv.status === 'approved') throw bad('វិក្កយបត្រនេះបានអនុម័តរួចហើយ');
    await assertOpen(c.aid, inv.date, s);
    await applyApproval(cl, c, inv, s);
    return { ok: true };
  });
});
route('POST', 'invoices/:id/reject', 'manager', async (c) => {
  const inv = await loadForAction(c, c.params.id);
  if (inv.status !== 'pending') throw bad('អាចបដិសេធបានតែវិក្កយបត្រដែលកំពុងរង់ចាំ');
  await q(`update invoices set status='rejected', approved_by=$2, approved_at=now(), reject_reason=$3 where id=$1`, [inv.id, c.uid, str(c.body.reason, 200)]);
  return { ok: true };
});
route('DELETE', 'invoices/:id', 'seller', async (c) => {
  const inv = await loadForAction(c, c.params.id);
  const isMgr = RANK[c.role] >= RANK.manager;
  if (!isMgr && !(inv.created_by === c.uid && inv.status !== 'approved')) throw new HttpError(403, 'អ្នកលុបបានតែវិក្កយបត្ររបស់ខ្លួនដែលមិនទាន់អនុម័ត');
  await assertOpen(c.aid, inv.date);
  await q(`delete from invoices where id=$1`, [inv.id]); // lines, stock moves, payments cascade
  return { ok: true };
});

/* ---------- payments on debt ---------- */
route('GET', 'payments', 'viewer', async (c) => {
  const br = scope(c, c.qs('branch'));
  const w = new W().add('p.account_id=?', c.aid).add('p.branch_id=any(?)', br);
  if (c.qs('type')) w.add('p.type=?', c.qs('type'));
  if (c.qs('status')) w.add('p.status=?', c.qs('status'));
  if (isDate(c.qs('from'))) w.add('p.date>=?', c.qs('from'));
  if (isDate(c.qs('to'))) w.add('p.date<=?', c.qs('to'));
  if (c.role === 'seller') w.add('(i.seller_id=? or p.created_by=?)', c.uid, c.uid);
  return q(`select p.*, i.inv_no, i.party, i.seller_name, b.name as branch, u.name as by
    from payments p join invoices i on i.id=p.invoice_id join branches b on b.id=p.branch_id left join users u on u.id=p.created_by
    ${w.where} order by p.date desc, p.id desc limit 3000`, w.p);
});
route('POST', 'payments', 'seller', async (c) => {
  const s = await getSettings(c.aid);
  const rate = num(s.rate, 4100) || 4100;
  const date = isDate(c.body.date) ? c.body.date : today();
  await assertOpen(c.aid, date, s);
  const usd = Math.max(0, num(c.body.usd)), khr = Math.max(0, num(c.body.khr));
  const eq = r4(usd + khr / rate);
  if (eq <= 0) throw bad('សូមបញ្ចូលចំនួនទឹកប្រាក់');
  return tx(async (cl) => {
    const [inv] = await cq(cl, `select * from invoices where id=$1 and account_id=$2 for update`, [Number(c.body.invoice_id), c.aid]);
    if (!inv || !c.branchIds.includes(inv.branch_id)) throw new HttpError(404, 'រកមិនឃើញវិក្កយបត្រ');
    if (inv.status !== 'approved') throw bad('វិក្កយបត្រមិនទាន់អនុម័ត');
    if (c.role === 'seller' && inv.seller_id !== c.uid && inv.created_by !== c.uid) throw new HttpError(403, 'មិនមែនវិក្កយបត្ររបស់អ្នកទេ');
    const [o] = await cq(cl, `select i.total - i.paid_eq - coalesce((select sum(eq) from payments where invoice_id=i.id and status in ('approved','pending')),0) as o from invoices i where i.id=$1`, [inv.id]);
    if (eq > Number(o.o) + 0.01) throw bad(`ចំនួនលើសប្រាក់ជំពាក់ (នៅសល់ ${Number(o.o).toFixed(2)} USD រួមទាំងការបង់កំពុងរង់ចាំ)`);
    const pending = c.role === 'seller';
    await cq(cl, `insert into payments(account_id,branch_id,invoice_id,type,date,usd,khr,eq,method,note,status,created_by,approved_by,approved_at)
      values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
      [c.aid, inv.branch_id, inv.id, inv.type, date, usd, khr, eq, str(c.body.method, 40), str(c.body.note, 200), pending ? 'pending' : 'approved', c.uid, pending ? null : c.uid, pending ? null : new Date()]);
    return { ok: true, status: pending ? 'pending' : 'approved' };
  });
});
async function payAction(c: Ctx) {
  const p = await q1<any>(`select * from payments where id=$1 and account_id=$2`, [c.params.id, c.aid]);
  if (!p) throw new HttpError(404, 'រកមិនឃើញការបង់ប្រាក់');
  if (!c.branchIds.includes(p.branch_id)) throw new HttpError(403, 'អ្នកមិនមានសិទ្ធិលើសាខានេះទេ');
  return p;
}
route('POST', 'payments/:id/approve', 'manager', async (c) => {
  const p = await payAction(c);
  if (p.status !== 'pending') throw bad('ការបង់នេះមិនមែនកំពុងរង់ចាំទេ');
  await assertOpen(c.aid, p.date);
  await q(`update payments set status='approved', approved_by=$2, approved_at=now() where id=$1`, [p.id, c.uid]);
  return { ok: true };
});
route('POST', 'payments/:id/reject', 'manager', async (c) => {
  const p = await payAction(c);
  if (p.status !== 'pending') throw bad('ការបង់នេះមិនមែនកំពុងរង់ចាំទេ');
  await q(`update payments set status='rejected', approved_by=$2, approved_at=now() where id=$1`, [p.id, c.uid]);
  return { ok: true };
});
route('DELETE', 'payments/:id', 'seller', async (c) => {
  const p = await payAction(c);
  if (RANK[c.role] < RANK.manager && !(p.created_by === c.uid && p.status !== 'approved')) throw new HttpError(403, 'គ្មានសិទ្ធិលុប');
  await assertOpen(c.aid, p.date);
  await q(`delete from payments where id=$1`, [p.id]);
  return { ok: true };
});

/* ---------- income / expense ---------- */
route('GET', 'cash', 'viewer', async (c) => {
  const br = scope(c, c.qs('branch'));
  const w = new W().add('e.account_id=?', c.aid).add('e.branch_id=any(?)', br);
  if (c.qs('kind')) w.add('e.kind=?', c.qs('kind'));
  if (c.qs('status')) w.add('e.status=?', c.qs('status'));
  if (isDate(c.qs('from'))) w.add('e.date>=?', c.qs('from'));
  if (isDate(c.qs('to'))) w.add('e.date<=?', c.qs('to'));
  if (c.role === 'seller') w.add('e.created_by=?', c.uid);
  return q(`select e.*, b.name as branch, u.name as by from cash_entries e join branches b on b.id=e.branch_id left join users u on u.id=e.created_by
    ${w.where} order by e.date desc, e.id desc limit 3000`, w.p);
});
route('POST', 'cash', 'seller', async (c) => {
  const s = await getSettings(c.aid);
  const rate = num(s.rate, 4100) || 4100;
  const kind = c.body.kind === 'income' ? 'income' : 'expense';
  const branch = oneBranch(c, c.body.branch_id);
  const date = isDate(c.body.date) ? c.body.date : today();
  await assertOpen(c.aid, date, s);
  const cur = c.body.cur === 'KHR' ? 'KHR' : 'USD';
  const amount = Math.max(0, num(c.body.amount));
  if (amount <= 0) throw bad('សូមបញ្ចូលចំនួនទឹកប្រាក់');
  const pending = c.role === 'seller';
  return q1(`insert into cash_entries(account_id,branch_id,kind,date,etype,descr,amount,cur,eq,method,status,created_by,approved_by,approved_at)
    values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning *`,
    [c.aid, branch, kind, date, str(c.body.etype, 60), str(c.body.descr, 300), amount, cur, r4(cur === 'KHR' ? amount / rate : amount), str(c.body.method, 40),
     pending ? 'pending' : 'approved', c.uid, pending ? null : c.uid, pending ? null : new Date()]);
});
async function cashAction(c: Ctx) {
  const e = await q1<any>(`select * from cash_entries where id=$1 and account_id=$2`, [c.params.id, c.aid]);
  if (!e) throw new HttpError(404, 'រកមិនឃើញ');
  if (!c.branchIds.includes(e.branch_id)) throw new HttpError(403, 'អ្នកមិនមានសិទ្ធិលើសាខានេះទេ');
  return e;
}
route('POST', 'cash/:id/approve', 'manager', async (c) => {
  const e = await cashAction(c);
  if (e.status !== 'pending') throw bad('មិនមែនកំពុងរង់ចាំទេ');
  await assertOpen(c.aid, e.date);
  await q(`update cash_entries set status='approved', approved_by=$2, approved_at=now() where id=$1`, [e.id, c.uid]);
  return { ok: true };
});
route('POST', 'cash/:id/reject', 'manager', async (c) => {
  const e = await cashAction(c);
  if (e.status !== 'pending') throw bad('មិនមែនកំពុងរង់ចាំទេ');
  await q(`update cash_entries set status='rejected', approved_by=$2, approved_at=now() where id=$1`, [e.id, c.uid]);
  return { ok: true };
});
route('DELETE', 'cash/:id', 'seller', async (c) => {
  const e = await cashAction(c);
  if (RANK[c.role] < RANK.manager && !(e.created_by === c.uid && e.status !== 'approved')) throw new HttpError(403, 'គ្មានសិទ្ធិលុប');
  await assertOpen(c.aid, e.date);
  await q(`delete from cash_entries where id=$1`, [e.id]);
  return { ok: true };
});

/* ---------- approvals inbox ---------- */
route('GET', 'approvals', 'manager', async (c) => {
  const br = scope(c, c.qs('branch'));
  const [invoices, payments, cash] = await Promise.all([
    q(`select i.id,i.inv_no,i.type,i.date,i.party,i.seller_name,i.total,i.paid_eq,i.due_date,i.note,b.name as branch,i.created_at,
        (select string_agg(l.name||' ×'||l.qty::float8::text, ', ') from invoice_lines l where l.invoice_id=i.id) as items
       from invoices i join branches b on b.id=i.branch_id where i.account_id=$1 and i.status='pending' and i.branch_id=any($2) order by i.id`, [c.aid, br]),
    q(`select p.*, i.inv_no, i.party, i.total, b.name as branch, u.name as by
       from payments p join invoices i on i.id=p.invoice_id join branches b on b.id=p.branch_id left join users u on u.id=p.created_by
       where p.account_id=$1 and p.status='pending' and p.branch_id=any($2) order by p.id`, [c.aid, br]),
    q(`select e.*, b.name as branch, u.name as by from cash_entries e join branches b on b.id=e.branch_id left join users u on u.id=e.created_by
       where e.account_id=$1 and e.status='pending' and e.branch_id=any($2) order by e.id`, [c.aid, br]),
  ]);
  return { invoices, payments, cash };
});
