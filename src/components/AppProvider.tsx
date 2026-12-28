'use client';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, applyTheme, RANK } from '@/lib/client';
import { ToastProvider } from './ui';

export type Branch = { id: number; code: string; name: string; address: string; phone: string; is_main: boolean };
export type Boot = {
  user: { id: number; name: string; username: string; role: string };
  account: { id: number; name: string; slug?: string };
  branches: Branch[]; settings: Record<string, string>; lists: Record<string, string[]>; pending: number;
};
type Ctx = Boot & {
  rate: number; branch: string; setBranch: (b: string) => void; reload: () => Promise<void>;
  isMgr: boolean; isOwner: boolean; isSeller: boolean; canWrite: boolean; branchOne: number; // a concrete branch id for writes
  branchName: (id: number) => string;
};
const C = createContext<Ctx | null>(null);
export const useApp = () => useContext(C)!;
export const useAppOpt = () => useContext(C);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [boot, setBoot] = useState<Boot | null>(null);
  const [branch, setB] = useState('all');
  const [err, setErr] = useState('');
  const reload = useCallback(async () => {
    try {
      const b = await api<Boot>('bootstrap');
      setBoot(b); applyTheme(b.settings);
      try { const sl = (b as any).account?.slug; if (sl) localStorage.setItem('shop_slug', sl); } catch {}
    } catch (e: any) {
      if (e.status === 403 && /Super/.test(e.message)) { location.href = '/admin'; return; }
      setErr(e.message);
    }
  }, []);
  useEffect(() => { reload(); try { const s = localStorage.getItem('branch'); if (s) setB(s); } catch {} }, [reload]);
  const setBranch = (b: string) => { setB(b); try { localStorage.setItem('branch', b); } catch {} };
  if (err) return <div className="auth"><div className="card"><h3>មានបញ្ហា</h3><p className="err">{err}</p><button className="btn" onClick={async () => { try { await fetch('/api/auth/logout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); } catch {} let u = '/login'; try { const sl = localStorage.getItem('shop_slug'); if (sl) u = '/s/' + sl; } catch {} location.href = u; }}>ចូលម្តងទៀត</button></div></div>;
  if (!boot) return <div className="auth"><div className="mut">កំពុងផ្ទុក...</div></div>;
  const valid = branch !== 'all' && boot.branches.some((b) => String(b.id) === branch) ? branch : 'all';
  const role = boot.user.role;
  const value: Ctx = {
    ...boot, rate: Number(boot.settings.rate) || 4100, branch: valid, setBranch, reload,
    isMgr: RANK[role] >= RANK.manager, isOwner: role === 'owner', isSeller: role === 'seller', canWrite: RANK[role] >= RANK.seller,
    branchOne: valid !== 'all' ? Number(valid) : boot.branches[0]?.id || 0,
    branchName: (id) => boot.branches.find((b) => b.id === id)?.name || '',
  };
  return <C.Provider value={value}><ToastProvider>{children}</ToastProvider></C.Provider>;
}
