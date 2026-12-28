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
  'EAGAIN',
  'EAI_AGAIN',
  'EHOSTUNREACH',
  'ENETUNREACH',
  '57P01', // admin_shutdown
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now
  '57P04', // database_dropped / restarting transition
  '08000', // connection_exception
  '08001', // sqlclient_unable_to_establish_sqlconnection
  '08003', // connection_does_not_exist
  '08004', // sqlserver_rejected_establishment_of_sqlconnection
  '08006', // connection_failure
  '08007', // transaction_resolution_unknown
  '40001', // serialization_failure
  '40P01', // deadlock_detected
]);

export function isTransientDbError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const rec = err as { code?: unknown; message?: unknown; cause?: unknown };
  const code = typeof rec.code === 'string' ? rec.code : '';
  if (code && TRANSIENT_PG_CODES.has(code)) return true;

  const msg = typeof rec.message === 'string' ? rec.message.toLowerCase() : '';
  if (
    msg.includes('connection terminated') ||
    msg.includes('connection closed') ||
    msg.includes('server closed the connection') ||
    msg.includes('timeout expired') ||
    msg.includes('query read timeout') ||
    msg.includes('connection error') ||
    msg.includes('could not connect') ||
    msg.includes('failed to connect') ||
    msg.includes('starting up') ||
    msg.includes('shutting down') ||
    msg.includes('recovery mode') ||
    msg.includes('cannot connect now') ||
    msg.includes('no such file') ||
    msg.includes('broken pipe') ||
    msg.includes('econnreset') ||
    msg.includes('econnrefused') ||
    msg.includes('eagain') ||
    msg.includes('enoent') ||
    msg.includes('socket')
  ) {
    return true;
  }

  return rec.cause ? isTransientDbError(rec.cause) : false;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const connectionString = process.env['DATABASE_URL']?.trim();
    const rawHost = process.env['SQL_HOST']?.trim();
    const isUnixSocket = Boolean(rawHost && rawHost.startsWith('/'));
    const rawPort = Number.parseInt(String(process.env['SQL_PORT'] ?? '').trim(), 10);
    const useSsl = !isUnixSocket && process.env['SQL_SSL']?.trim().toLowerCase() === 'true';

    global._postgresPool = new Pool({
      ...(connectionString
        ? { connectionString }
        : {
            host: rawHost,
            ...(Number.isFinite(rawPort) && rawPort > 0 ? { port: rawPort } : {}),
            user: process.env['SQL_USER'],
            password: process.env['SQL_PASSWORD'],
            database: process.env['SQL_DB_NAME'],
          }),
      ...(useSsl ? { ssl: { rejectUnauthorized: true } } : {}),
      max: 10,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 25000,
      query_timeout: 20000,
      statement_timeout: 20000,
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

const RETRY_DELAYS_MS = [400, 800, 1500, 2500, 3500];

export async function withDbRetry<T>(fn: () => Promise<T>, retries = 4): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < retries && isTransientDbError(err)) {
        const delay = RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)];
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

const pool = createPool();
export const db = drizzle(pool, { schema });
