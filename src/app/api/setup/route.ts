import { NextResponse } from 'next/server';
import { runSetup } from '@/lib/migrate';

export const dynamic = 'force-dynamic';

// Forgot super password? set SUPERADMIN_PASSWORD in Vercel, redeploy, open ...?key=SETUP_KEY&reset=1
// Open once after deploy:  https://YOUR-SITE/api/setup?key=SETUP_KEY
export async function GET(req: Request) {
  const key = new URL(req.url).searchParams.get('key');
  if (!process.env.SETUP_KEY || key !== process.env.SETUP_KEY) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  try {
    return NextResponse.json({ ok: true, log: await runSetup(new URL(req.url).searchParams.get('reset') === '1') });
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
  }
}
