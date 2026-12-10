import { createDb } from "@sva/db";
import { createApp } from "../../src/app";
import { createLogger } from "../../src/log";

export function testApp(url: string) {
  const lines: string[] = [];
  const handle = createDb(url, { max: 2 });
  const app = createApp({ db: handle.db, logger: createLogger((l) => lines.push(l), "debug") });
  return { app, lines, close: handle.close };
}

// Nothing listens on port 1, so every query rejects quickly.
export const DEAD_DB_URL = "postgres://sva:sva@127.0.0.1:1/none";
