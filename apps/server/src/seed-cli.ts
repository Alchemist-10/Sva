import { createDb } from "@sva/db";
import { adminEmails, getEnv } from "./env";
import { seedAdmins } from "./seed";

const env = getEnv();
const { db, close } = createDb(env.DATABASE_URL, { max: 1 });
try {
  const ids = await seedAdmins(db, adminEmails(env), { keylessDev: env.SVA_KEYLESS_DEV });
  console.log(`admin seed: ${ids.length} account(s) promoted`);
} finally {
  await close();
}
