import bcrypt from 'bcryptjs';
import { q, q1, tx, cq } from '@/lib/db';
import { SCHEMA } from '@/lib/schema';
import { seedAccount } from './h_auth';

export const DEMO_PASSWORD = 'Demo@1234';
const RATE = 4100;

function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const dayStr = (off: number) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + off); return d.toISOString().slice(0, 10); };
const r4 = (n: number) => Math.round(n * 10000) / 10000;

const PRODUCTS: any[] = [
  { code: 'P001', name: 'ទឹកសុទ្ធ 500ml', cat: 'ភេសជ្ជៈ', unit: 'ដប', pack: 'កេស', packqty: 24, cost: 0.2, price: 0.4, wprice: 0.32 },
  { code: 'P002', name: 'កូកាកូឡា កំប៉ុង', cat: 'ភេសជ្ជៈ', unit: 'កំប៉ុង', pack: 'កេស', packqty: 24, cost: 0.35, price: 0.6, wprice: 0.5 },
  { code: 'P003', name: 'ភេសជ្ជៈថាមពល', cat: 'ភេសជ្ជៈ', unit: 'ដប', pack: 'កេស', packqty: 12, cost: 0.6, price: 1, wprice: 0.85 },
  { code: 'P004', name: 'មីកញ្ចប់', cat: 'អាហារ', unit: 'កញ្ចប់', pack: 'ប្រអប់', packqty: 30, cost: 0.1, price: 0.18, wprice: 0.15 },
  { code: 'P005', name: 'អង្ករក្រអូប ១០គីឡូ', cat: 'អាហារ', unit: 'បាវ', pack: '', packqty: 1, cost: 9, price: 11.5, wprice: 10.5 },
  { code: 'P006', name: 'ប្រេងឆា 1L', cat: 'អាហារ', unit: 'ដប', pack: 'កេស', packqty: 12, cost: 1.8, price: 2.5, wprice: 2.2 },
  { code: 'P007', name: 'ស្ករស', cat: 'អាហារ', unit: 'គីឡូក្រាម', pack: '', packqty: 1, cost: 0.7, price: 1, wprice: 0.9 },
  { code: 'P008', name: 'សាប៊ូលាងដៃ', cat: 'គ្រឿងសំអាង', unit: 'ដុំ', pack: 'ប្រអប់', packqty: 12, cost: 0.5, price: 0.9, wprice: 0.75 },
  { code: 'P009', name: 'ទឹកអប់', cat: 'គ្រឿងសំអាង', unit: 'ដប', pack: '', packqty: 1, cost: 2.5, price: 4.5, wprice: 3.8 },
  { code: 'P010', name: 'ថ្មពិល AA', cat: 'ឧបករណ៍', unit: 'ដុំ', pack: 'ប្រអប់', packqty: 10, cost: 0.3, price: 0.6, wprice: 0.5 },
  { code: 'P011', name: 'នំប៉័ង (តម្លៃរៀល)', cat: 'អាហារ', unit: 'ដុំ', pack: '', packqty: 1, cost: 1000, price: 1500, wprice: 1300, cur: 'KHR' },
  { code: 'S001', name: 'សេវាដឹកជញ្ជូន', cat: 'សេវាកម្ម', unit: 'ដង', pack: '', packqty: 1, cost: 0, price: 2, wprice: 2, kind: 'service' },
  { code: 'S002', name: 'សេវាតម្លើង', cat: 'សេវាកម្ម', unit: 'ដង', pack: '', packqty: 1, cost: 0, price: 5, wprice: 5, kind: 'service' },
];
const CUSTOMERS = ['លោក ចាន់ ដារ៉ា', 'អ្នកស្រី សុខ ម៉ាលី', 'ហាង ស្រីពៅ', 'ភោជនីយដ្ឋាន អង្គរ', 'លោក ហេង សុវណ្ណ', 'ហាងកាហ្វេ ព្រះអាទិត្យ', 'លោកស្រី គឹម ស្រីល័ក្ខ', 'ក្រុមហ៊ុន ដើមឈើ', 'លោក យ៉េង ពិសិដ្ឋ', 'សាលាអន្តរជាតិ ភ្នំពេញ'];
const SUPPLIERS = ['ក្រុមហ៊ុន ផ្គត់ផ្គង់ ខ្មែរ', 'ឃ្លាំង ដុំ ភ្នំពេញ', 'ក្រុមហ៊ុន នាំចូល ថៃ-ខ្មែរ'];

type Pm = Record<string, any>;
async function bulk(cl: any, table: string, cols: string[], rows: any[][]) {
  if (!rows.length) return;
  const vals: any[] = []; const ph = rows.map((r) => '(' + r.map((v) => { vals.push(v); return '$' + vals.length; }).join(',') + ')').join(',');
  await cq(cl, `insert into ${table}(${cols.join(',')}) values ${ph}`, vals);
}

async function mkUsers(cl: any, aid: number, defs: { name: string; username: string; role: string; br: number[]; phone?: string }[]) {
  const hash = await bcrypt.hash(DEMO_PASSWORD, 8);
  const vals: any[] = [aid, hash]; const ph: string[] = [];
  defs.forEach((d) => { vals.push(d.name, d.username, d.phone || '', d.role); const n = vals.length; ph.push(`($1,$${n - 3},$${n - 2},$${n - 1},$2,$${n}, now() - (random()*interval '5 days'), 1+floor(random()*20))`); });
  const rows = await cq(cl, `insert into users(account_id,name,username,phone,password_hash,role,last_login,login_count) values ${ph.join(',')} returning id,username`, vals);
  const byName = new Map<string, number>(rows.map((r: any) => [r.username, r.id]));
  const ub: any[][] = [];
  defs.forEach((d) => d.br.forEach((b) => ub.push([byName.get(d.username), b])));
  await bulk(cl, 'user_branches', ['user_id', 'branch_id'], ub);
  return defs.map((d) => byName.get(d.username) as number);
}

async function buildAccount(cfg: { slug: string; shop: string; seed: number; owner: [string, string]; extraBranches: string[]; staff: { name: string; username: string; role: string; br: number[] }[]; sales: number }) {
  const rand = rng(cfg.seed);
  const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
  return tx(async (cl) => {
    const [a] = await cq(cl, `insert into accounts(name,is_demo,note,slug) values($1,true,'ទិន្នន័យគម្រូ',$2) returning id`, [cfg.shop, cfg.slug]);
    const aid = a.id as number;
    await seedAccount(cl, aid, cfg.shop);
    await cq(cl, `insert into settings(account_id,key,value) values($1,'shop_addr','ផ្លូវលេខ ២៧១ ភ្នំពេញ'),($1,'shop_phone','096 43 88 547') on conflict(account_id,key) do nothing`, [aid]);
    if (cfg.extraBranches.length) await bulk(cl, 'branches', ['account_id', 'code', 'name', 'address'], cfg.extraBranches.map((n, i) => [aid, 'B0' + (i + 2), n, 'ខេត្ត ' + n.replace('សាខា', '')]));
    const brs = await cq(cl, `select id,name from branches where account_id=$1 order by is_main desc,id`, [aid]);
    const bid = brs.map((b: any) => b.id as number);
    const defs = [{ name: cfg.owner[0], username: cfg.owner[1], role: 'owner', br: bid, phone: '012 345 678' }, ...cfg.staff.map((x) => ({ ...x, br: x.br.map((i) => bid[i]) }))];
    const uids = await mkUsers(cl, aid, defs);
    const owner = uids[0];
    const staff: { id: number; role: string; br: number[] }[] = cfg.staff.map((x, i) => ({ id: uids[i + 1], role: x.role, br: x.br.map((j) => bid[j]) }));
    const nameOf = new Map<number, string>(defs.map((d, i) => [uids[i], d.name]));

    // products & parties
    const prows = PRODUCTS.map((p) => [aid, p.code, p.name, p.cat, p.unit, p.pack, p.packqty, p.cost, p.price, p.wprice, p.kind === 'service' ? 0 : 20, p.kind || 'stock', p.cur || 'USD']);
    await bulk(cl, 'products', ['account_id', 'code', 'name', 'cat', 'unit', 'pack', 'packqty', 'cost', 'price', 'wprice', 'minstock', 'kind', 'cur'], prows);
    const prods = await cq(cl, `select * from products where account_id=$1 order by code`, [aid]);
    await bulk(cl, 'parties', ['account_id', 'kind', 'name', 'phone'], [...CUSTOMERS.map((n, i) => [aid, 'customer', n, '012 ' + (100000 + i * 7311)]), ...SUPPLIERS.map((n, i) => [aid, 'supplier', n, '023 ' + (200000 + i * 911)])]);
    const stockP = prods.filter((p: any) => p.kind === 'stock');

    // state
    const stock = new Map<string, number>(); // branch:product
    const key = (b: number, p: number) => b + ':' + p;
    let sNo = 0, bNo = 0;
    const idRows = await cq(cl, `select nextval(pg_get_serial_sequence('invoices','id')) as id from generate_series(1,$1)`, [bid.length * (4 + cfg.sales) + 20]);
    const idPool: number[] = idRows.map((r: any) => Number(r.id)).reverse();
    const INV: any[][] = [], LINES: any[][] = [], MOVES: any[][] = [], CASH: any[][] = [], PAYS: any[][] = [];
    const approvers = (b: number) => [owner, ...staff.filter((s) => s.role === 'manager' && s.br.includes(b)).map((s) => s.id)];

    type L = { p: any; qty: number; pack?: boolean; disc?: number };
    async function invoice(o: { branch: number; type: 'sale' | 'buy'; date: string; party: string; phone?: string; seller: number; lines: L[]; paidFrac: number; due?: string | null; status: string; method?: string; createdBy?: number }) {
      let total = 0;
      const lines = o.lines.map((l) => {
        const base = o.type === 'sale' ? l.p.price : l.p.cost;
        const unitPrice = l.pack ? base * l.p.packqty : base;
        const disc = l.disc || 0;
        const oamount = r4(l.qty * unitPrice * (1 - disc / 100));
        const amount = l.p.cur === 'KHR' ? r4(oamount / RATE) : oamount;
        total += amount;
        return { l, unitPrice, disc, oamount, amount, baseqty: l.pack ? l.qty * l.p.packqty : l.qty, cost: r4(l.p.cur === 'KHR' ? l.p.cost / RATE : l.p.cost) };
      });
      total = r4(total);
      const paid = r4(Math.min(total, total * o.paidFrac));
      const no = o.type === 'sale' ? 'S-' + String(++sNo).padStart(6, '0') : 'B-' + String(++bNo).padStart(6, '0');
      const owing = total - paid > 0.005;
      const approver = approvers(o.branch)[0];
      const inv = { id: idPool.pop() as number };
      INV.push([inv.id, aid, o.branch, no, o.type, o.date, owing || o.party ? o.party : '', o.phone || '', o.seller, nameOf.get(o.seller) || '', o.method || pick(['សាច់ប្រាក់', 'ABA', 'Wing']), rand() < 0.3 ? 'wholesale' : 'retail', total, paid, 0, paid, RATE,
        owing ? o.due : null, o.status, o.createdBy ?? o.seller, o.status === 'pending' ? null : approver, o.status === 'pending' ? null : o.date + 'T10:00:00Z', o.status === 'rejected' ? 'តម្លៃមិនត្រឹមត្រូវ សូមកែ' : '']);
      lines.forEach((x) => LINES.push([inv.id, x.l.p.id, x.l.p.code, x.l.p.name, x.l.pack ? x.l.p.pack : x.l.p.unit, x.l.qty, x.baseqty, x.l.p.cur === 'KHR' ? r4(x.unitPrice / RATE) : x.unitPrice, x.disc, x.amount, x.cost, x.l.p.cur, x.unitPrice, x.oamount]));
      if (o.status === 'approved') {
        lines.filter((x) => x.l.p.kind === 'stock').forEach((x) => {
          MOVES.push([aid, o.branch, x.l.p.id, o.type === 'sale' ? -x.baseqty : x.baseqty, o.type, inv.id, no, o.date + 'T10:00:00Z', approver]);
          stock.set(key(o.branch, x.l.p.id), (stock.get(key(o.branch, x.l.p.id)) || 0) + (o.type === 'sale' ? -x.baseqty : x.baseqty));
        });
      }
      return { id: inv.id as number, total, paid, due: owing ? o.due : null, date: o.date };
    }

    const debtInv: { id: number; branch: number; total: number; paid: number; date: string; type: string; seller: number }[] = [];
    for (const b of bid) {
      const mgr = approvers(b)[1] || owner;
      // opening purchases
      for (const [off, mult] of [[-60, 1], [-24, 0.6]] as [number, number][]) {
        const sup = pick(SUPPLIERS); const half = Math.ceil(stockP.length / 2);
        for (const part of [stockP.slice(0, half), stockP.slice(half)]) {
          const lines = part.map((p: any) => ({ p, qty: p.packqty > 1 ? Math.round((6 + rand() * 8) * mult) : Math.round((40 + rand() * 60) * mult), pack: p.packqty > 1 }));
          const debt = rand() < 0.5;
          const r = await invoice({ branch: b, type: 'buy', date: dayStr(off), party: sup, seller: mgr, lines, paidFrac: debt ? 0.5 : 1, due: dayStr(off + (debt ? (off === -60 ? 50 : 40) : 0)), status: 'approved', method: 'ធនាគារផ្សេង' });
          if (r.due) debtInv.push({ id: r.id, branch: b, total: r.total, paid: r.paid, date: r.date, type: 'buy', seller: mgr });
        }
      }
      // sales
      const sellers = staff.filter((s) => s.br.includes(b) && s.role === 'seller').map((s) => s.id);
      const sellPool = sellers.length ? sellers : [mgr];
      const N = cfg.sales;
      for (let i = 0; i < N; i++) {
        const off = -Math.floor(rand() * 45) + (i >= N - 4 ? 40 : 0); // last 4 are very recent
        const seller = pick([...sellPool, ...sellPool, mgr]);
        const nl = 1 + Math.floor(rand() * 3); const lines: L[] = []; const used = new Set<number>();
        for (let k = 0; k < nl; k++) {
          const p: any = pick(prods.filter((x: any) => !used.has(x.id))); used.add(p.id);
          if (p.kind === 'service') { lines.push({ p, qty: 1 }); continue; }
          const pack = p.packqty > 1 && rand() < 0.25; const qty = pack ? 1 + Math.floor(rand() * 2) : 2 + Math.floor(rand() * 9);
          const base = pack ? qty * p.packqty : qty;
          if ((stock.get(key(b, p.id)) || 0) < base + 5) continue;
          lines.push({ p, qty, pack, disc: rand() < 0.1 ? 5 : 0 });
        }
        if (!lines.length) continue;
        const isNew = i >= N - 4; const bySeller = seller !== mgr && seller !== owner;
        const status = isNew && bySeller ? (i === N - 1 ? 'rejected' : 'pending') : 'approved';
        const named = rand() < 0.65; const owe = rand() < 0.4;
        const date = isNew ? dayStr(-Math.floor(rand() * 2)) : dayStr(off);
        const dueOpts = [-12, -3, 0, 5, 14];
        const r = await invoice({ branch: b, type: 'sale', date, party: named || owe ? pick(CUSTOMERS) : '', seller, lines, paidFrac: owe ? [0, 0.3, 0.5][Math.floor(rand() * 3)] : 1, due: dayStr(Math.max(off, -45) + 0 + 0) && (() => { const d = new Date(); d.setUTCDate(d.getUTCDate() + pick(dueOpts)); return d.toISOString().slice(0, 10); })(), status });
        if (r.due && status === 'approved') debtInv.push({ id: r.id, branch: b, total: r.total, paid: r.paid, date: r.date, type: 'sale', seller });
      }
      // cash entries
      const cash: any[][] = [];
      const exp = ['ជួលទីតាំង', 'ទឹកភ្លើង', 'ប្រាក់ខែ', 'ដឹកជញ្ជូន', 'ផ្សព្វផ្សាយ', 'ជួសជុល'];
      exp.forEach((t, i) => cash.push([aid, b, 'expense', dayStr(-40 + i * 7), t, t + ' ខែនេះ', [60, 25, 90, 15, 20, 12][i], 'USD', [60, 25, 90, 15, 20, 12][i], 'សាច់ប្រាក់', 'approved', mgr, mgr]));
      cash.push([aid, b, 'expense', dayStr(-9), 'ផ្សេងៗ', 'ទិញសម្ភារៈការិយាល័យ', 60000, 'KHR', r4(60000 / RATE), 'សាច់ប្រាក់', 'approved', mgr, mgr]);
      cash.push([aid, b, 'income', dayStr(-15), 'សេវាកម្ម', 'ចំណូលសេវាផ្សេងៗ', 85, 'USD', 85, 'ABA', 'approved', mgr, mgr]);
      cash.push([aid, b, 'income', dayStr(-4), 'ចំណូលផ្សេងៗ', 'លក់កេសទទេ', 30, 'USD', 30, 'សាច់ប្រាក់', 'approved', mgr, mgr]);
      if (sellers[0]) cash.push([aid, b, 'expense', dayStr(0), 'ដឹកជញ្ជូន', 'ថ្លៃសាំងដឹកទំនិញ (រង់ចាំអនុម័ត)', 15, 'USD', 15, 'សាច់ប្រាក់', 'pending', sellers[0], null]);
      CASH.push(...cash);
    }
    // payments on debts: pay about half of the debts partially, 2 pending
    let pendingLeft = 2;
    for (const d of debtInv) {
      if (rand() < 0.45) {
        const remain = d.total - d.paid; const amt = r4(remain * (rand() < 0.5 ? 1 : 0.5));
        const pend = d.type === 'sale' && pendingLeft > 0 && rand() < 0.3 && d.seller !== owner;
        if (pend) pendingLeft--;
        const pdate = d.date > dayStr(-1) ? d.date : dayStr(Math.min(0, -Math.floor(rand() * 5)));
        PAYS.push([aid, d.branch, d.id, d.type, pdate < d.date ? d.date : pdate, amt, 0, amt, 'សាច់ប្រាក់', pend ? 'pending' : 'approved', pend ? d.seller : owner, pend ? null : owner]);
      }
    }
    await bulk(cl, 'invoices', ['id', 'account_id', 'branch_id', 'inv_no', 'type', 'date', 'party', 'phone', 'seller_id', 'seller_name', 'pay_method', 'ptype', 'total', 'paid_usd', 'paid_khr', 'paid_eq', 'rate', 'due_date', 'status', 'created_by', 'approved_by', 'approved_at', 'reject_reason'], INV);
    await bulk(cl, 'invoice_lines', ['invoice_id', 'product_id', 'code', 'name', 'unit', 'qty', 'baseqty', 'price', 'disc', 'amount', 'cost', 'cur', 'oprice', 'oamount'], LINES);
    await bulk(cl, 'stock_moves', ['account_id', 'branch_id', 'product_id', 'qty', 'kind', 'invoice_id', 'ref', 'created_at', 'created_by'], MOVES);
    await bulk(cl, 'cash_entries', ['account_id', 'branch_id', 'kind', 'date', 'etype', 'descr', 'amount', 'cur', 'eq', 'method', 'status', 'created_by', 'approved_by'], CASH);
    await bulk(cl, 'payments', ['account_id', 'branch_id', 'invoice_id', 'type', 'date', 'usd', 'khr', 'eq', 'method', 'status', 'created_by', 'approved_by'], PAYS);
    await cq(cl, `insert into counters(account_id,key,val) values($1,'S',$2),($1,'B',$3) on conflict(account_id,key) do update set val=excluded.val`, [aid, sNo, bNo]);
    return { aid, shop: cfg.shop, branches: bid.length, sales: sNo, purchases: bNo };
  });
}

export async function createDemo(only?: number) {
  const out: any[] = [];
  const specs = [
    { slug: 'demo1', shop: 'ហាងគម្រូ ១ (មួយសាខា)', seed: 11, owner: ['សុខ វិចិត្រ', 'demo1_owner'] as [string, string], extraBranches: [] as string[], sales: 40,
      staff: [{ name: 'ចាន់ ស្រីនុច', username: 'demo1_seller1', role: 'seller', br: [0] }, { name: 'ហេង ដារ៉ា', username: 'demo1_seller2', role: 'seller', br: [0] }] },
    { slug: 'demo2', shop: 'ហាងគម្រូ ២ (បីសាខា)', seed: 22, owner: ['លី សុវណ្ណ', 'demo2_owner'] as [string, string], extraBranches: ['សាខាសៀមរាប', 'សាខាបាត់ដំបង'], sales: 28,
      staff: [
        { name: 'គឹម សុភ័ក្ត្រ', username: 'demo2_mgr_sr', role: 'manager', br: [1] }, { name: 'ឈុន បូរី', username: 'demo2_mgr_btb', role: 'manager', br: [2] },
        { name: 'ម៉ៅ ចន្ធូ', username: 'demo2_seller1', role: 'seller', br: [0] }, { name: 'ពៅ សុធា', username: 'demo2_seller2', role: 'seller', br: [1] },
        { name: 'រិទ្ធ សំណាង', username: 'demo2_seller3', role: 'seller', br: [2] }, { name: 'ជា ស្រីមុំ', username: 'demo2_seller4', role: 'seller', br: [0, 1] },
        { name: 'អ្នកមើលរបាយការណ៍', username: 'demo2_viewer', role: 'viewer', br: [0, 1, 2] }] },
  ];
  for (let si = 0; si < specs.length; si++) {
    if (only !== undefined && only !== si) continue;
    const s = specs[si];
    const exists = await q1(`select 1 from accounts where lower(slug)=$1`, [s.slug]);
    if (exists) { out.push({ shop: s.shop, skipped: true }); continue; }
    out.push(await buildAccount(s));
  }
  return out;
}
export async function deleteDemo() {
  await q(`alter table accounts add column if not exists is_demo boolean not null default false`);
  const r = await q(`delete from accounts where is_demo returning id`);
  if (r.length) { const ids = r.map((x: any) => x.id); await q(`delete from activity_log where account_id=any($1)`, [ids]); await q(`delete from login_log where account_id=any($1)`, [ids]); }
  return r.length;
}
