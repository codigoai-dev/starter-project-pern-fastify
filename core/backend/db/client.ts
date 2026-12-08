import { Pool, type PoolClient, type QueryResultRow } from 'pg';

// One shared pool. Created on first query, so pages without data never need a database.
const globalForPool = globalThis as unknown as { pool?: Pool };

function getPool(): Pool {
  if (!globalForPool.pool) {
    globalForPool.pool = new Pool({
      connectionString: process.env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/app',
      connectionTimeoutMillis: 5000,
    });
    // Without this, a database restart while a connection is idle stops the whole server.
    globalForPool.pool.on('error', error => console.error('Database connection lost:', error.message));
  }
  return globalForPool.pool;
}

// Always pass values as parameters ($1, $2), never build SQL from user input.
export async function query<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []) {
  const result = await getPool().query<T>(text, params);
  return result.rows;
}

// Several statements that must succeed or fail together.
export async function transaction<T>(work: (db: PoolClient) => Promise<T>): Promise<T> {
  const db = await getPool().connect();
  try {
    await db.query('begin');
    const result = await work(db);
    await db.query('commit');
    return result;
  } catch (error) {
    await db.query('rollback');
    throw error;
  } finally {
    db.release();
  }
}
