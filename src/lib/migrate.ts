import bcrypt from 'bcryptjs';
import { q, q1, pool } from './db';
import { SCHEMA, MIGRATIONS } from './schema';

export async function runSetup(reset = false): Promise<string[]> {
  const log: string[] = [];
  for (const s of SCHEMA) await q(s);
  for (const s of MIGRATIONS) await q(s);
  log.push(`schema OK (${SCHEMA.length} statements)`);
  const username = process.env.SUPERADMIN_USERNAME || 'admin';
  const password = process.env.SUPERADMIN_PASSWORD;
  const exists = await q1(`select id from users where role='super' limit 1`);
  if (exists && reset) {
    if (!password) log.push('⚠ ត្រូវកំណត់ SUPERADMIN_PASSWORD ក្នុង Vercel មុនពេល reset');
    else {
      await q(`update users set username=$1, password_hash=$2, twofa=false, status='active' where role='super'`, [username, await bcrypt.hash(password, 10)]);
      await q(`delete from trusted_devices where user_id in (select id from users where role='super')`);
      log.push(`បាន reset super admin → username: ${username}, ពាក្យសម្ងាត់ = SUPERADMIN_PASSWORD, បិទ 2FA`);
    }
  } else if (exists) log.push('super admin មានរួចហើយ');
  else if (!password) log.push('⚠ មិនទាន់កំណត់ SUPERADMIN_PASSWORD ទេ → មិនបានបង្កើត super admin');
  else {
    await q(`insert into users(account_id,name,username,password_hash,role) values(null,'Super Admin',$1,$2,'super')`, [username, await bcrypt.hash(password, 10)]);
    log.push(`បានបង្កើត super admin: ${username}`);
  }
  return log;
}
export async function closePool() { await pool().end(); }
