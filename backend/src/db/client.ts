import { readFileSync } from 'node:fs';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import type { Env } from '../config/env.js';
import * as schema from './schema.js';

export type Database = NodePgDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];
/** Either the pool or an open transaction, so repositories work inside both. */
export type Executor = Database | Transaction;

export function sslOptions(mode: Env['DATABASE_SSL'], caCertPath?: string): pg.PoolConfig['ssl'] {
  if (mode === 'disable') return false;
  if (mode === 'require') return { rejectUnauthorized: false };
  return {
    rejectUnauthorized: true,
    ca: caCertPath ? readFileSync(caCertPath, 'utf8') : undefined,
  };
}

export interface PoolOptions {
  /** Connections this process may hold. All processes together must fit the database's limit. */
  max?: number;
  /** How long a request waits for a free connection before being told to retry. */
  connectTimeoutMs?: number;
}

export function createDatabase(
  connectionString: string,
  ssl: pg.PoolConfig['ssl'] = false,
  { max = 10, connectTimeoutMs = 3000 }: PoolOptions = {},
) {
  const pool = new pg.Pool({
    connectionString,
    ssl,
    max,
    connectionTimeoutMillis: connectTimeoutMs,
  });
  return { pool, db: drizzle(pool, { schema }) };
}
