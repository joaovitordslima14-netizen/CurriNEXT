import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

test("PostgreSQL mode does not load the native SQLite addon", () => {
  const script = [
    'import { initDb, dbKind, closeDb } from "./src/db/index.js";',
    "await initDb();",
    'if (dbKind !== "postgres") process.exit(1);',
    "await closeDb();",
  ].join("\n");
  const output = execFileSync(process.execPath, [
    "--no-addons",
    "--input-type=module",
    "-e",
    script,
  ], {
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: "postgres://test:test@localhost:5432/currinext" },
    encoding: "utf8",
  });
  assert.equal(output, "");
});
