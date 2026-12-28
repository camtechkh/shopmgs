'use client';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LoginForm } from '@/components/LoginForm';
import { api } from '@/lib/client';

export default function ShopLogin() {
  const { slug } = useParams<{ slug: string }>();
  const [shop, setShop] = useState<any>(null); const [err, setErr] = useState('');
  useEffect(() => { api('shop/' + slug).then(setShop).catch((e) => setErr(e.message)); }, [slug]);
  if (err) return <div className="auth"><div className="card c"><h3>រកមិនឃើញហាង</h3><p className="mut">តំណ <b>/s/{slug}</b> មិនត្រឹមត្រូវ ឬហាងត្រូវបានលុប</p><a className="btn" href="/login">ទៅទំព័រចូលទូទៅ</a></div></div>;
  if (!shop) return <div className="auth"><div className="mut">កំពុងផ្ទុក...</div></div>;
  if (shop.suspended) return <div className="auth"><div className="card c"><h3>{shop.name}</h3><p className="err">ហាងនេះត្រូវបានផ្អាកជាបណ្ដោះអាសន្ន សូមទាក់ទងអ្នកគ្រប់គ្រង</p></div></div>;
  return <LoginForm slug={shop.slug} name={shop.name} logo={shop.logo} />;
}
