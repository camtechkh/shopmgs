import { Pool, PoolClient, types } from 'pg';

types.setTypeParser(1700, (v) => parseFloat(v)); // numeric -> number
types.setTypeParser(20, (v) => parseInt(v, 10)); // bigint -> number
types.setTypeParser(1082, (v) => v); // date -> 'YYYY-MM-DD' string

const g = globalThis as unknown as { _pgpool?: Pool };

function make(): Pool {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL មិនទាន់កំណត់');
  return new Pool({ connectionString: url, max: 8, idleTimeoutMillis: 60000, connectionTimeoutMillis: 15000, keepAlive: true });
}
export function pool(): Pool {
  return (g._pgpool ||= make());
}

export async function q<T = any>(sql: string, params: any[] = []): Promise<T[]> {
  const r = await pool().query(sql, params);
  return r.rows as T[];
}
export async function q1<T = any>(sql: string, params: any[] = []): Promise<T | null> {
  const r = await q<T>(sql, params);
  return r[0] ?? null;
}
export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool().connect();
  try {
    await c.query('begin');
    const r = await fn(c);
    await c.query('commit');
    return r;
  } catch (e) {
    try { await c.query('rollback'); } catch {}
    throw e;
  } finally {
    c.release();
  }
}
export async function cq<T = any>(c: PoolClient, sql: string, params: any[] = []): Promise<T[]> {
  return (await c.query(sql, params)).rows as T[];
}
