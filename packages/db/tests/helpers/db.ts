import pg from "pg";
import { newId } from "../../src/id";
import { migrate } from "../../src/migrate";

export const BASE_URL = process.env.DATABASE_URL;

export interface TempDb {
  url: string;
  client: pg.Client;
  drop(): Promise<void>;
}

// Creates a throwaway database next to DATABASE_URL, applies migrations, and drops it.
export async function createTempDb(): Promise<TempDb> {
  if (!BASE_URL) throw new Error("DATABASE_URL is not set");
  const name = `sva_test_${newId().replace(/-/g, "")}`;
  const admin = new pg.Client({ connectionString: BASE_URL });
  await admin.connect();
  await admin.query(`CREATE DATABASE "${name}"`);
  await admin.end();
  const u = new URL(BASE_URL);
  u.pathname = `/${name}`;
  const url = u.toString();
  await migrate(url);
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  return {
    url,
    client,
    async drop() {
      await client.end();
      const a = new pg.Client({ connectionString: BASE_URL });
      await a.connect();
      await a.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
      await a.end();
    },
  };
}
