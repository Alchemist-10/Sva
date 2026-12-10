import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { createAuth } from "./auth/betterAuth";
import { closeDb, initDb } from "./db";
import { getEnv } from "./env";
import { createLogger } from "./log";
import { selectMailer } from "./mail/mailer";
import { startNotifyRuntime } from "./notify/scheduler";

const env = getEnv();
const logger = createLogger(undefined, env.LOG_LEVEL);
const db = initDb(env.DATABASE_URL);
const auth = createAuth(db, env, selectMailer(env, logger), logger);
const app = createApp({ db, logger, auth, secret: env.BETTER_AUTH_SECRET });
const notify = startNotifyRuntime({ db, logger, env });

const server = serve({ fetch: app.fetch, port: env.PORT, hostname: env.HOST }, (info) => {
  logger.info("server listening", { meta: { port: info.port } });
});

let stopping = false;
async function shutdown(signal: string): Promise<void> {
  if (stopping) return;
  stopping = true;
  logger.info("shutting down", { meta: { signal } });
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await notify.stop();
  await closeDb();
  process.exit(0);
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
