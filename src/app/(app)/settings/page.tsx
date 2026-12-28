'use client';
import { useEffect, useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { Field, confirmKh, useAction } from '@/components/ui';
import { api, applyTheme, download, FONTS_BODY, FONTS_HEAD, resizeImage, todayStr } from '@/lib/client';

const LISTS: [string, string][] = [['cat', 'ក្រុមទំនិញ'], ['unit', 'ឯកតាតូច'], ['pack', 'ឯកតាធំ'], ['expense_type', 'ប្រភេទចំណាយ'], ['income_type', 'ប្រភេទចំណូល'], ['pay_method', 'វិធីបង់ប្រាក់']];
const COLORS = ['#7c3aed', '#2563eb', '#0d9488', '#16a34a', '#d97706', '#dc2626', '#db2777', '#475569'];

export default function Settings() {
  const app = useApp();
  const { run, busy } = useAction();
  const [tab, setTab] = useState('shop');
  const [s, setS] = useState<Record<string, string>>(app.settings);
  const [lists, setLists] = useState<Record<string, string>>({});
  const [pw, setPw] = useState({ old: '', next: '' });
  const [resetTxt, setResetTxt] = useState('');
  useEffect(() => { const o: any = {}; LISTS.forEach(([k]) => (o[k] = (app.lists[k] || []).join('\n'))); setLists(o); }, [app.lists]);
  const [slug, setSlug] = useState(app.account.slug || '');
  const link = typeof location !== 'undefined' ? `${location.origin}/s/${app.account.slug}` : '';
  const set = (k: string) => (e: any) => { const n = { ...s, [k]: e.target.value }; setS(n); if (['theme_color', 'font_body', 'font_head', 'font_size'].includes(k)) applyTheme(n); };
  const save = async () => { if (await run(async () => { await api('settings', { method: 'PUT', body: s }); await app.reload(); }, 'បានរក្សាទុក')) {} };
  const saveLists = async () => { await run(async () => { for (const [k] of LISTS) await api('lists/' + k, { method: 'PUT', body: { values: lists[k].split('\n') } }); await app.reload(); }, 'បានរក្សាទុកបញ្ជី'); };
  const backup = async () => { const d = await api('backup'); download(new Blob([JSON.stringify(d, null, 1)], { type: 'application/json' }), `backup_${app.settings.shop_name}_${todayStr()}.json`); };
  const tabs: [string, string][] = [['shop', 'ព័ត៌មានហាង'], ['theme', 'ពណ៌ & ពុម្ពអក្សរ'], ['sales', 'ការលក់ & អនុម័ត'], ['lists', 'បញ្ជីជម្រើស'], ['data', 'ទិន្នន័យ'], ['me', 'គណនីខ្ញុំ']];
  return (
    <div className="card">
      <div className="tabs">{tabs.map(([k, l]) => <div key={k} className={'tab ' + (tab === k ? 'on' : '')} onClick={() => setTab(k)}>{l}</div>)}</div>
      {tab === 'shop' && <div className="card" style={{ maxWidth: 760, background: 'var(--pri-l)', marginBottom: 12 }}>
        <h3>🔗 តំណចូលប្រើរបស់ហាងអ្នក</h3>
        <div className="row"><input readOnly value={link} style={{ flex: 1 }} onFocus={(e) => e.target.select()} />
          <button className="btn" onClick={() => { navigator.clipboard?.writeText(link); }}>📋 ចម្លង</button></div>
        <div className="mut" style={{ margin: '6px 0' }}>ផ្ញើតំណនេះឲ្យបុគ្គលិក — ពួកគេចូលតាមតំណនេះ ហើយឃើញឈ្មោះ/ឡូហ្គោហាងអ្នក។</div>
        <div className="row"><span className="mut">/s/</span><input style={{ width: 200 }} value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))} />
          <button className="btn" disabled={busy || slug === app.account.slug} onClick={async () => { if (await run(() => api('account/slug', { method: 'PUT', body: { slug } }), 'បានប្តូរតំណ — តំណចាស់លែងប្រើបាន')) app.reload(); }}>ប្តូរតំណ</button></div>
      </div>}
      {tab === 'shop' && <div className="grid g2" style={{ maxWidth: 760 }}>
        <Field label="ឈ្មោះហាង"><input value={s.shop_name || ''} onChange={set('shop_name')} /></Field>
        <Field label="ទូរស័ព្ទ"><input value={s.shop_phone || ''} onChange={set('shop_phone')} /></Field>
        <Field label="អាសយដ្ឋាន" span={2}><input value={s.shop_addr || ''} onChange={set('shop_addr')} /></Field>
        <Field label="ឡូហ្គោ" span={2}><div className="row">{s.shop_logo && <img src={s.shop_logo} alt="" style={{ height: 50 }} />}<input type="file" accept="image/*" style={{ width: 'auto' }} onChange={async (e) => { const f = e.target.files?.[0]; if (f) setS({ ...s, shop_logo: await resizeImage(f, 300, 0.85) }); }} />{s.shop_logo && <button className="btn sm" onClick={() => setS({ ...s, shop_logo: '' })}>លុប</button>}</div></Field>
        <Field label="ពាក្យខាងក្រោមវិក្កយបត្រ" span={2}><input value={s.inv_footer || ''} onChange={set('inv_footer')} /></Field>
        <Field label="ទំហំវិក្កយបត្រលំនាំដើម"><select value={s.tpl || 'a4'} onChange={set('tpl')}><option value="a4">A4</option><option value="a5">A5</option><option value="p80">បង្កាន់ដៃ 80mm</option></select></Field>
      </div>}
      {tab === 'theme' && <div style={{ maxWidth: 760 }} className="grid">
        <Field label="ពណ៌ចម្បង"><div className="row">{COLORS.map((c) => <div key={c} onClick={() => set('theme_color')({ target: { value: c } })} style={{ width: 30, height: 30, borderRadius: 8, background: c, cursor: 'pointer', outline: s.theme_color === c ? '3px solid #000' : 'none', outlineOffset: 2 }} />)}<input type="color" style={{ width: 50, padding: 2 }} value={s.theme_color || '#7c3aed'} onChange={set('theme_color')} /></div></Field>
        <div className="grid g3">
          <Field label="ពុម្ពអក្សរធម្មតា"><select value={s.font_body} onChange={set('font_body')}>{FONTS_BODY.map((f) => <option key={f}>{f}</option>)}</select></Field>
          <Field label="ពុម្ពអក្សរចំណងជើង"><select value={s.font_head} onChange={set('font_head')}>{FONTS_HEAD.map((f) => <option key={f}>{f}</option>)}</select></Field>
          <Field label={`ទំហំអក្សរ (${s.font_size}px)`}><input type="range" min="12" max="18" value={s.font_size || 14} onChange={set('font_size')} /></Field>
        </div>
        <div className="card" style={{ background: 'var(--pri-l)' }}><h3>ឧទាហរណ៍ចំណងជើង ប្រព័ន្ធគ្រប់គ្រងហាង</h3><p>នេះជាអក្សរធម្មតា៖ ទំនិញលក់ដាច់ ១២៣,៤៥៦ ដុល្លារ — The quick brown fox 0123456789</p><button className="btn pri">ប៊ូតុងគំរូ</button></div>
      </div>}
      {tab === 'sales' && <div className="grid g2" style={{ maxWidth: 760 }}>
        <Field label="អត្រាប្តូរប្រាក់ ($1 = ? ៛)"><input type="number" value={s.rate || ''} onChange={set('rate')} /></Field>
        <Field label="ថ្ងៃកំណត់ទារប្រាក់លំនាំដើម (ថ្ងៃ)"><input type="number" value={s.default_due_days || ''} onChange={set('default_due_days')} /></Field>
        <Field label="ការលក់របស់អ្នកលក់ (Sales Agent)" span={2}><select value={s.approve_seller ?? '1'} onChange={set('approve_seller')}><option value="1">ត្រូវរង់ចាំអនុម័តពីម្ចាស់សាខា/Admin ទើបកាត់ស្ដុក និងកត់ប្រាក់ (ណែនាំ)</option><option value="0">កាត់ស្ដុក និងកត់ប្រាក់ភ្លាមៗ គ្មានអនុម័ត</option></select></Field>
        <Field label="លក់ពេលស្ដុកមិនគ្រប់" span={2}><select value={s.allow_negative ?? '0'} onChange={set('allow_negative')}><option value="0">មិនអនុញ្ញាត (ស្ដុកមិនអាចអវិជ្ជមាន)</option><option value="1">អនុញ្ញាត (ស្ដុកអាចអវិជ្ជមាន)</option></select></Field>
      </div>}
      {tab === 'lists' && <div><div className="grid g3">{LISTS.map(([k, l]) => <Field key={k} label={l + ' (មួយបន្ទាត់មួយ)'}><textarea rows={8} value={lists[k] || ''} onChange={(e) => setLists({ ...lists, [k]: e.target.value })} /></Field>)}</div>
        <div style={{ marginTop: 10 }}><button className="btn pri" disabled={busy} onClick={saveLists}>រក្សាទុកបញ្ជី</button></div></div>}
      {tab === 'data' && <div className="grid" style={{ maxWidth: 640 }}>
        <div><h3>📦 បម្រុងទុកទិន្នន័យ</h3><p className="mut">ទាញយកទិន្នន័យទាំងអស់ជា JSON</p><button className="btn" onClick={backup}>⬇ ទាញយក Backup</button></div>
        <div className="card" style={{ borderColor: '#fecaca' }}><h3 className="err">⚠ លុបទិន្នន័យ</h3><p className="mut">លុបវិក្កយបត្រ ស្ដុក ចំណូលចំណាយទាំងអស់ (មិនអាចត្រឡប់វិញ)។ វាយ <b>DELETE</b> ដើម្បីបញ្ជាក់។</p>
          <div className="row"><input style={{ width: 160 }} value={resetTxt} onChange={(e) => setResetTxt(e.target.value)} placeholder="DELETE" />
            <button className="btn err" disabled={resetTxt !== 'DELETE' || busy} onClick={async () => { if (confirmKh('លុបទិន្នន័យប្រតិបត្តិការទាំងអស់?') && await run(() => api('danger/reset', { body: { confirm: 'DELETE' } }), 'បានលុប')) { setResetTxt(''); app.reload(); } }}>លុបប្រតិបត្តិការទាំងអស់</button>
            <button className="btn err" disabled={resetTxt !== 'DELETE' || busy} onClick={async () => { if (confirmKh('លុបទាំងទំនិញ និងអតិថិជនផង?') && await run(() => api('danger/reset', { body: { confirm: 'DELETE', products: true } }), 'បានលុប')) { setResetTxt(''); app.reload(); } }}>លុបទាំងទំនិញ/អតិថិជនផង</button></div></div>
      </div>}
      {tab === 'me' && <div className="grid" style={{ maxWidth: 420 }}>
        <div className="mut">{app.user.name} · {app.user.username}</div>
        <Field label="ពាក្យសម្ងាត់ចាស់"><input type="password" value={pw.old} onChange={(e) => setPw({ ...pw, old: e.target.value })} /></Field>
        <Field label="ពាក្យសម្ងាត់ថ្មី"><input type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field>
        <button className="btn pri" disabled={busy} onClick={async () => { if (await run(() => api('auth/password', { body: pw }), 'បានប្តូរពាក្យសម្ងាត់')) setPw({ old: '', next: '' }); }}>ប្តូរពាក្យសម្ងាត់</button></div>}
      {['shop', 'theme', 'sales'].includes(tab) && <div style={{ marginTop: 14 }}><button className="btn pri" disabled={busy} onClick={save}>💾 រក្សាទុក</button></div>}
    </div>
  );
}
