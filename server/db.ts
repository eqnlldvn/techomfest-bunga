import 'dotenv/config';
import { Pool } from 'pg';

let pool: Pool | null = null;

function readDatabaseUrl(): string | null {
  const url = process.env.DATABASE_URL?.trim();
  if (!url || url === 'MY_DATABASE_URL') {
    return null;
  }
  return url;
}

export function isDatabaseConfigured(): boolean {
  return readDatabaseUrl() !== null;
}

export function getPool(): Pool | null {
  const url = readDatabaseUrl();
  if (!url) {
    return null;
  }
  if (!pool) {
    pool = new Pool({
      connectionString: url,
      ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
      max: 10,
    });
    pool.on('error', (err) => {
      console.error('PostgreSQL pool error:', err.message);
    });
  }
  return pool;
}

export async function closePool(): Promise<void> {
  if (pool) {
    const current = pool;
    pool = null;
    await current.end();
  }
}
