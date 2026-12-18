import "dotenv/config";
import express from "express";
import helmet from "helmet";
import compression from "compression";
import cookieSession from "cookie-session";
import bcrypt from "bcryptjs";
import multer from "multer";
import path from "node:path";
import fs from "node:fs";
import { initDb, query, closeDb } from "./db/index.js";
import { extractResumeText } from "./services/text-extractor.js";
import { runSearch } from "./services/search.js";

await initDb();

export const app = express();
app.disable("x-powered-by");
app.use(helmet({ contentSecurityPolicy: false }));
app.use(compression());
app.use(express.json({ limit: "2mb" }));
app.use(cookieSession({
  name: "jobfinder",
  keys: [process.env.SESSION_SECRET || "development-only-change-this-secret"],
  maxAge: 30 * 24 * 60 * 60 * 1000,
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
}));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    const allowed = [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];
    callback(allowed.includes(file.mimetype) ? null : new Error("Formato permitido: PDF, DOC ou DOCX"), file);
  },
});

function requireAuth(req, res, next) {
  if (!req.session?.userId) return res.status(401).json({ error: "Autenticação necessária" });
  next();
}

app.get("/api/health", (_req, res) => res.json({ ok: true, service: "JobFinder Inteligente" }));

app.post("/api/auth/register", async (req, res, next) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password || password.length < 8) {
      return res.status(400).json({ error: "Informe nome, e-mail e uma senha com 8 ou mais caracteres" });
    }
    const passwordHash = await bcrypt.hash(password, 12);
    const result = await query(
      "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?) RETURNING id, name, email",
      [name.trim(), email.trim().toLowerCase(), passwordHash],
    );
    const user = result.rows?.[0] || (await query("SELECT id, name, email FROM users WHERE email = ?", [email.trim().toLowerCase()])).rows[0];
    req.session.userId = user.id;
    res.status(201).json({ user });
  } catch (error) {
    if (String(error.message).includes("UNIQUE") || String(error.message).includes("unique")) {
      return res.status(409).json({ error: "Este e-mail já está cadastrado" });
    }
    next(error);
  }
});

app.post("/api/auth/login", async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const result = await query("SELECT * FROM users WHERE email = ?", [String(email || "").trim().toLowerCase()]);
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(password || "", user.password_hash))) {
      return res.status(401).json({ error: "E-mail ou senha inválidos" });
    }
    req.session.userId = user.id;
    res.json({ user: { id: user.id, name: user.name, email: user.email } });
  } catch (error) { next(error); }
});

app.post("/api/auth/logout", (req, res) => {
  req.session = null;
  res.json({ ok: true });
});

app.get("/api/auth/me", requireAuth, async (req, res, next) => {
  try {
    const result = await query("SELECT id, name, email FROM users WHERE id = ?", [req.session.userId]);
    res.json({ user: result.rows[0] || null });
  } catch (error) { next(error); }
});

app.get("/api/profile", requireAuth, async (req, res, next) => {
  try {
    const result = await query("SELECT * FROM professional_profiles WHERE user_id = ?", [req.session.userId]);
    res.json({ profile: result.rows[0] || null });
  } catch (error) { next(error); }
});

app.put("/api/profile", requireAuth, async (req, res, next) => {
  try {
    const fields = ["areas", "roles", "keywords", "technologies", "experience_level", "education", "modalities", "locations", "salary", "contract_types"];
    const values = fields.map((field) => typeof req.body[field] === "object" ? JSON.stringify(req.body[field]) : req.body[field] || null);
    const existing = await query("SELECT id FROM professional_profiles WHERE user_id = ?", [req.session.userId]);
    if (existing.rows.length) {
      await query(`UPDATE professional_profiles SET ${fields.map((field) => `${field} = ?`).join(", ")}, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?`,
        [...values, req.session.userId]);
    } else {
      await query(`INSERT INTO professional_profiles (user_id, ${fields.join(", ")}) VALUES (?, ${fields.map(() => "?").join(", ")})`,
        [req.session.userId, ...values]);
    }
    res.json({ ok: true });
  } catch (error) { next(error); }
});

app.get("/api/resumes", requireAuth, async (req, res, next) => {
  try {
    const result = await query(
      "SELECT id, name, description, area, target_role, version, is_primary, file_name, mime_type, created_at FROM resumes WHERE user_id = ? ORDER BY is_primary DESC, created_at DESC",
      [req.session.userId],
    );
    res.json({ resumes: result.rows });
  } catch (error) { next(error); }
});

app.post("/api/resumes", requireAuth, upload.single("file"), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: "Selecione um arquivo PDF, DOC ou DOCX" });
    const extractedText = await extractResumeText(req.file);
    const result = await query(
      `INSERT INTO resumes (user_id, name, description, area, target_role, version, is_primary, file_name, mime_type, file_data, extracted_text)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      [
        req.session.userId, req.body.name || req.file.originalname, req.body.description || null,
        req.body.area || null, req.body.target_role || null, req.body.version || "1",
        req.body.is_primary === "true" || req.body.is_primary === true ? 1 : 0,
        req.file.originalname, req.file.mimetype, req.file.buffer, extractedText,
      ],
    );
    let id = result.rows?.[0]?.id;
    if (!id) id = (await query("SELECT id FROM resumes WHERE user_id = ? ORDER BY id DESC LIMIT 1", [req.session.userId])).rows[0].id;
    if (req.body.is_primary === "true" || req.body.is_primary === true) {
      await query("UPDATE resumes SET is_primary = 0 WHERE user_id = ? AND id != ?", [req.session.userId, id]);
    }
    res.status(201).json({ id, extractedCharacters: extractedText.length });
  } catch (error) { next(error); }
});

app.get("/api/resumes/:id/download", requireAuth, async (req, res, next) => {
  try {
    const result = await query("SELECT * FROM resumes WHERE id = ? AND user_id = ?", [req.params.id, req.session.userId]);
    const resume = result.rows[0];
    if (!resume) return res.status(404).json({ error: "Currículo não encontrado" });
    res.setHeader("Content-Type", resume.mime_type || "application/octet-stream");
    res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(resume.file_name)}`);
    res.send(resume.file_data);
  } catch (error) { next(error); }
});

app.post("/api/resumes/:id/primary", requireAuth, async (req, res, next) => {
  try {
    await query("UPDATE resumes SET is_primary = 0 WHERE user_id = ?", [req.session.userId]);
    await query("UPDATE resumes SET is_primary = 1 WHERE id = ? AND user_id = ?", [req.params.id, req.session.userId]);
    res.json({ ok: true });
  } catch (error) { next(error); }
});

app.delete("/api/resumes/:id", requireAuth, async (req, res, next) => {
  try {
    await query("DELETE FROM resumes WHERE id = ? AND user_id = ?", [req.params.id, req.session.userId]);
    res.json({ ok: true });
  } catch (error) { next(error); }
});

app.get("/api/searches", requireAuth, async (req, res, next) => {
  try {
    const result = await query("SELECT * FROM saved_searches WHERE user_id = ? ORDER BY created_at DESC", [req.session.userId]);
    res.json({ searches: result.rows });
  } catch (error) { next(error); }
});

app.post("/api/searches", requireAuth, async (req, res, next) => {
  try {
    if (!req.body.name) return res.status(400).json({ error: "Informe o nome da pesquisa" });
    const result = await query(
      `INSERT INTO saved_searches (user_id, name, role, area, keywords, technologies, level, modalities, locations, period_days, contract_types)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      [
        req.session.userId, req.body.name, req.body.role || null, req.body.area || null,
        req.body.keywords || null, req.body.technologies || null, req.body.level || null,
        JSON.stringify(req.body.modalities || []), JSON.stringify(req.body.locations || []),
        req.body.period_days || 30, JSON.stringify(req.body.contract_types || []),
      ],
    );
    res.status(201).json({ id: result.rows?.[0]?.id || null });
  } catch (error) { next(error); }
});

app.delete("/api/searches/:id", requireAuth, async (req, res, next) => {
  try {
    await query("DELETE FROM saved_searches WHERE id = ? AND user_id = ?", [req.params.id, req.session.userId]);
    res.json({ ok: true });
  } catch (error) { next(error); }
});

app.get("/api/jobs", requireAuth, async (req, res, next) => {
  try {
    let sql = "SELECT * FROM jobs WHERE user_id = ?";
    const params = [req.session.userId];
    const status = req.query.status;
    if (status === "saved") sql += " AND is_saved = 1";
    else if (status === "ignored") sql += " AND is_ignored = 1";
    else if (status === "applications") sql += " AND status != 'ignored'";
    else sql += " AND is_ignored = 0";
    sql += " ORDER BY created_at DESC";
    if (req.query.limit) sql += " LIMIT " + Math.min(Number(req.query.limit) || 100, 100);
    const result = await query(sql, params);
    res.json({ jobs: result.rows });
  } catch (error) { next(error); }
});

app.post("/api/jobs/:id/action", requireAuth, async (req, res, next) => {
  try {
    const job = (await query("SELECT id FROM jobs WHERE id = ? AND user_id = ?", [req.params.id, req.session.userId])).rows[0];
    if (!job) return res.status(404).json({ error: "Vaga não encontrada" });
    const action = req.body.action;
    const allowed = ["opened", "saved", "ignored", "applied", "interview", "approved", "rejected"];
    if (!allowed.includes(action)) return res.status(400).json({ error: "Ação inválida" });
    if (action === "saved") await query("UPDATE jobs SET is_saved = 1, status = 'saved' WHERE id = ?", [job.id]);
    if (action === "ignored") await query("UPDATE jobs SET is_ignored = 1, status = 'ignored' WHERE id = ?", [job.id]);
    if (action === "opened") await query("UPDATE jobs SET status = 'opened' WHERE id = ?", [job.id]);
    if (action === "applied") await query("UPDATE jobs SET status = 'applied' WHERE id = ?", [job.id]);
    if (["interview", "approved", "rejected"].includes(action)) await query("UPDATE jobs SET status = ? WHERE id = ?", [action, job.id]);

    await query("INSERT INTO action_history (user_id, job_id, action, details) VALUES (?, ?, ?, ?)",
      [req.session.userId, job.id, action, req.body.details || null]);
    if (action === "opened") {
      await query(
        "INSERT INTO applications (user_id, job_id, resume_id, status, opened_at) VALUES (?, ?, (SELECT recommended_resume_id FROM jobs WHERE id = ?), 'opened', CURRENT_TIMESTAMP)",
        [req.session.userId, job.id, job.id],
      ).catch(() => {});
    }
    if (action === "applied") {
      await query(
        "UPDATE applications SET status = 'applied', applied_at = CURRENT_TIMESTAMP, resume_id = (SELECT recommended_resume_id FROM jobs WHERE id = ?) WHERE user_id = ? AND job_id = ?",
        [job.id, req.session.userId, job.id],
      );
    }
    res.json({ ok: true });
  } catch (error) { next(error); }
});

app.get("/api/sources", requireAuth, async (_req, res, next) => {
  try {
    const result = await query("SELECT * FROM sources ORDER BY name");
    res.json({ sources: result.rows });
  } catch (error) { next(error); }
});

app.post("/api/search/run", requireAuth, async (req, res, next) => {
  try {
    const result = await runSearch({ userId: req.session.userId, searchId: req.body.searchId || null, search: req.body.search || req.body });
    res.json(result);
  } catch (error) { next(error); }
});

app.post("/api/cron/run", async (req, res, next) => {
  try {
    if (process.env.CRON_SECRET && req.headers["x-cron-secret"] !== process.env.CRON_SECRET) {
      return res.status(401).json({ error: "Cron não autorizado" });
    }
    const searches = await query("SELECT id, user_id, name, role, area, keywords, technologies, level, modalities, locations, period_days, contract_types FROM saved_searches WHERE active = 1");
    const results = [];
    for (const search of searches.rows) results.push({ searchId: search.id, ...(await runSearch({ userId: search.user_id, searchId: search.id, search: { ...search, periodDays: search.period_days } })) });
    res.json({ runs: results.length, results });
  } catch (error) { next(error); }
});

app.get("/api/runs", requireAuth, async (req, res, next) => {
  try {
    const result = await query("SELECT * FROM search_runs WHERE user_id = ? ORDER BY started_at DESC LIMIT 50", [req.session.userId]);
    res.json({ runs: result.rows });
  } catch (error) { next(error); }
});

app.get("/api/dashboard", requireAuth, async (req, res, next) => {
  try {
    const [jobs, saved, applied, ignored] = await Promise.all([
      query("SELECT COUNT(*) AS count FROM jobs WHERE user_id = ? AND is_ignored = 0", [req.session.userId]),
      query("SELECT COUNT(*) AS count FROM jobs WHERE user_id = ? AND is_saved = 1", [req.session.userId]),
      query("SELECT COUNT(*) AS count FROM jobs WHERE user_id = ? AND status = 'applied'", [req.session.userId]),
      query("SELECT COUNT(*) AS count FROM jobs WHERE user_id = ? AND is_ignored = 1", [req.session.userId]),
    ]);
    res.json({
      opportunities: Number(jobs.rows[0]?.count || 0),
      saved: Number(saved.rows[0]?.count || 0),
      applied: Number(applied.rows[0]?.count || 0),
      ignored: Number(ignored.rows[0]?.count || 0),
    });
  } catch (error) { next(error); }
});

app.use("/api", (_req, res) => res.status(404).json({ error: "Endpoint não encontrado" }));
app.use(express.static(path.resolve("public")));
app.use((req, res, next) => {
  if (req.method === "GET" && req.accepts("html")) {
    return res.sendFile(path.resolve("public", "index.html"));
  }
  next();
});

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(error.status || 500).json({ error: error.message || "Erro interno" });
});
