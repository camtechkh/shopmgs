'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AppProvider, useApp } from '@/components/AppProvider';
import { api, applyPrefs, getPrefs, ROLE_KH, setPrefs, toggleFullscreen } from '@/lib/client';

type Item = { href: string; label: string; ic: string; min?: 'seller' | 'manager' | 'owner'; badge?: boolean };
const NAV: { g: string; items: Item[] }[] = [
  { g: 'ទូទៅ', items: [{ href: '/dashboard', label: 'ផ្ទាំងគ្រប់គ្រង', ic: '📊' }] },
  { g: 'ការលក់ & ទិញ', items: [
    { href: '/sell', label: 'លក់ចេញ', ic: '🛒', min: 'seller' },
    { href: '/buy', label: 'ទិញចូល', ic: '📥', min: 'manager' },
    { href: '/approvals', label: 'រង់ចាំអនុម័ត', ic: '✅', min: 'manager', badge: true },
    { href: '/sales', label: 'បញ្ជីលក់', ic: '🧾' },
    { href: '/purchases', label: 'បញ្ជីទិញ', ic: '📦', min: 'manager' },
  ] },
  { g: 'ទំនិញ & ស្ដុក', items: [
    { href: '/products', label: 'ទំនិញ & សេវា', ic: '🏷️' },
    { href: '/stock', label: 'ស្ដុក', ic: '🏬' },
    { href: '/parties', label: 'អតិថិជន/អ្នកផ្គត់ផ្គង់', ic: '👥' },
  ] },
  { g: 'ហិរញ្ញវត្ថុ', items: [
    { href: '/debts', label: 'ជំពាក់ (ទារ/បង់)', ic: '💳' },
    { href: '/cash', label: 'ចំណូល-ចំណាយ', ic: '💰' },
    { href: '/reports', label: 'របាយការណ៍', ic: '📈' },
    { href: '/sellers', label: 'តាមអ្នកលក់/សាខា', ic: '🧑‍💼', min: 'manager' },
    { href: '/closing', label: 'បិទបញ្ជី', ic: '🔒', min: 'manager' },
  ] },
  { g: 'គ្រប់គ្រង', items: [
    { href: '/team', label: 'សាខា & បុគ្គលិក', ic: '🏢', min: 'manager' },
    { href: '/settings', label: 'ការកំណត់', ic: '⚙️', min: 'owner' },
    { href: '/account', label: 'គណនី & សុវត្ថិភាព', ic: '🔐' },
  ] },
];
const RK: Record<string, number> = { viewer: 1, seller: 2, manager: 3, owner: 4 };

function Shell({ children }: { children: React.ReactNode }) {
  const a = useApp();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [hide, setHide] = useState(false);
  useEffect(() => { applyPrefs(); setHide(getPrefs().hideMenu); }, []);
  const cur = NAV.flatMap((g) => g.items).find((i) => path.startsWith(i.href));
  const logout = async () => { await api('auth/logout', { body: {} }); location.href = a.account.slug ? '/s/' + a.account.slug : '/login'; };
  return (
    <div className="shell">
      {open && <div className="scrim" onClick={() => setOpen(false)} />}
      <aside className={'side no-print ' + (open ? 'open' : '')}>
        <div className="brand">
          <div className="logo">{a.settings.shop_logo ? <img src={a.settings.shop_logo} alt="" /> : (a.settings.shop_name || a.account.name || 'ហ').slice(0, 1)}</div>
          <div><b>{a.settings.shop_name || a.account.name}</b><span className="mut" style={{ fontSize: 12 }}>{ROLE_KH[a.user.role]}</span></div>
        </div>
        {NAV.map((g) => {
          const items = g.items.filter((i) => !i.min || RK[a.user.role] >= RK[i.min]);
          if (!items.length) return null;
          return (
            <div key={g.g}>
              <div className="navg">{g.g}</div>
              {items.map((i) => (
                <Link key={i.href} href={i.href} className={'nav ' + (path.startsWith(i.href) ? 'on' : '')} onClick={() => setOpen(false)}>
                  <span className="ic">{i.ic}</span>{i.label}
                  {i.badge && a.pending > 0 && <span className="badge">{a.pending}</span>}
                </Link>
              ))}
            </div>
          );
        })}
        <div className="sp" />
        <div className="nav" onClick={logout}><span className="ic">🚪</span>ចាកចេញ</div>
      </aside>
      <div className="main">
        <div className="top no-print">
          <button className="btn sm menu-btn" onClick={() => setOpen(true)}>☰</button>
          <button className="btn sm hide-btn" title="លាក់/បង្ហាញម៉ឺនុយ" onClick={() => setHide(setPrefs({ hideMenu: !getPrefs().hideMenu }).hideMenu)}>{hide ? '☰ ម៉ឺនុយ' : '⇤'}</button>
          <h1>{cur?.label || 'ប្រព័ន្ធគ្រប់គ្រងហាង'}</h1>
          <span className="sp" />
          <button className="btn sm" title="ពេញអេក្រង់" onClick={toggleFullscreen}>⛶</button>
          {a.branches.length > 1 && (
            <select style={{ width: 'auto' }} value={a.branch} onChange={(e) => a.setBranch(e.target.value)}>
              <option value="all">🏢 គ្រប់សាខា</option>
              {a.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          )}
          {a.branches.length === 1 && <span className="tag pri">{a.branches[0].name}</span>}
          <span className="mut nw" title={a.user.username}>{a.user.name}</span>
        </div>
        <div className="content">{children}</div>
      </div>
    </div>
  );
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return <AppProvider><Shell>{children}</Shell></AppProvider>;
}
