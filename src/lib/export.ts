'use client';
import { download } from './client';

export const esc = (s: any) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as any)[c]);

export type XCol = { label: string; width?: number; num?: boolean; fmt?: string };
export async function exportExcel(file: string, sheet: string, cols: XCol[], rows: any[][], totals?: any[]) {
  const { default: writeExcelFile } = await import('write-excel-file/browser');
  const head = cols.map((c) => ({ value: c.label, fontWeight: 'bold', backgroundColor: '#ede9fe', align: 'center', borderColor: '#999999' }));
  const body = rows.map((r) => r.map((v, i) => {
    if (v === null || v === undefined || v === '') return null;
    if (cols[i].num && typeof v === 'number') return { value: v, type: Number, format: cols[i].fmt || '#,##0.00', borderColor: '#dddddd' };
    return { value: String(v), borderColor: '#dddddd' };
  }));
  const data: any[] = [head, ...body];
  if (totals) data.push(totals.map((v, i) => (v === null || v === undefined || v === '' ? null : typeof v === 'number' && cols[i].num ? { value: v, type: Number, format: cols[i].fmt || '#,##0.00', fontWeight: 'bold', backgroundColor: '#f3ecff' } : { value: String(v), fontWeight: 'bold', backgroundColor: '#f3ecff' })));
  const blob = await (writeExcelFile as any)(data, { sheet: sheet.slice(0, 30) || 'Sheet1', columns: cols.map((c) => ({ width: c.width || 16 })) }).toBlob();
  download(blob, file.replace(/[\\/:*?"<>|]/g, '_') + '.xlsx');
}

const PRINT_CSS = `body{font-family:var(--fb),'Battambang','Noto Sans Khmer',sans-serif;color:#000;margin:0;padding:14px;font-size:12px;line-height:1.55;background:#fff}
h2{font-family:var(--fh),'Moul',sans-serif;font-weight:400;font-size:15px;text-align:center;margin:4px 0}
.sub{text-align:center;color:#444;margin-bottom:8px}
table.x{border-collapse:collapse;width:100%} table.x th,table.x td{border:1px solid #888;padding:3px 7px} table.x th{background:#ede9fe} table.x tr.tot td{background:#f3ecff;font-weight:700}
.r{text-align:right}.c{text-align:center}.nw{white-space:nowrap}`;

export function tableHtml(title: string, sub: string, heads: string[], rows: string[][], aligns: string[], totals?: string[]) {
  const cell = (t: string, i: number, tag = 'td') => `<${tag} class="${aligns[i] || ''}">${esc(t)}</${tag}>`;
  return `<h2>${esc(title)}</h2><div class="sub">${esc(sub)}</div><table class="x"><thead><tr>${heads.map((h, i) => cell(h, i, 'th')).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((v, i) => cell(v, i)).join('')}</tr>`).join('')}${totals ? `<tr class="tot">${totals.map((v, i) => cell(v, i)).join('')}</tr>` : ''}</tbody></table>`;
}

function cloneStyles(d: Document) {
  document.querySelectorAll('link[rel=stylesheet],style').forEach((n) => d.head.appendChild(n.cloneNode(true)));
  d.documentElement.style.cssText = document.documentElement.style.cssText;
}
export function printHtml(title: string, bodyHtml: string, landscape = false, paper = 'A4') {
  const w = window.open('', '_blank', 'width=1000,height=800');
  if (!w) { alert('សូមអនុញ្ញាត Pop-up ដើម្បីបោះពុម្ព / រក្សាទុក PDF'); return; }
  w.document.open(); w.document.write(`<!doctype html><html lang="km"><head><meta charset="utf-8"><title>${esc(title)}</title></head><body></body></html>`); w.document.close();
  cloneStyles(w.document);
  const st = w.document.createElement('style');
  const rc = /^(80|58)mm/.test(paper);
  st.textContent = PRINT_CSS + `@page{size:${paper}${landscape ? ' landscape' : ''};margin:${rc ? '2mm' : '10mm'}}` + (rc ? 'body{padding:0}.inv.rc{margin:0 auto}' : '');
  w.document.head.appendChild(st);
  w.document.body.innerHTML = bodyHtml;
  const go = () => setTimeout(() => { w.focus(); w.print(); }, 350);
  (w.document as any).fonts?.ready ? (w.document as any).fonts.ready.then(go) : go();
}
export async function htmlToImage(bodyHtml: string, file: string, width = 1000) {
  const { toPng } = await import('html-to-image');
  const host = document.createElement('div');
  host.style.cssText = `position:fixed;left:-99999px;top:0;width:${width}px;background:#fff;`;
  host.innerHTML = `<style>${PRINT_CSS}</style><div style="padding:14px;font-family:var(--fb),'Battambang',sans-serif">${bodyHtml}</div>`;
  document.body.appendChild(host);
  try {
    await (document as any).fonts?.ready;
    const url = await toPng(host.firstElementChild!.nextElementSibling as HTMLElement, { pixelRatio: 2, backgroundColor: '#fff' });
    const blob = await (await fetch(url)).blob();
    download(blob, file.replace(/[\\/:*?"<>|]/g, '_') + '.png');
  } finally { host.remove(); }
}
export async function elementToImage(el: HTMLElement, file: string) {
  const { toPng } = await import('html-to-image');
  await (document as any).fonts?.ready;
  const url = await toPng(el, { pixelRatio: 2, backgroundColor: '#fff' });
  download(await (await fetch(url)).blob(), file.replace(/[\\/:*?"<>|]/g, '_') + '.png');
}
export function printElement(el: HTMLElement, title: string, paper = 'A4', landscape = false) {
  printHtml(title, el.outerHTML, landscape, paper);
}
