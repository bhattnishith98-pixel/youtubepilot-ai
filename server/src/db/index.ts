import pg from 'pg';
import { env, isDatabaseConfigured } from '../config/env.js';
import { logger } from '../utils/logger.js';

const { Pool } = pg;

export const pool = isDatabaseConfigured()
  ? new Pool({ connectionString: env.databaseUrl, max: 10, idleTimeoutMillis: 30000 })
  : null;

export async function checkDatabaseHealth(): Promise<{ connected: boolean; message: string }> {
  if (!pool) {
    return {
      connected: false,
      message: 'DATABASE_URL not configured. Set it in server/.env to enable PostgreSQL persistence.',
    };
  }
  try {
    await pool.query('SELECT 1');
    return { connected: true, message: 'PostgreSQL connected' };
  } catch (err) {
    logger.warn('PostgreSQL health check failed', { error: err instanceof Error ? err.message : String(err) });
    return {
      connected: false,
      message: err instanceof Error ? err.message : 'Unable to reach PostgreSQL',
    };
  }
}

export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params?: unknown[],
): Promise<pg.QueryResult<T>> {
  if (!pool) {
    throw new Error('PostgreSQL database is not configured (DATABASE_URL missing).');
  }
  return pool.query<T>(text, params);
}
