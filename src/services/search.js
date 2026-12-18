import { query, dbKind } from "../db/index.js";
import { fetchRemotive } from "../sources/remotive.js";
import { fetchArbeitnow } from "../sources/arbeitnow.js";
import { jobHash } from "./dedupe.js";
import { calculateCompatibility } from "./compatibility.js";

export async function runSearch({ userId, searchId = null, search = {} }) {
  const started = dbKind === "postgres"
    ? await query(
      "INSERT INTO search_runs (user_id, search_id, started_at) VALUES (?, ?, CURRENT_TIMESTAMP) RETURNING id",
      [userId, searchId],
    )
    : await query(
      "INSERT INTO search_runs (user_id, search_id, started_at) VALUES (?, ?, CURRENT_TIMESTAMP)",
      [userId, searchId],
    );
  const runId = dbKind === "postgres" ? started.rows[0].id : started.lastID;

  let found = 0;
  let added = 0;
  const errors = [];
  const connectors = [
    ["remotive", fetchRemotive],
    ["arbeitnow", fetchArbeitnow],
  ];

  for (const [key, connector] of connectors) {
    try {
      const sourceResult = await query("SELECT id FROM sources WHERE key = ?", [key]);
      const source = sourceResult.rows[0];
      if (!source) continue;
      const jobs = await connector({
        role: search.role || "",
        keywords: [search.role, search.keywords, search.technologies].filter(Boolean).join(" "),
        locations: Array.isArray(search.locations) ? search.locations.join(" ") : search.locations || "",
        periodDays: search.periodDays || 30,
      });
      found += jobs.length;

      for (const job of jobs) {
        const hash = jobHash(job);
        const existing = await query(
          "SELECT id FROM jobs WHERE raw_hash = ? OR (source_job_id = ? AND source_id = ?)",
          [hash, job.sourceJobId, source.id],
        );
        if (existing.rows.length) continue;

        const resumes = await query(
          "SELECT id, extracted_text, is_primary, created_at FROM resumes WHERE user_id = ? ORDER BY is_primary DESC, created_at DESC",
          [userId],
        );
        let recommended = null;
        let compatibility = { score: 0, reasons: [], missing: [] };
        for (const resume of resumes.rows) {
          const candidate = calculateCompatibility(job, resume.extracted_text || "", search);
          if (candidate.score > compatibility.score) {
            compatibility = candidate;
            recommended = resume.id;
          }
        }

        await query(
          `INSERT INTO jobs (
            source_id, source_job_id, user_id, company, title, location, city, state, country,
            modality, contract_type, level, salary, description, url, apply_url, email, whatsapp,
            posted_at, international_eligible, geographic_restriction, raw_hash,
            compatibility, compatibility_reasons, recommended_resume_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            source.id, job.sourceJobId, userId, job.company, job.title, job.location,
            job.city, job.state, job.country, job.modality, job.contractType, job.level,
            job.salary, job.description, job.url, job.applyUrl, job.email, job.whatsapp,
            job.postedAt, job.internationalEligible, job.geographicRestriction, hash,
            compatibility.score, JSON.stringify({ reasons: compatibility.reasons, missing: compatibility.missing }),
            recommended,
          ],
        );
        added++;
      }
      await query(
        "UPDATE sources SET last_run_at = CURRENT_TIMESTAMP, jobs_found = ?, last_error = NULL WHERE id = ?",
        [jobs.length, source.id],
      );
    } catch (error) {
      errors.push(`${key}: ${error.message}`);
      await query("UPDATE sources SET last_error = ? WHERE key = ?", [error.message, key]);
    }
  }

  await query(
    "UPDATE search_runs SET finished_at = CURRENT_TIMESTAMP, jobs_found = ?, jobs_new = ?, error = ? WHERE id = ?",
    [found, added, errors.length ? errors.join("; ") : null, runId],
  );
  return { found, added, errors };
}
