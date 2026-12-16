import 'dotenv/config';
import { Pool } from 'pg';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('DATABASE_URL tidak diset di .env');
  process.exit(1);
}

const pool = new Pool({
  connectionString,
  ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
});

try {
  const { rows } = await pool.query<{ ok: number }>('select 1 as ok');
  console.log(`PostgreSQL OK: select 1 = ${rows[0]?.ok}`);
} catch (error) {
  console.error('PostgreSQL gagal:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
