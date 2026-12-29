import type { Metadata, Viewport } from 'next';
import '@fontsource/battambang/khmer-400.css';
import '@fontsource/battambang/khmer-700.css';
import '@fontsource/hanuman/khmer-400.css';
import '@fontsource/hanuman/khmer-700.css';
import '@fontsource/kantumruy-pro/khmer-400.css';
import '@fontsource/kantumruy-pro/khmer-600.css';
import '@fontsource/kantumruy-pro/khmer-700.css';
import '@fontsource/noto-sans-khmer/khmer-400.css';
import '@fontsource/noto-sans-khmer/khmer-700.css';
import '@fontsource/siemreap/khmer-400.css';
import '@fontsource/moul/khmer-400.css';
import '@fontsource/koulen/khmer-400.css';
import './globals.css';

export const metadata: Metadata = { title: 'ប្រព័ន្ធគ្រប់គ្រងហាង', description: 'Shop sales, stock & approval system' };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#7c3aed' };

// apply cached theme before paint (avoids flash)
const boot = `try{var t=JSON.parse(localStorage.getItem('theme')||'null');if(t){var s=document.documentElement.style;
s.setProperty('--pri',t.c);s.setProperty('--pri-d',t.d);s.setProperty('--pri-l',t.l);s.setProperty('--fb',t.fb);s.setProperty('--fh',t.fh);s.setProperty('--fs',t.fs+'px')}var p=JSON.parse(localStorage.getItem('prefs')||'null');if(p){var r=document.documentElement;if(p.bright&&p.bright!==100)r.style.filter='brightness('+p.bright/100+')';if(p.hideMenu)r.classList.add('nomenu');if(p.compact)r.classList.add('compact')}}catch(e){}`;

export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="km" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: boot }} /></head>
      <body>{children}</body>
    </html>
  );
}
