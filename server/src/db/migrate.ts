import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from './index.js';
import { logger } from '../utils/logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function migrate(): Promise<void> {
  if (!pool) {
    logger.error('DATABASE_URL is not configured. Copy server/.env.example to server/.env and set DATABASE_URL.');
    process.exit(1);
  }
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = await fs.readFile(schemaPath, 'utf8');
  await pool.query(sql);
  logger.info('PostgreSQL schema migration completed successfully.');
  await pool.end();
}

migrate().catch((err) => {
  logger.error('Migration failed', { error: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});
