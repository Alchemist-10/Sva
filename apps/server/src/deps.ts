import type { AppDb } from "./db";
import type { Logger } from "./log";

export interface AppDeps {
  db: AppDb;
  logger: Logger;
}
