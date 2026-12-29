'use client';
import { useEffect, useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { Field, confirmKh, useAction, useToast } from '@/components/ui';
import { api, applyTheme, download, FONTS_BODY, FONTS_HEAD, resizeImage, todayStr } from '@/lib/client';
import { AccountPanels } from '@/components/AccountPanels';
import { BIZ_TYPES, TEMPLATES } from '@/lib/bizTypes';

const LISTS: [string, string][] = [['cat', 'ក្រុមទំនិញ'], ['unit', 'ឯកតាតូច'], ['pack', 'ឯកតាធំ'], ['expense_type', 'ប្រភេទចំណាយ'], ['income_type', 'ប្រភេទចំណូល'], ['pay_method', 'វិធីបង់ប្រាក់']];
const COLORS = ['#7c3aed', '#2563eb', '#0d9488', '#16a34a', '#d97706', '#dc2626', '#db2777', '#475569'];

export default function Settings() {
  const app = useApp();
  const { run, busy } = useAction();
  const toast = useToast();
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
  const tabs: [string, string][] = [['shop', 'ព័ត៌មានហាង'], ['theme', 'ពណ៌ & ពុម្ពអក្សរ'], ['sales', 'ការលក់ & អនុម័ត'], ['lists', 'បញ្ជីជម្រើស'], ['data', 'ទិន្នន័យ & Backup'], ['me', 'គណនី & សុវត្ថិភាព']];
  return (
    <div className="card">
      <div className="tabs">{tabs.map(([k, l]) => <div key={k} className={'tab ' + (tab === k ? 'on' : '')} onClick={() => setTab(k)}>{l}</div>)}</div>
      {tab === 'shop' && <div className="card" style={{ marginBottom: 12 }}>
        <h3>🏷️ ប្រភេទអាជីវកម្ម</h3>
        <div className="mut" style={{ marginBottom: 8 }}>ជ្រើសប្រភេទហាងរបស់អ្នក — ប្រព័ន្ធនឹងប្តូរ <b>ក្រុមទំនិញ ខ្នាត ឯកតាធំ ប្រភេទចំណូល/ចំណាយ វិធីបង់ប្រាក់</b> និងទម្រង់វិក្កយបត្រ ទៅតាមប្រភេទនោះដោយស្វ័យប្រវត្តិ (ទំនិញដែលមានស្រាប់មិនត្រូវលុបទេ)។</div>
        <div className="bizgrid">{BIZ_TYPES.map((b) => <div key={b.key} className={'biz ' + ((app.settings.biz_type || 'general') === b.key ? 'on' : '')} onClick={async () => {
          if (b.key === (app.settings.biz_type || 'general') && !confirmKh('ប្រភេទនេះកំពុងប្រើ។ កំណត់បញ្ជីជម្រើសឡើងវិញតាមគំរូ?')) return;
          if (!confirmKh(`ប្តូរទៅ "${b.label}"?\nបញ្ជីជម្រើស (ក្រុមទំនិញ ខ្នាត ចំណូល/ចំណាយ ...) នឹងត្រូវជំនួសដោយគំរូរបស់ប្រភេទនេះ។`)) return;
          if (await run(async () => { await api('biz/apply', { body: { type: b.key } }); await app.reload(); }, 'បានប្តូរប្រភេទអាជីវកម្ម')) setS((x) => ({ ...x, tpl: b.tpl }));
        }}><span className="ic">{b.ic}</span>{b.label}</div>)}</div>
      </div>}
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
        <Field label="ម៉ូតវិក្កយបត្រលំនាំដើម (៥ ម៉ូត)"><select value={s.tpl || 'a4'} onChange={set('tpl')}>{TEMPLATES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="បន្ទាប់ពីលក់ (POS)"><select value={s.auto_print || '0'} onChange={set('auto_print')}><option value="0">បង្ហាញវិក្កយបត្រ (ចុចបោះពុម្ពដោយខ្លួនឯង)</option><option value="1">បង្ហាញ និងបើកផ្ទាំងបោះពុម្ពអូតូ</option></select></Field>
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
        <div className="card"><h3>📧 Backup ទៅ Gmail / Email អូតូ</h3>
          <p className="mut">ប្រព័ន្ធផ្ញើឯកសារ Backup (.json.gz) ទៅអ៊ីមែលរបស់អ្នកដោយស្វ័យប្រវត្តិ (ពេលយប់)។ ត្រូវផ្ទៀងផ្ទាត់អ៊ីមែលក្នុងផ្នែក "គណនី & សុវត្ថិភាព" ឬបញ្ចូលអ៊ីមែលខាងក្រោម។</p>
          <div className="grid g2"><Field label="ភាពញឹកញាប់"><select value={s.backup_freq || 'off'} onChange={set('backup_freq')}><option value="off">បិទ</option><option value="daily">រាល់ថ្ងៃ</option><option value="weekly">រាល់សប្តាហ៍</option></select></Field>
            <Field label="អ៊ីមែលទទួល"><input type="email" placeholder="name@gmail.com" value={s.backup_email || ''} onChange={set('backup_email')} /></Field></div>
          <div className="mut" style={{ fontSize: 12.5, margin: '6px 0' }}>Backup ចុងក្រោយ: {s.backup_last ? new Date(s.backup_last).toLocaleString('en-GB', { timeZone: 'Asia/Phnom_Penh', hour12: false }).slice(0, 17) : 'មិនទាន់មាន'}</div>
          <div className="row"><button className="btn pri" disabled={busy} onClick={save}>💾 រក្សាទុក</button>
            <button className="btn" disabled={busy} onClick={async () => { const r = await run(async () => { await api('settings', { method: 'PUT', body: s }); return api<any>('backup/email', { body: { to: s.backup_email || '' } }); }); if (r) toast(`បានផ្ញើ Backup (${r.kb} KB) ទៅ ${r.to}`, 'ok'); }}>📤 ផ្ញើ Backup ឥឡូវនេះ</button></div></div>
        <div className="card" style={{ borderColor: '#fecaca' }}><h3 className="err">⚠ លុបទិន្នន័យ</h3><p className="mut">លុបវិក្កយបត្រ ស្ដុក ចំណូលចំណាយទាំងអស់ (មិនអាចត្រឡប់វិញ)។ វាយ <b>DELETE</b> ដើម្បីបញ្ជាក់។</p>
          <div className="row"><input style={{ width: 160 }} value={resetTxt} onChange={(e) => setResetTxt(e.target.value)} placeholder="DELETE" />
            <button className="btn err" disabled={resetTxt !== 'DELETE' || busy} onClick={async () => { if (confirmKh('លុបទិន្នន័យប្រតិបត្តិការទាំងអស់?') && await run(() => api('danger/reset', { body: { confirm: 'DELETE' } }), 'បានលុប')) { setResetTxt(''); app.reload(); } }}>លុបប្រតិបត្តិការទាំងអស់</button>
            <button className="btn err" disabled={resetTxt !== 'DELETE' || busy} onClick={async () => { if (confirmKh('លុបទាំងទំនិញ និងអតិថិជនផង?') && await run(() => api('danger/reset', { body: { confirm: 'DELETE', products: true } }), 'បានលុប')) { setResetTxt(''); app.reload(); } }}>លុបទាំងទំនិញ/អតិថិជនផង</button></div></div>
      </div>}
      {tab === 'me' && <AccountPanels />}
      {['shop', 'theme', 'sales'].includes(tab) && <div style={{ marginTop: 14 }}><button className="btn pri" disabled={busy} onClick={save}>💾 រក្សាទុក</button></div>}
    </div>
  );
}
