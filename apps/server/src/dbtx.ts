import type { Db } from "@sva/db";

// A database handle or an open transaction; helpers that must join the caller's
// transaction (audit, erasure) take this.
export type DbTx = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];
