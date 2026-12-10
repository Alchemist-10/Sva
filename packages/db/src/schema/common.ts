import { sql } from "drizzle-orm";
import { customType, timestamp, uuid } from "drizzle-orm/pg-core";

export const pk = () => uuid("id").primaryKey().default(sql`uuidv7()`);
export const tstz = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
export const createdAt = () => tstz("created_at").notNull().defaultNow();
export const updatedAt = () =>
  tstz("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

// Postgres rejects an untyped ARRAY literal in a CHECK against text[], hence the cast.
export function inList(column: string, values: readonly string[]) {
  return sql.raw(`${column} IN (${values.map((v) => `'${v}'`).join(", ")})`);
}
export function textArray(values: readonly string[]) {
  return sql.raw(`ARRAY[${values.map((v) => `'${v}'`).join(", ")}]::text[]`);
}

export const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});
