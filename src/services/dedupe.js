import crypto from "node:crypto";

export function jobHash(job) {
  const normalized = [
    (job.company || "").toLowerCase().trim(),
    (job.title || "").toLowerCase().trim(),
    (job.location || "").toLowerCase().trim(),
    (job.url || "").toLowerCase().trim(),
  ];
  return crypto.createHash("sha256").update(normalized.join("|")).digest("hex");
}
