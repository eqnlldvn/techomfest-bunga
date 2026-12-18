import 'dotenv/config';
import { Pool } from 'pg';

const connectionString = process.env.DATABASE_URL?.trim();
if (!connectionString) {
  console.error('DATABASE_URL tidak diset di .env');
  process.exit(1);
}

const pool = new Pool({
  connectionString,
  ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
});

try {
  const result = await pool.query(
    `DELETE FROM users
     WHERE last_active_at < now() - interval '12 months'`,
  );
  console.log(`Akun tidak aktif dihapus: ${result.rowCount ?? 0}`);
} catch (error) {
  console.error('Cleanup akun gagal:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
