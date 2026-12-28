'use client';
import { useCallback, useEffect, useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { Col, DataTable } from '@/components/DataTable';
import { Field, Modal, Tag, confirmKh, useAction } from '@/components/ui';
import { api, n0, n2, nq, resizeImage } from '@/lib/client';

const blank = { code: '', name: '', name_en: '', cat: '', sub: '', size: '', unit: '', pack: '', packqty: 1, cost: 0, price: 0, wprice: 0, minstock: 0, expiry: '', kind: 'stock', cur: 'USD', img: '', active: true };

export default function Products() {
  const app = useApp();
  const { run, busy } = useAction();
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [edit, setEdit] = useState<any>(null);
  const [cat, setCat] = useState('');
  const load = useCallback(async () => { setLoading(true); try { setRows(await api('products', { qs: { branch: app.branch } })); } catch {} setLoading(false); }, [app.branch]);
  useEffect(() => { load(); }, [load]);
  const L = app.lists;
  const save = async () => {
    const e = edit;
    if (await run(() => api(e.id ? 'products/' + e.id : 'products', { method: e.id ? 'PUT' : 'POST', body: e }), 'បានរក្សាទុក')) { setEdit(null); load(); }
  };
  const del = async (r: any) => { if (!confirmKh(`លុប "${r.name}"?`)) return; const x = await run(() => api<any>('products/' + r.id, { method: 'DELETE' })); if (x) { app.reload(); load(); } };
  const cols: Col<any>[] = [
    { key: 'img', label: '', noExport: true, render: (r) => r.img ? <img src={r.img} alt="" style={{ width: 34, height: 34, borderRadius: 8, objectFit: 'cover' }} /> : <span>{r.kind === 'service' ? '🛠' : '📦'}</span> },
    { key: 'code', label: 'កូដ' }, { key: 'name', label: 'ឈ្មោះ', render: (r) => <span>{r.name}{!r.active && <Tag s="inactive"> ឈប់លក់</Tag>}</span>, val: (r) => r.name },
    { key: 'cat', label: 'ប្រភេទ' }, { key: 'unit', label: 'ឯកតា' },
    { key: 'cost', label: 'តម្លៃដើម', num: true, val: (r) => r.cost, render: (r) => (r.cur === 'KHR' ? n0(r.cost) + '៛' : '$' + n2(r.cost)) },
    { key: 'price', label: 'លក់រាយ', num: true, render: (r) => (r.cur === 'KHR' ? n0(r.price) + '៛' : '$' + n2(r.price)) },
    { key: 'wprice', label: 'លក់ដុំ', num: true, render: (r) => (r.cur === 'KHR' ? n0(r.wprice) + '៛' : '$' + n2(r.wprice)) },
    { key: 'stock', label: 'ស្ដុក', num: true, val: (r) => (r.kind === 'service' ? '' : r.stock) as any, render: (r) => r.kind === 'service' ? <span className="mut">សេវា</span> : <span className={r.minstock > 0 && r.stock <= r.minstock ? 'err b' : ''}>{nq(r.stock)}</span> },
  ];
  const f = edit; const set = (k: string) => (e: any) => setEdit({ ...f, [k]: e.target.type === 'number' ? Number(e.target.value) : e.target.value });
  const cats = Array.from(new Set([...(L.cat || []), ...rows.map((r) => r.cat).filter(Boolean)]));
  return (
    <div className="card">
      <DataTable title="ទំនិញ និងសេវាកម្ម" cols={cols} rows={rows.filter((r) => !cat || r.cat === cat)} loading={loading} rowKey={(r) => r.id}
        toolbar={<><select value={cat} onChange={(e) => setCat(e.target.value)}><option value="">គ្រប់ប្រភេទ</option>{cats.map((c) => <option key={c}>{c}</option>)}</select>
          {app.isMgr && <button className="btn pri" onClick={() => setEdit({ ...blank, unit: L.unit?.[0] || '' })}>＋ ទំនិញថ្មី</button>}</>}
        actions={app.isMgr ? (r) => <><button className="btn sm" onClick={() => setEdit({ ...r, expiry: r.expiry || '' })}>កែ</button> <button className="btn sm danger" onClick={() => del(r)}>លុប</button></> : undefined} />
      {f && (
        <Modal size="lg" title={f.id ? 'កែទំនិញ' : 'ទំនិញថ្មី'} onClose={() => setEdit(null)} foot={<><button className="btn" onClick={() => setEdit(null)}>បោះបង់</button><button className="btn pri" disabled={busy} onClick={save}>រក្សាទុក</button></>}>
          <div className="grid g3">
            <Field label="ប្រភេទ"><select value={f.kind} onChange={set('kind')}><option value="stock">ទំនិញ (មានស្ដុក)</option><option value="service">សេវាកម្ម (គ្មានស្ដុក)</option></select></Field>
            <Field label="កូដ" req><input value={f.code} onChange={set('code')} /></Field>
            <Field label="រូបិយប័ណ្ណតម្លៃ"><select value={f.cur} onChange={set('cur')}><option value="USD">ដុល្លារ ($)</option><option value="KHR">រៀល (៛)</option></select></Field>
            <Field label="ឈ្មោះ (ខ្មែរ)" req span={2}><input value={f.name} onChange={set('name')} /></Field>
            <Field label="ឈ្មោះ (EN)"><input value={f.name_en} onChange={set('name_en')} /></Field>
            <Field label="ក្រុម"><input list="catl" value={f.cat} onChange={set('cat')} /><datalist id="catl">{cats.map((c) => <option key={c} value={c} />)}</datalist></Field>
            <Field label="ក្រុមរង"><input value={f.sub} onChange={set('sub')} /></Field>
            <Field label="ទំហំ"><input value={f.size} onChange={set('size')} /></Field>
            <Field label="ឯកតាតូច"><input list="unitl" value={f.unit} onChange={set('unit')} /><datalist id="unitl">{(L.unit || []).map((c) => <option key={c} value={c} />)}</datalist></Field>
            <Field label="ឯកតាធំ (កេស/ឡូ)"><input list="packl" value={f.pack} onChange={set('pack')} /><datalist id="packl">{(L.pack || []).map((c) => <option key={c} value={c} />)}</datalist></Field>
            <Field label="ចំនួនក្នុងមួយឯកតាធំ"><input type="number" min="1" value={f.packqty} onChange={set('packqty')} /></Field>
            <Field label={`តម្លៃដើម (${f.cur === 'KHR' ? '៛' : '$'})`}><input type="number" step="any" value={f.cost} onChange={set('cost')} /></Field>
            <Field label="តម្លៃលក់រាយ"><input type="number" step="any" value={f.price} onChange={set('price')} /></Field>
            <Field label="តម្លៃលក់ដុំ"><input type="number" step="any" value={f.wprice} onChange={set('wprice')} /></Field>
            {f.kind === 'stock' && <Field label="ស្ដុកអប្បបរមា (ជូនដំណឹង)"><input type="number" value={f.minstock} onChange={set('minstock')} /></Field>}
            {f.kind === 'stock' && <Field label="ថ្ងៃផុតកំណត់"><input type="date" value={f.expiry} onChange={set('expiry')} /></Field>}
            {f.id && <Field label="ស្ថានភាព"><select value={f.active ? '1' : '0'} onChange={(e) => setEdit({ ...f, active: e.target.value === '1' })}><option value="1">កំពុងលក់</option><option value="0">ឈប់លក់</option></select></Field>}
            <Field label="រូបភាព" span={3}>
              <div className="row">{f.img && <img src={f.img} alt="" style={{ height: 50, borderRadius: 8 }} />}
                <input type="file" accept="image/*" style={{ width: 'auto' }} onChange={async (e) => { const file = e.target.files?.[0]; if (file) setEdit({ ...f, img: await resizeImage(file) }); }} />
                {f.img && <button className="btn sm" onClick={() => setEdit({ ...f, img: '' })}>លុបរូប</button>}</div>
            </Field>
          </div>
          {!f.id && f.kind === 'stock' && <div className="mut" style={{ marginTop: 8 }}>💡 ស្ដុកដំបូង: បន្ទាប់ពីរក្សាទុក សូមទៅម៉ឺនុយ "ស្ដុក" → កែតម្រូវ ឬកត់ត្រា "ទិញចូល"</div>}
        </Modal>
      )}
    </div>
  );
}
