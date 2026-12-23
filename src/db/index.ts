import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

const TRANSIENT_PG_CODES = new Set([
  'ECONNRESET',
  'EPIPE',
  'ETIMEDOUT',
  'ENOENT',
  'ECONNREFUSED',
  '57P01', // admin_shutdown
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now
  '08000', // connection_exception
  '08001', // sqlclient_unable_to_establish_sqlconnection
  '08003', // connection_does_not_exist
  '08004', // sqlserver_rejected_establishment_of_sqlconnection
  '08006', // connection_failure
]);

function isTransientDbError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const rec = err as { code?: unknown; message?: unknown; cause?: unknown };
  const code = typeof rec.code === 'string' ? rec.code : '';
  if (code && TRANSIENT_PG_CODES.has(code)) return true;

  const msg = typeof rec.message === 'string' ? rec.message.toLowerCase() : '';
  if (
    msg.includes('connection terminated') ||
    msg.includes('timeout expired') ||
    msg.includes('connection error') ||
    msg.includes('econnreset') ||
    msg.includes('cannot connect now') ||
    msg.includes('socket')
  ) {
    return true;
  }

  return rec.cause ? isTransientDbError(rec.cause) : false;
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env['SQL_HOST'],
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      max: 10,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 20000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
      allowExitOnIdle: true,
    });

    global._postgresPool.on('error', (err) => {
      // Cloud SQL scale-to-zero and maintenance windows routinely close idle sockets.
      // pg.Pool automatically evicts the dead client and reconnects on the next query.
      if (isTransientDbError(err)) {
        return;
      }
      const errRec = err as { code?: unknown; message?: unknown };
      console.error('SQL pool error:', {
        code: typeof errRec?.code === 'string' ? errRec.code : null,
        message: typeof errRec?.message === 'string' ? errRec.message : 'Unknown database pool error',
      });
    });
  }
  return global._postgresPool;
};

export async function withDbRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < retries && isTransientDbError(err)) {
        await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

const pool = createPool();
export const db = drizzle(pool, { schema });
