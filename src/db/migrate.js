import "dotenv/config";
import { initDb, query, dbKind, closeDb } from "./index.js";

const sqliteSchema = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL, linkedin_sub TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS resumes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, name TEXT NOT NULL,
  description TEXT, area TEXT, target_role TEXT, version TEXT DEFAULT '1',
  is_primary INTEGER DEFAULT 0, file_name TEXT NOT NULL, mime_type TEXT,
  file_data BLOB NOT NULL, extracted_text TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS professional_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER UNIQUE,
  areas TEXT, roles TEXT, keywords TEXT, technologies TEXT, experience_level TEXT,
  education TEXT, modalities TEXT, locations TEXT, salary TEXT, contract_types TEXT,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS saved_searches (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, name TEXT NOT NULL,
  role TEXT, area TEXT, keywords TEXT, technologies TEXT, level TEXT,
  modalities TEXT, locations TEXT, period_days INTEGER DEFAULT 30, contract_types TEXT,
  active INTEGER DEFAULT 1, created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS sources (
  id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT UNIQUE, name TEXT NOT NULL,
  method TEXT NOT NULL, status TEXT DEFAULT 'active', config TEXT,
  last_run_at DATETIME, jobs_found INTEGER DEFAULT 0, last_error TEXT
);
CREATE TABLE IF NOT EXISTS jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, source_id INTEGER, source_job_id TEXT,
  user_id INTEGER, company TEXT, title TEXT, location TEXT, city TEXT, state TEXT,
  country TEXT, modality TEXT, contract_type TEXT, level TEXT, salary TEXT,
  description TEXT, url TEXT NOT NULL, apply_url TEXT, email TEXT, whatsapp TEXT,
  posted_at DATETIME, expires_at DATETIME, latitude REAL, longitude REAL,
  international_eligible TEXT, geographic_restriction TEXT, raw_hash TEXT UNIQUE,
  status TEXT DEFAULT 'found', is_saved INTEGER DEFAULT 0, is_ignored INTEGER DEFAULT 0,
  compatibility INTEGER DEFAULT 0, compatibility_reasons TEXT, recommended_resume_id INTEGER,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY(source_id) REFERENCES sources(id), FOREIGN KEY(recommended_resume_id) REFERENCES resumes(id)
);
CREATE TABLE IF NOT EXISTS applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, job_id INTEGER NOT NULL,
  resume_id INTEGER, status TEXT DEFAULT 'found', opened_at DATETIME, applied_at DATETIME,
  notes TEXT, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY(job_id) REFERENCES jobs(id) ON DELETE CASCADE,
  FOREIGN KEY(resume_id) REFERENCES resumes(id)
);
CREATE TABLE IF NOT EXISTS action_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, job_id INTEGER,
  action TEXT NOT NULL, details TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY(job_id) REFERENCES jobs(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS search_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, search_id INTEGER,
  started_at DATETIME DEFAULT CURRENT_TIMESTAMP, finished_at DATETIME,
  jobs_found INTEGER DEFAULT 0, jobs_new INTEGER DEFAULT 0, error TEXT,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY(search_id) REFERENCES saved_searches(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS oauth_transactions (
  state_hash TEXT PRIMARY KEY, nonce TEXT NOT NULL, verifier TEXT NOT NULL,
  redirect_uri TEXT NOT NULL, expires_at DATETIME NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_jobs_user_status ON jobs(user_id, status);
CREATE INDEX IF NOT EXISTS idx_jobs_raw_hash ON jobs(raw_hash);
CREATE INDEX IF NOT EXISTS idx_applications_user_status ON applications(user_id, status);
`;

const postgresSchema = sqliteSchema
  .replace(/INTEGER PRIMARY KEY AUTOINCREMENT/g, "SERIAL PRIMARY KEY")
  .replace(/DATETIME/g, "TIMESTAMPTZ")
  .replace(/TEXT UNIQUE/g, "TEXT UNIQUE")
  .replace(/INTEGER/g, "INTEGER")
  .replace(/BLOB/g, "BYTEA")
  .replace(/UNIQUE\)/g, "UNIQUE)")
  .replace(/user_id INTEGER NOT UNIQUE/g, "user_id INTEGER UNIQUE");

await initDb();
const statements = (dbKind === "postgres" ? postgresSchema : sqliteSchema)
  .split(";")
  .map((statement) => statement.trim())
  .filter(Boolean);
for (const statement of statements) await query(statement);
const userColumns = dbKind === "postgres"
  ? await query("SELECT column_name FROM information_schema.columns WHERE table_name = 'users'")
  : await query("PRAGMA table_info(users)");
const hasLinkedInSubject = userColumns.rows.some((column) =>
  (dbKind === "postgres" ? column.column_name : column.name) === "linkedin_sub");
if (!hasLinkedInSubject) {
  await query("ALTER TABLE users ADD COLUMN linkedin_sub TEXT");
}
await query("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_linkedin_sub ON users(linkedin_sub)");
const legacyWebSearch = await query("SELECT id FROM sources WHERE key = ?", ["brave-search"]);
if (legacyWebSearch.rows[0]) {
  const legacyJobs = await query("SELECT COUNT(*) AS count FROM jobs WHERE source_id = ?", [legacyWebSearch.rows[0].id]);
  if (Number(legacyJobs.rows[0].count) > 0) {
    await query("UPDATE sources SET status = ? WHERE id = ?", ["inactive", legacyWebSearch.rows[0].id]);
  } else {
    await query("DELETE FROM sources WHERE id = ?", [legacyWebSearch.rows[0].id]);
  }
}
if (dbKind === "sqlite") {
  await query("INSERT OR IGNORE INTO sources (key, name, method, status) VALUES (?, ?, ?, ?)",
    ["remotive", "Remotive", "Public API", "active"]);
  await query("INSERT OR IGNORE INTO sources (key, name, method, status) VALUES (?, ?, ?, ?)",
    ["arbeitnow", "Arbeitnow", "Public API", "active"]);
} else {
  await query("INSERT INTO sources (key, name, method, status) VALUES (?, ?, ?, ?) ON CONFLICT (key) DO NOTHING",
    ["remotive", "Remotive", "Public API", "active"]);
  await query("INSERT INTO sources (key, name, method, status) VALUES (?, ?, ?, ?) ON CONFLICT (key) DO NOTHING",
    ["arbeitnow", "Arbeitnow", "Public API", "active"]);
}
await closeDb();
console.log(`Migration completed using ${dbKind}`);
