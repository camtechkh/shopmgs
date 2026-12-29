import { q, q1, tx, cq } from '@/lib/db';
import { bad, route, str, num, scope, oneBranch, W, HttpError, getSettings, getRate, isDate, today, assertOpen } from './core';

/* ---------- products ---------- */
route('GET', 'products', 'viewer', async (c) => {
  const br = scope(c, c.qs('branch'));
  const rows = await q<any>(
    `select p.id,p.account_id,p.code,p.name,p.name_en,p.cat,p.sub,p.size,p.unit,p.pack,p.packqty,p.cost,p.price,p.wprice,p.minstock,p.expiry,p.kind,p.cur,p.active,p.created_at,
       case when p.img<>'' then '/api/products/'||p.id||'/img?v='||length(p.img) else '' end as img,
       coalesce((select sum(qty) from stock_moves m where m.product_id=p.id and m.branch_id=any($2)),0) as stock
     from products p where p.account_id=$1 order by p.cat, p.name`, [c.aid, br]);
  return rows.map((r) => (c.role === 'seller' || c.role === 'viewer' ? { ...r } : r));
});
function prodFields(b: any) {
  const kind = b.kind === 'service' ? 'service' : 'stock';
  const cur = b.cur === 'KHR' ? 'KHR' : 'USD';
  const code = str(b.code, 40), name = str(b.name, 200);
  if (!code || !name) throw bad('សូមបញ្ចូលកូដ និងឈ្មោះទំនិញ');
  const img = String(b.img || '').startsWith('/api/products/') ? null : String(b.img || ''); // null = keep existing
  if (img && img.length > 300000) throw bad('រូបភាពធំពេក');
  return [code, name, str(b.name_en, 200), str(b.cat, 60), str(b.sub, 60), str(b.size, 40), str(b.unit, 30), str(b.pack, 30),
    Math.max(1, num(b.packqty, 1)), Math.max(0, num(b.cost)), Math.max(0, num(b.price)), Math.max(0, num(b.wprice)), Math.max(0, num(b.minstock)),
    isDate(b.expiry) ? b.expiry : null, kind, cur, img];
}
route('POST', 'products', 'manager', async (c) => {
  const f = prodFields(c.body);
  const r = await q1<any>(
    `insert into products(account_id,code,name,name_en,cat,sub,size,unit,pack,packqty,cost,price,wprice,minstock,expiry,kind,cur,img)
     values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,coalesce($18,'')) returning id,code,name`, [c.aid, ...f]);
  return r;
});
route('PUT', 'products/:id', 'manager', async (c) => {
  const f = prodFields(c.body);
  const r = await q1<any>(
    `update products set code=$3,name=$4,name_en=$5,cat=$6,sub=$7,size=$8,unit=$9,pack=$10,packqty=$11,cost=$12,price=$13,wprice=$14,minstock=$15,expiry=$16,kind=$17,cur=$18,img=coalesce($19,img),active=$20
     where id=$1 and account_id=$2 returning id,code,name`, [c.params.id, c.aid, ...f, c.body.active !== false]);
  if (!r) throw new HttpError(404, 'រកមិនឃើញទំនិញ');
  return r;
});
route('DELETE', 'products/:id', 'manager', async (c) => {
  const used = await q1<any>(`select (select count(*) from invoice_lines where product_id=$1) + (select count(*) from stock_moves where product_id=$1 and kind<>'adjust') as n`, [c.params.id]);
  if (used.n > 0) {
    await q(`update products set active=false where id=$1 and account_id=$2`, [c.params.id, c.aid]);
    return { ok: true, deactivated: true };
  }
  await q(`delete from products where id=$1 and account_id=$2`, [c.params.id, c.aid]);
  return { ok: true };
});
route('POST', 'products/import', 'manager', async (c) => {
  const rows: any[] = Array.isArray(c.body.rows) ? c.body.rows.slice(0, 2000) : [];
  let n = 0;
  await tx(async (cl) => {
    for (const b of rows) {
      let f;
      try { f = prodFields(b); } catch { continue; }
      await cq(cl, `insert into products(account_id,code,name,name_en,cat,sub,size,unit,pack,packqty,cost,price,wprice,minstock,expiry,kind,cur,img)
        values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,coalesce($18,''))
        on conflict(account_id,code) do update set name=excluded.name,cat=excluded.cat,unit=excluded.unit,cost=excluded.cost,price=excluded.price,wprice=excluded.wprice`, [c.aid, ...f]);
      n++;
    }
  });
  return { imported: n };
});

route('GET', 'products/:id/img', 'viewer', async (c) => {
  const r = await q1<any>(`select img from products where id=$1 and account_id=$2`, [c.params.id, c.aid]);
  const m = /^data:([^;]+);base64,(.*)$/s.exec(r?.img || '');
  if (!m) throw new HttpError(404, 'no image');
  return new Response(Buffer.from(m[2], 'base64'), { headers: { 'content-type': m[1], 'cache-control': 'private, max-age=31536000, immutable' } });
});

/* ---------- parties (customers / suppliers) ---------- */
route('GET', 'parties', 'viewer', async (c) => {
  const kind = c.qs('kind') === 'supplier' ? 'supplier' : 'customer';
  return q(`select * from parties where account_id=$1 and kind=$2 order by name`, [c.aid, kind]);
});
route('POST', 'parties', 'seller', async (c) => {
  const kind = c.body.kind === 'supplier' ? 'supplier' : 'customer';
  const name = str(c.body.name, 150);
  if (!name) throw bad('សូមបញ្ចូលឈ្មោះ');
  return q1(`insert into parties(account_id,kind,name,phone,addr) values($1,$2,$3,$4,$5)
    on conflict(account_id,kind,name) do update set phone=excluded.phone, addr=excluded.addr returning *`,
    [c.aid, kind, name, str(c.body.phone, 30), str(c.body.addr, 200)]);
});
route('PUT', 'parties/:id', 'manager', async (c) => {
  return q1(`update parties set name=$3,phone=$4,addr=$5 where id=$1 and account_id=$2 returning *`,
    [c.params.id, c.aid, str(c.body.name, 150), str(c.body.phone, 30), str(c.body.addr, 200)]);
});
route('DELETE', 'parties/:id', 'manager', async (c) => {
  await q(`delete from parties where id=$1 and account_id=$2`, [c.params.id, c.aid]);
  return { ok: true };
});

/* ---------- stock ---------- */
export async function stockOf(cl: any, aid: number, branch: number, product: number): Promise<number> {
  const r = await cq(cl, `select coalesce(sum(qty),0) as s from stock_moves where account_id=$1 and branch_id=$2 and product_id=$3`, [aid, branch, product]);
  return Number(r[0].s);
}
route('GET', 'stock', 'viewer', async (c) => {
  const br = scope(c, c.qs('branch'));
  const prods = await q<any>(`select id,code,name,cat,unit,pack,packqty,cost,price,minstock,cur,kind,active,img,expiry from products where account_id=$1 and kind='stock' order by cat,name`, [c.aid]);
  const mv = await q<any>(`select product_id,branch_id,sum(qty) as qty from stock_moves where account_id=$1 and branch_id=any($2) group by 1,2`, [c.aid, br]);
  const rate = await getRate(c.aid);
  const map = new Map<number, Record<number, number>>();
  mv.forEach((m) => { const o = map.get(m.product_id) || {}; o[m.branch_id] = Number(m.qty); map.set(m.product_id, o); });
  return {
    branches: br,
    rows: prods.map((p) => {
      const by = map.get(p.id) || {};
      const qty = Object.values(by).reduce((a, b) => a + b, 0);
      const costUsd = p.cur === 'KHR' ? p.cost / rate : p.cost;
      return { ...p, qty, by, value: qty * costUsd };
    }),
  };
});
route('GET', 'stock/moves', 'viewer', async (c) => {
  const br = scope(c, c.qs('branch'));
  const w = new W().add('m.account_id=?', c.aid).add('m.branch_id=any(?)', br);
  if (c.qs('product')) w.add('m.product_id=?', Number(c.qs('product')));
  if (isDate(c.qs('from'))) w.add('m.created_at::date>=?', c.qs('from'));
  if (isDate(c.qs('to'))) w.add('m.created_at::date<=?', c.qs('to'));
  return q(`select m.id,m.created_at,m.qty,m.kind,m.ref,m.note,b.name as branch,p.code,p.name,p.unit,u.name as by
    from stock_moves m join products p on p.id=m.product_id join branches b on b.id=m.branch_id left join users u on u.id=m.created_by
    ${w.where} order by m.id desc limit 1000`, w.p);
});
route('POST', 'stock/adjust', 'manager', async (c) => {
  const branch = oneBranch(c, c.body.branch_id);
  const pid = Number(c.body.product_id);
  const p = await q1<any>(`select * from products where id=$1 and account_id=$2 and kind='stock'`, [pid, c.aid]);
  if (!p) throw bad('រកមិនឃើញទំនិញ');
  await tx(async (cl) => {
    let delta = num(c.body.qty);
    if (c.body.mode === 'set') delta = num(c.body.qty) - (await stockOf(cl, c.aid, branch, pid));
    if (!delta) throw bad('ចំនួនមិនមានការប្តូរ');
    await cq(cl, `insert into stock_moves(account_id,branch_id,product_id,qty,kind,note,created_by) values($1,$2,$3,$4,'adjust',$5,$6)`,
      [c.aid, branch, pid, delta, str(c.body.note, 200) || 'កែតម្រូវស្ដុក', c.uid]);
  });
  return { ok: true };
});
route('POST', 'stock/transfer', 'manager', async (c) => {
  const from = oneBranch(c, c.body.from_branch), to = oneBranch(c, c.body.to_branch);
  if (from === to) throw bad('សាខាប្រភព និងគោលដៅត្រូវខុសគ្នា');
  const pid = Number(c.body.product_id), qty = num(c.body.qty);
  if (qty <= 0) throw bad('ចំនួនត្រូវធំជាងសូន្យ');
  const s = await getSettings(c.aid);
  await tx(async (cl) => {
    const p = await cq(cl, `select 1 from products where id=$1 and account_id=$2 and kind='stock'`, [pid, c.aid]);
    if (!p.length) throw bad('រកមិនឃើញទំនិញ');
    if (s.allow_negative !== '1' && (await stockOf(cl, c.aid, from, pid)) < qty) throw bad('ស្ដុកសាខាប្រភពមិនគ្រប់គ្រាន់');
    const note = str(c.body.note, 200) || 'ផ្ទេរស្ដុក';
    await cq(cl, `insert into stock_moves(account_id,branch_id,product_id,qty,kind,note,created_by) values($1,$2,$3,$4,'transfer_out',$5,$6)`, [c.aid, from, pid, -qty, note, c.uid]);
    await cq(cl, `insert into stock_moves(account_id,branch_id,product_id,qty,kind,note,created_by) values($1,$2,$3,$4,'transfer_in',$5,$6)`, [c.aid, to, pid, qty, note, c.uid]);
  });
  return { ok: true };
});
