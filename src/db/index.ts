import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";
import path from "path";
import fs from "fs";

const DB_PATH = path.join(process.cwd(), "data", "zoo.db");

function createDb() {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const sqlite = new Database(DB_PATH);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  return drizzle(sqlite, { schema });
}

// Singleton compartilhado entre hot-reloads do Next em dev
const globalForDb = globalThis as unknown as { __zooDb?: ReturnType<typeof createDb> };

export const db = globalForDb.__zooDb ?? createDb();
if (!globalForDb.__zooDb) globalForDb.__zooDb = db;

export * as schema from "./schema";
