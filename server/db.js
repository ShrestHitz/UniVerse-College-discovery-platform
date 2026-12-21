import { readFile, readdir, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { seed } from "../prisma/catalog.js";

export async function connect({ url, directory = ".data/universe" } = {}) {
  if (url) {
    const pool = new pg.Pool({ connectionString: url, max: 8, connectionTimeoutMillis: 8000 });
    pool.on("error", (error) => console.error("Database pool error", error.code));
    return {
      query: (sql, params) => pool.query(sql, params),
      close: () => pool.end(),
      async transaction(run) {
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          const result = await run(client);
          await client.query("COMMIT");
          return result;
        } catch (error) {
          await client.query("ROLLBACK");
          throw error;
        } finally {
          client.release();
        }
      },
    };
  }

  if (directory !== "memory://") await mkdir(directory, { recursive: true });
  const db = new PGlite(directory);
  const migrations = resolve("prisma/migrations");
  await db.transaction(async (tx) => {
    await tx.exec("CREATE TABLE IF NOT EXISTS local_migrations (name TEXT PRIMARY KEY)");
    const applied = (await tx.query("SELECT name FROM local_migrations")).rows.map((row) => row.name);
    for (const entry of (await readdir(migrations, { withFileTypes: true })).sort((a, b) =>
      a.name.localeCompare(b.name),
    )) {
      if (!entry.isDirectory() || applied.includes(entry.name)) continue;
      await tx.exec(await readFile(resolve(migrations, entry.name, "migration.sql"), "utf8"));
      await tx.query("INSERT INTO local_migrations VALUES ($1)", [entry.name]);
    }
  });
  if (!(await db.query('SELECT 1 FROM "College" LIMIT 1')).rows.length) await seed(db);
  return db;
}
