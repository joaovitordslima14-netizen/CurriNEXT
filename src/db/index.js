import pg from "pg";
import fs from "node:fs";
import path from "node:path";

const isPostgres = Boolean(process.env.DATABASE_URL);

export let dbKind = isPostgres ? "postgres" : "sqlite";
let pool;
let sqlite;

export async function initDb() {
  if (isPostgres) {
    pool = new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : false,
    });
  } else {
    const sqlite3 = (await import("sqlite3")).default;
    fs.mkdirSync(path.resolve("data"), { recursive: true });
    sqlite = await new Promise((resolve, reject) => {
      const database = new sqlite3.Database(path.resolve("data", "jobfinder.sqlite"), (error) => {
        if (error) reject(error);
        else resolve(database);
      });
    });
  }
}

function pgSql(sql) {
  let index = 0;
  return sql.replace(/\?/g, () => `$${++index}`);
}

export async function query(sql, params = []) {
  if (!pool && !sqlite) await initDb();
  if (isPostgres) {
    return pool.query(pgSql(sql), params);
  }
  return new Promise((resolve, reject) => {
    const trimmed = sql.trim().toUpperCase();
    if (trimmed.startsWith("SELECT") || trimmed.startsWith("PRAGMA")) {
      sqlite.all(sql, params, (error, rows) => {
        if (error) reject(error);
        else resolve({ rows: rows || [], rowCount: rows?.length || 0 });
      });
    } else {
      sqlite.run(sql, params, function (error) {
        if (error) reject(error);
        else resolve({ rows: [], rowCount: this.changes, lastID: this.lastID });
      });
    }
  });
}

export async function closeDb() {
  if (pool) await pool.end();
  if (sqlite) await new Promise((resolve) => sqlite.close(resolve));
}
