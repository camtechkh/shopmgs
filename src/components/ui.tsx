'use client';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

/* ---------- toast ---------- */
type T = { id: number; msg: string; kind: string };
const ToastCtx = createContext<(msg: string, kind?: 'ok' | 'err' | '') => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [list, setList] = useState<T[]>([]);
  const push = useCallback((msg: string, kind: 'ok' | 'err' | '' = '') => {
    const id = Date.now() + Math.random();
    setList((l) => [...l, { id, msg, kind }]);
    setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), kind === 'err' ? 6000 : 3000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts no-print">{list.map((t) => <div key={t.id} className={'toast ' + t.kind}>{t.msg}</div>)}</div>
    </ToastCtx.Provider>
  );
}

/* ---------- modal ---------- */
export function Modal({ title, onClose, children, foot, size = '' }: { title: React.ReactNode; onClose: () => void; children: React.ReactNode; foot?: React.ReactNode; size?: '' | 'lg' | 'xl' }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={'modal ' + size}>
        <div className="modal-h"><h3>{title}</h3><button className="x" onClick={onClose}>×</button></div>
        <div className="modal-b">{children}</div>
        {foot && <div className="modal-f">{foot}</div>}
      </div>
    </div>
  );
}

export function Field({ label, req, children, span }: { label: string; req?: boolean; children: React.ReactNode; span?: number }) {
  return <label className="f" style={span ? { gridColumn: `span ${span}` } : undefined}><span>{label}{req && <b> *</b>}</span>{children}</label>;
}

export function Tag({ s, children }: { s?: string; children?: React.ReactNode }) {
  const map: Record<string, string> = { pending: 'warn', approved: 'ok', rejected: 'err', active: 'ok', suspended: 'err', inactive: 'err', overdue: 'err', due_today: 'warn', not_due: 'ok', no_due: 'info' };
  return <span className={'tag ' + (map[s || ''] || '')}>{children}</span>;
}

export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (fn: () => Promise<any>, okMsg?: string) => {
    setBusy(true);
    try { const r = await fn(); if (okMsg) toast(okMsg, 'ok'); return r ?? true; }
    catch (e: any) { toast(e.message || 'កំហុស', 'err'); return false; }
    finally { setBusy(false); }
  }, [toast]);
  return { busy, run };
}

export function confirmKh(msg: string) { return typeof window !== 'undefined' && window.confirm(msg); }
