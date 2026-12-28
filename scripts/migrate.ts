import { runSetup, closePool } from '../src/lib/migrate';
import { existsSync, readFileSync } from 'fs';

// tiny .env loader (so `npm run db:migrate` works locally without extra deps)
for (const f of ['.env.local', '.env']) {
  if (!existsSync(f)) continue;
  for (const line of readFileSync(f, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}
runSetup().then((l) => { l.forEach((x) => console.log(x)); return closePool(); }).catch((e) => { console.error(e); process.exit(1); });
