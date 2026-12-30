export type DrizzleCredentials =
  | {
      url: string;
    }
  | {
      host: string;
      port?: number;
      user: string;
      password: string;
      database: string;
      ssl: boolean | { rejectUnauthorized: boolean };
    };

/**
 * Resolves drizzle-kit PostgreSQL credentials from either DATABASE_URL or SQL_HOST/SQL_DB_NAME vars.
 * Keeps Cloud SQL Unix sockets (/cloudsql/...) working without SSL while allowing managed TCP TLS.
 */
export function resolveDrizzleDbCredentials(
  env: Record<string, string | undefined>
): DrizzleCredentials {
  const databaseUrl = env['DATABASE_URL']?.trim();
  if (databaseUrl) {
    return { url: databaseUrl };
  }

  const sqlHost = env['SQL_HOST']?.trim();
  const sqlDbName = env['SQL_DB_NAME']?.trim();
  const user = (env['SQL_ADMIN_USER'] ?? env['SQL_USER'])?.trim();
  const password = (env['SQL_ADMIN_PASSWORD'] ?? env['SQL_PASSWORD'])?.trim();

  if (!sqlHost) throw new Error('DATABASE_URL or SQL_HOST must be set in environment variables.');
  if (!sqlDbName) throw new Error('SQL_DB_NAME must be set in environment variables.');
  if (!user) throw new Error('SQL_ADMIN_USER (or SQL_USER) must be set in environment variables.');
  if (!password) throw new Error('SQL_ADMIN_PASSWORD (or SQL_PASSWORD) must be set in environment variables.');

  const isUnixSocket = sqlHost.startsWith('/');
  const rawPort = Number.parseInt(String(env['SQL_PORT'] ?? '').trim(), 10);
  const useSsl = !isUnixSocket && env['SQL_SSL']?.trim().toLowerCase() === 'true';

  return {
    host: sqlHost,
    ...(Number.isFinite(rawPort) && rawPort > 0 && !isUnixSocket ? { port: rawPort } : {}),
    user,
    password,
    database: sqlDbName,
    ssl: useSsl ? { rejectUnauthorized: true } : false,
  };
}
