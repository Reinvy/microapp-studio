import { drizzle } from 'drizzle-orm/postgres-js';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import type { Sql } from 'postgres';
import { getEnv } from '@/lib/env';
import * as schema from './schema';

export interface DbConnection {
  client: Sql;
  db: PostgresJsDatabase<typeof schema>;
}

function createConnection(): DbConnection {
  const env = getEnv();
  const client = postgres(env.DATABASE_URL, { max: 10, onnotice: () => undefined });
  return {
    client,
    db: drizzle(client, { schema }),
  };
}

const globalForDb = globalThis as typeof globalThis & {
  __microappDb?: DbConnection;
};

const connection = globalForDb.__microappDb ?? createConnection();

if (process.env.NODE_ENV !== 'production') {
  globalForDb.__microappDb = connection;
}

export const sql = connection.client;
export const db = connection.db;
