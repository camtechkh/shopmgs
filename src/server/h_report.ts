import { q, q1, tx, cq } from '@/lib/db';
import { bad, route, str, num, scope, W, HttpError, getSettings, getRate, isDate, today, Ctx, RANK, mutVer } from './core';
import { OUT_JOIN, OUT_EXPR } from './h_trade';
import { services } from './notify';

function range(c: Ctx) {
  const t = today();
  const from = isDate(c.qs('from')) ? c.qs('from') : t.slice(0, 8) + '01';
  const to = isDate(c.qs('to')) ? c.qs('to') : t;
  return { from, to };
}
const ownerClause = (c: Ctx, w: W, alias = 'i') => { if (c.role === 'seller') w.add(`${alias}.seller_id=?`, c.uid); };

/* ---------- dashboard ---------- */
route('GET', 'report/summary', 'viewer', async (c) => {
  const br = scope(c, c.qs('branch'));
  const { from, to } = range(c);
  const base = (type: string) => { const w = new W().add('i.account_id=?', c.aid).add('i.branch_id=any(?)', br).add(`i.type=?`, type).add(`i.status='approved'`).add('i.date between ? and ?', from, to); ownerClause(c, w); return w; };
  const sw = base('sale'), bw = base('buy');
  const [sale, buy, cogs, byDay, top, debt, cash, pending, low] = await Promise.all([
    q1<any>(`select count(*) n, coalesce(sum(i.total),0) total, coalesce(sum(i.paid_eq),0) paid from invoices i ${sw.where}`, sw.p),
    q1<any>(`select count(*) n, coalesce(sum(i.total),0) total from invoices i ${bw.where}`, bw.p),
    q1<any>(`select coalesce(sum(l.cost*l.baseqty),0) cogs from invoice_lines l join invoices i on i.id=l.invoice_id ${sw.where}`, sw.p),
    q(`select i.date::text d, sum(i.total) total, count(*) n from invoices i ${sw.where} group by 1 order by 1`, sw.p),
    q(`select l.name, sum(l.baseqty) qty, sum(l.amount) amount from invoice_lines l join invoices i on i.id=l.invoice_id ${sw.where} group by l.name order by amount desc limit 8`, sw.p),
    (async () => { const w = new W().add('i.account_id=?', c.aid).add('i.branch_id=any(?)', br).add(`i.status='approved'`); ownerClause(c, w);
      return q(`select i.type, coalesce(sum(${OUT_EXPR}) filter (where ${OUT_EXPR}>0.005),0) out,
        coalesce(sum(${OUT_EXPR}) filter (where ${OUT_EXPR}>0.005 and i.due_date<current_date),0) overdue
        from invoices i ${OUT_JOIN} ${w.where} group by i.type`, w.p); })(),
    c.role === 'seller' ? Promise.resolve({ inc: 0, exp: 0 }) :
    q1<any>(`select coalesce(sum(eq) filter (where kind='income'),0) inc, coalesce(sum(eq) filter (where kind='expense'),0) exp from cash_entries where account_id=$1 and branch_id=any($2) and status='approved' and date between $3 and $4`, [c.aid, br, from, to]),
    (async () => { const w = new W().add('i.account_id=?', c.aid).add('i.branch_id=any(?)', br).add(`i.status='pending'`); ownerClause(c, w);
      return q1<any>(`select count(*) n, coalesce(sum(total),0) total from invoices i ${w.where}`, w.p); })(),
    c.role === 'seller' ? Promise.resolve({ n: 0 }) :
    q1<any>(`select count(*) n from (select p.id from products p left join stock_moves m on m.product_id=p.id and m.branch_id=any($2) where p.account_id=$1 and p.kind='stock' and p.active and p.minstock>0 group by p.id having coalesce(sum(m.qty),0)<=p.minstock) x`, [c.aid, br]),
  ]);
  const rec = (debt as any[]).find((d) => d.type === 'sale') || { out: 0, overdue: 0 };
  const pay = (debt as any[]).find((d) => d.type === 'buy') || { out: 0, overdue: 0 };
  return { from, to, sale, buy, cogs: cogs.cogs, profit: sale.total - cogs.cogs, byDay, top, receivable: rec, payable: pay, cash, pending, lowStock: low.n };
});

/* ---------- grouped sales / purchase report ---------- */
const GROUPS: Record<string, string> = {
  day: `i.date::text`, month: `to_char(i.date,'YYYY-MM')`, item: `l.code||' - '||l.name`,
  party: `coalesce(nullif(i.party,''),'(គ្មានឈ្មោះ)')`, branch: `b.name`, seller: `coalesce(nullif(i.seller_name,''),'(មិនស្គាល់)')`,
  pay: `coalesce(nullif(i.pay_method,''),'(មិនបញ្ជាក់)')`, cat: `coalesce(nullif(p.cat,''),'(គ្មានប្រភេទ)')`,
};
route('GET', 'report/group', 'viewer', async (c) => {
  const br = scope(c, c.qs('branch'));
  const { from, to } = range(c);
  const type = c.qs('type') === 'buy' ? 'buy' : 'sale';
  const g = GROUPS[c.qs('by')] || GROUPS.day;
  const w = new W().add('i.account_id=?', c.aid).add('i.branch_id=any(?)', br).add('i.type=?', type).add(`i.status='approved'`).add('i.date between ? and ?', from, to);
  ownerClause(c, w);
  if (c.qs('seller')) w.add('i.seller_id=?', Number(c.qs('seller')));
  const rows = await q(`select ${g} as k, count(distinct i.id) n, coalesce(sum(l.baseqty),0) qty, coalesce(sum(l.amount),0) amount, coalesce(sum(l.cost*l.baseqty),0) cost
    from invoice_lines l join invoices i on i.id=l.invoice_id join branches b on b.id=i.branch_id left join products p on p.id=l.product_id
    ${w.where} group by 1 order by ${['day', 'month'].includes(c.qs('by')) ? '1' : '4 desc'}`, w.p);
  return { from, to, rows };
});

/* ---------- people report: by seller / by branch (admin view) ---------- */
route('GET', 'report/people', 'manager', async (c) => {
  const br = scope(c, c.qs('branch'));
  const { from, to } = range(c);
  const by = c.qs('by') === 'branch' ? 'branch' : 'seller';
  const keyExpr = by === 'seller' ? `coalesce(i.seller_id,0)` : `i.branch_id`;
  const nameExpr = by === 'seller' ? `coalesce(max(nullif(i.seller_name,'')),'(មិនស្គាល់)')` : `max(b.name)`;
  const p = [c.aid, br, from, to];
  const rows = await q(`
    select ${keyExpr} as id, ${nameExpr} as name,
      count(*) filter (where i.status='approved' and i.date between $3 and $4) as n,
      coalesce(sum(i.total) filter (where i.status='approved' and i.date between $3 and $4),0) as sales,
      coalesce(sum(i.paid_eq + coalesce(pp.s,0)) filter (where i.status='approved' and i.date between $3 and $4),0) as collected,
      coalesce(sum(${OUT_EXPR}) filter (where i.status='approved' and ${OUT_EXPR}>0.005),0) as debt,
      coalesce(sum(${OUT_EXPR}) filter (where i.status='approved' and ${OUT_EXPR}>0.005 and i.due_date<current_date),0) as overdue,
      coalesce(sum(${OUT_EXPR}) filter (where i.status='approved' and ${OUT_EXPR}>0.005 and i.due_date>=current_date),0) as not_due,
      coalesce(sum(${OUT_EXPR}) filter (where i.status='approved' and ${OUT_EXPR}>0.005 and i.due_date is null),0) as no_due,
      count(distinct nullif(i.party,'')) filter (where i.status='approved' and ${OUT_EXPR}>0.005) as owing_customers,
      count(*) filter (where i.status='pending') as pending_n,
      coalesce(sum(i.total) filter (where i.status='pending'),0) as pending_total
    from invoices i join branches b on b.id=i.branch_id ${OUT_JOIN}
    where i.account_id=$1 and i.type='sale' and i.branch_id=any($2) and i.status in ('approved','pending')
    group by 1 order by sales desc`, p);
  return { from, to, by, rows };
});
// items sold by a given seller / branch in range
route('GET', 'report/people-items', 'manager', async (c) => {
  const br = scope(c, c.qs('branch'));
  const { from, to } = range(c);
  const w = new W().add('i.account_id=?', c.aid).add('i.branch_id=any(?)', br).add(`i.type='sale'`).add(`i.status='approved'`).add('i.date between ? and ?', from, to);
  if (c.qs('seller')) w.add('coalesce(i.seller_id,0)=?', Number(c.qs('seller')));
  const rows = await q(`select l.code, l.name, max(l.unit) unit, sum(l.baseqty) qty, sum(l.amount) amount from invoice_lines l join invoices i on i.id=l.invoice_id ${w.where} group by l.code,l.name order by amount desc`, w.p);
  return { rows };
});

/* ---------- debts list (receivable / payable, with due-date status) ---------- */
route('GET', 'report/debts', 'viewer', async (c) => {
  const br = scope(c, c.qs('branch'));
  const type = c.qs('type') === 'buy' ? 'buy' : 'sale';
  const w = new W().add('i.account_id=?', c.aid).add('i.branch_id=any(?)', br).add('i.type=?', type).add(`i.status='approved'`).add(`${OUT_EXPR}>0.005`);
  ownerClause(c, w);
  if (c.qs('seller')) w.add('i.seller_id=?', Number(c.qs('seller')));
  const st = c.qs('status');
  if (st === 'overdue') w.add('i.due_date<current_date');
  else if (st === 'due_today') w.add('i.due_date=current_date');
  else if (st === 'not_due') w.add('i.due_date>current_date');
  else if (st === 'no_due') w.add('i.due_date is null');
  const rows = await q(`select i.id,i.inv_no,i.date,i.party,i.phone,i.seller_id,i.seller_name,i.total,i.paid_eq, coalesce(pp.s,0) as paid_later, ${OUT_EXPR} as outstanding,
      i.due_date, (i.due_date - current_date) as days_left, b.name as branch, i.branch_id,
      case when i.due_date is null then 'no_due' when i.due_date<current_date then 'overdue' when i.due_date=current_date then 'due_today' else 'not_due' end as dstatus
    from invoices i join branches b on b.id=i.branch_id ${OUT_JOIN} ${w.where} order by i.due_date nulls last, i.date`, w.p);
  return { rows };
});

/* ---------- closing report ---------- */
route('GET', 'report/closing', 'manager', async (c) => {
  const br = scope(c, c.qs('branch'));
  const { from, to } = range(c);
  const s = await getSettings(c.aid);
  const rate = num(s.rate, 4100) || 4100;
  const P = [c.aid, br, from, to];
  const inv = (t: string) => q1<any>(`select count(*) n, coalesce(sum(total),0) total, coalesce(sum(paid_eq),0) paid_now from invoices where account_id=$1 and branch_id=any($2) and type='${t}' and status='approved' and date between $3 and $4`, P);
  const [sale, buy, cogs, colls, pays, inc, exp, stock, rec, pay, pend] = await Promise.all([
    inv('sale'), inv('buy'),
    q1<any>(`select coalesce(sum(l.cost*l.baseqty),0) v from invoice_lines l join invoices i on i.id=l.invoice_id where i.account_id=$1 and i.branch_id=any($2) and i.type='sale' and i.status='approved' and i.date between $3 and $4`, P),
    q1<any>(`select coalesce(sum(eq),0) v from payments where account_id=$1 and branch_id=any($2) and type='sale' and status='approved' and date between $3 and $4`, P),
    q1<any>(`select coalesce(sum(eq),0) v from payments where account_id=$1 and branch_id=any($2) and type='buy' and status='approved' and date between $3 and $4`, P),
    q(`select etype, sum(eq) v from cash_entries where account_id=$1 and branch_id=any($2) and kind='income' and status='approved' and date between $3 and $4 group by 1 order by 2 desc`, P),
    q(`select etype, sum(eq) v from cash_entries where account_id=$1 and branch_id=any($2) and kind='expense' and status='approved' and date between $3 and $4 group by 1 order by 2 desc`, P),
    q1<any>(`select coalesce(sum(m.qty * (case when p.cur='KHR' then p.cost/${rate} else p.cost end)),0) v from stock_moves m join products p on p.id=m.product_id where m.account_id=$1 and m.branch_id=any($2)`, [c.aid, br]),
    q1<any>(`select coalesce(sum(${OUT_EXPR}),0) v from invoices i ${OUT_JOIN} where i.account_id=$1 and i.branch_id=any($2) and i.type='sale' and i.status='approved' and ${OUT_EXPR}>0.005`, [c.aid, br]),
    q1<any>(`select coalesce(sum(${OUT_EXPR}),0) v from invoices i ${OUT_JOIN} where i.account_id=$1 and i.branch_id=any($2) and i.type='buy' and i.status='approved' and ${OUT_EXPR}>0.005`, [c.aid, br]),
    q1<any>(`select count(*) n from invoices where account_id=$1 and branch_id=any($2) and status='pending' and date between $3 and $4`, P),
  ]);
  const incTot = inc.reduce((a: number, r: any) => a + Number(r.v), 0), expTot = exp.reduce((a: number, r: any) => a + Number(r.v), 0);
  const gross = sale.total - cogs.v;
  const cashIn = sale.paid_now + colls.v + incTot, cashOut = buy.paid_now + pays.v + expTot;
  return {
    from, to, rate, closed_until: s.closed_until || '', sale, buy, cogs: cogs.v, gross, income: inc, expense: exp, incTot, expTot,
    net: gross + incTot - expTot, collections: colls.v, supplierPayments: pays.v, cashIn, cashOut, cashNet: cashIn - cashOut,
    stockValue: stock.v, receivable: rec.v, payable: pay.v, pendingInvoices: pend.n,
  };
});
route('POST', 'closing/close', 'owner', async (c) => {
  if (!isDate(c.body.date)) throw bad('សូមជ្រើសកាលបរិច្ឆេទ');
  const p = await q1<any>(`select count(*) n from invoices where account_id=$1 and status='pending' and date<=$2`, [c.aid, c.body.date]);
  if (p.n > 0) throw bad(`នៅមាន ${p.n} វិក្កយបត្រកំពុងរង់ចាំអនុម័ត មុនថ្ងៃ ${c.body.date} សូមអនុម័ត ឬបដិសេធសិន`);
  await q(`insert into settings(account_id,key,value) values($1,'closed_until',$2) on conflict(account_id,key) do update set value=excluded.value`, [c.aid, c.body.date]);
  return { ok: true };
});
route('POST', 'closing/reopen', 'owner', async (c) => {
  await q(`delete from settings where account_id=$1 and key='closed_until'`, [c.aid]);
  return { ok: true };
});

/* ---------- backup / reset ---------- */
export async function buildBackup(aid: number) {
  const T = (t: string) => q(`select * from ${t} where account_id=$1`, [aid]);
  const [settings, lists, branches, parties, products, invoices, payments, cash_entries, stock_moves, invoice_lines, users] = await Promise.all([
    T('settings'), T('lists'), T('branches'), T('parties'), T('products'), T('invoices'), T('payments'), T('cash_entries'), T('stock_moves'),
    q(`select l.* from invoice_lines l join invoices i on i.id=l.invoice_id where i.account_id=$1`, [aid]),
    q(`select id,name,username,phone,role,status from users where account_id=$1`, [aid]),
  ]);
  return { exported_at: new Date().toISOString(), settings, lists, branches, parties, products, invoices, payments, cash_entries, stock_moves, invoice_lines, users };
}
route('GET', 'backup', 'owner', async (c) => buildBackup(c.aid));
route('POST', 'danger/reset', 'owner', async (c) => {
  if (c.body.confirm !== 'DELETE') throw bad('សូមវាយ DELETE ដើម្បីបញ្ជាក់');
  await tx(async (cl) => {
    await cq(cl, `delete from invoices where account_id=$1`, [c.aid]);
    await cq(cl, `delete from stock_moves where account_id=$1`, [c.aid]);
    await cq(cl, `delete from cash_entries where account_id=$1`, [c.aid]);
    await cq(cl, `delete from counters where account_id=$1`, [c.aid]);
    await cq(cl, `delete from settings where account_id=$1 and key='closed_until'`, [c.aid]);
    if (c.body.products) { await cq(cl, `delete from products where account_id=$1`, [c.aid]); await cq(cl, `delete from parties where account_id=$1`, [c.aid]); }
  });
  return { ok: true };
});

/* ---------- platform admin (super) ---------- */
route('POST', 'admin/demo/create', 'super', async (c) => {
  const { createDemo, DEMO_PASSWORD } = await import('./demo');
  return { results: await createDemo(c.body.only === undefined ? undefined : Number(c.body.only)), password: DEMO_PASSWORD };
});
route('POST', 'admin/demo/delete', 'super', async () => {
  const { deleteDemo } = await import('./demo');
  return { deleted: await deleteDemo() };
});
const TZ = `'Asia/Phnom_Penh'`;
let OV: { v: number; t: number; d: any } | null = null;
route('GET', 'admin/overview', 'super', async (c) => {
  if (OV && OV.v === mutVer() && Date.now() - OV.t < 30000 && !c.qs('fresh')) return OV.d;
  const [tot, roles, accounts, series, recent, online] = await Promise.all([
    q1<any>(`select (select count(*) from accounts) accounts, (select count(*) from accounts where status='active') active_accounts,
      (select count(*) from users where role<>'super') users, (select count(*) from users where role<>'super' and status='active') active_users,
      (select count(*) from users where role<>'super' and last_seen > now() - interval '5 minutes') online,
      (select count(*) from users where role<>'super' and last_login > now() - interval '7 days') active7,
      (select count(*) from users where role<>'super' and last_login > now() - interval '1 day') active1,
      (select count(*) from branches) branches, (select count(*) from invoices) invoices, (select count(*) from products) products,
      (select coalesce(sum(total),0) from invoices where type='sale' and status='approved') sales_total,
      (select count(*) from accounts where created_at > now() - interval '30 days') new30,
      (select count(*) from login_log where event='login' and created_at > now() - interval '1 day') logins1,
      (select count(*) from login_log where event='fail' and created_at > now() - interval '1 day') fails1,
      (select count(*) from activity_log where created_at > now() - interval '1 day') acts1`),
    q(`select role, count(*) n from users where role<>'super' group by 1 order by 2 desc`),
    q(`select a.id,a.name,a.status,a.plan,a.note,a.created_at,a.is_demo,a.slug,
        (select count(*) from users u where u.account_id=a.id) as users,
        (select count(*) from branches b where b.account_id=a.id) as branches,
        (select count(*) from invoices i where i.account_id=a.id) as invoices,
        (select coalesce(sum(total),0) from invoices i where i.account_id=a.id and i.type='sale' and i.status='approved') as sales,
        (select max(last_login) from users u where u.account_id=a.id) as last_login,
        (select count(*) from users u where u.account_id=a.id and u.last_seen > now() - interval '5 minutes') as online,
        (select name||' ('||username||')'||case when phone<>'' then ' '||phone else '' end from users u where u.account_id=a.id and u.role='owner' order by id limit 1) as owner,
        (select last_ip||case when last_geo<>'' then ' · '||last_geo else '' end from users u where u.account_id=a.id and u.role='owner' order by id limit 1) as owner_ip
       from accounts a order by a.id desc`),
    q(`with d as (select generate_series((now() at time zone ${TZ})::date - 29, (now() at time zone ${TZ})::date, '1 day')::date as day)
       select to_char(d.day,'MM-DD') as day,
        (select count(*) from accounts x where x.created_at >= (d.day::timestamp at time zone ${TZ}) and x.created_at < ((d.day+1)::timestamp at time zone ${TZ})) shops,
        (select count(*) from users x where x.role<>'super' and x.created_at >= (d.day::timestamp at time zone ${TZ}) and x.created_at < ((d.day+1)::timestamp at time zone ${TZ})) users,
        (select count(*) from login_log x where x.event='login' and x.created_at >= (d.day::timestamp at time zone ${TZ}) and x.created_at < ((d.day+1)::timestamp at time zone ${TZ})) logins,
        (select count(*) from login_log x where x.event='fail' and x.created_at >= (d.day::timestamp at time zone ${TZ}) and x.created_at < ((d.day+1)::timestamp at time zone ${TZ})) fails,
        (select count(*) from activity_log x where x.created_at >= (d.day::timestamp at time zone ${TZ}) and x.created_at < ((d.day+1)::timestamp at time zone ${TZ})) acts
       from d order by d.day`),
    q(`select * from activity_log order by id desc limit 12`),
    q(`select u.id,u.name,u.username,u.role,a.name as shop,u.last_seen,u.last_ip,u.last_geo,u.last_browser,u.last_os,u.last_device
       from users u left join accounts a on a.id=u.account_id where u.role<>'super' and u.last_seen > now() - interval '5 minutes' order by u.last_seen desc limit 30`),
  ]);
  const d = { tot, roles, accounts, series, recent, online, services: services() };
  OV = { v: mutVer(), t: Date.now(), d };
  return d;
});
route('GET', 'admin/users', 'super', async () =>
  q(`select u.id,u.name,u.username,u.phone,u.role,u.status,u.last_login,u.login_count,u.created_at,a.name as account, u.account_id,
       u.last_seen,u.last_ip,u.last_geo,u.last_browser,u.last_os,u.last_device,u.twofa,u.email,u.email_verified,
       (u.last_seen > now() - interval '5 minutes') as online,
       (select string_agg(b.name, ', ') from user_branches ub join branches b on b.id=ub.branch_id where ub.user_id=u.id) as branches
     from users u left join accounts a on a.id=u.account_id where u.role<>'super' order by u.last_seen desc nulls last, u.last_login desc nulls last limit 2000`));
route('GET', 'admin/branches', 'super', async () =>
  q(`select b.id,b.code,b.name,b.address,b.phone,b.is_main,b.status,b.created_at,a.name as shop,a.id as account_id,
       (select count(*) from user_branches ub where ub.branch_id=b.id) + (select count(*) from users o where o.account_id=b.account_id and o.role='owner') as users,
       (select count(*) from invoices i where i.branch_id=b.id) as invoices,
       (select coalesce(sum(total),0) from invoices i where i.branch_id=b.id and i.type='sale' and i.status='approved') as sales
     from branches b join accounts a on a.id=b.account_id order by b.id desc limit 2000`));
const days = (c: any, def = 7) => Math.min(120, Math.max(1, Number(c.qs('days')) || def));
route('GET', 'admin/logins', 'super', async (c) => {
  const w: string[] = [`l.created_at > now() - ($1 || ' days')::interval`]; const p: any[] = [String(days(c))];
  const ev = c.qs('event'); if (ev) { p.push(ev); w.push(`l.event=$${p.length}`); }
  const u = c.qs('user'); if (u) { p.push(u); w.push(`l.user_id=$${p.length}`); }
  const s = c.qs('q'); if (s) { p.push('%' + s.toLowerCase() + '%'); w.push(`(lower(l.username) like $${p.length} or l.ip like $${p.length} or lower(l.browser) like $${p.length})`); }
  return q(`select l.*, a.name as shop from login_log l left join accounts a on a.id=l.account_id where ${w.join(' and ')} order by l.id desc limit 1000`, p);
});
route('GET', 'admin/activity', 'super', async (c) => {
  const w: string[] = [`l.created_at > now() - ($1 || ' days')::interval`]; const p: any[] = [String(days(c))];
  const ac = c.qs('account'); if (ac) { p.push(ac); w.push(`l.account_id=$${p.length}`); }
  const u = c.qs('user'); if (u) { p.push(u); w.push(`l.user_id=$${p.length}`); }
  const s = c.qs('q'); if (s) { p.push('%' + s.toLowerCase() + '%'); w.push(`(lower(l.username) like $${p.length} or lower(l.label) like $${p.length} or lower(l.shop) like $${p.length} or lower(l.detail) like $${p.length} or l.ip like $${p.length})`); }
  return q(`select l.* from activity_log l where ${w.join(' and ')} order by l.id desc limit 1000`, p);
});
route('GET', 'admin/users/:id/history', 'super', async (c) => {
  const [logins, acts] = await Promise.all([
    q(`select * from login_log where user_id=$1 order by id desc limit 30`, [c.params.id]),
    q(`select * from activity_log where user_id=$1 order by id desc limit 30`, [c.params.id]),
  ]);
  return { logins, acts };
});
route('PUT', 'admin/users/:id/status', 'super', async (c) => {
  const st = c.body.status === 'suspended' ? 'suspended' : 'active';
  const r = await q1<any>(`update users set status=$2 where id=$1 and role<>'super' returning id`, [c.params.id, st]);
  if (!r) throw new HttpError(404, 'រកមិនឃើញអ្នកប្រើ');
  return { ok: true };
});
route('PUT', 'admin/accounts/:id', 'super', async (c) => {
  const b = c.body;
  await q(`update accounts set status=$2, name=coalesce(nullif($3,''),name), note=$4, plan=coalesce(nullif($5,''),plan) where id=$1`,
    [c.params.id, b.status === 'suspended' ? 'suspended' : 'active', str(b.name, 100), str(b.note, 300), str(b.plan, 30)]);
  return { ok: true };
});
route('DELETE', 'admin/accounts/:id', 'super', async (c) => {
  if (c.body.confirm !== 'DELETE' && c.qs('confirm') !== 'DELETE') throw bad('សូមបញ្ជាក់ការលុប');
  await q(`delete from accounts where id=$1`, [c.params.id]);
  return { ok: true };
});
route('PUT', 'admin/users/:id/password', 'super', async (c) => {
  const bcrypt = (await import('bcryptjs')).default;
  const pw = String(c.body.password || '');
  if (pw.length < 6) throw bad('ពាក្យសម្ងាត់យ៉ាងតិច ៦ តួ');
  await q(`update users set password_hash=$2 where id=$1 and role<>'super'`, [c.params.id, await bcrypt.hash(pw, 10)]);
  return { ok: true };
});
