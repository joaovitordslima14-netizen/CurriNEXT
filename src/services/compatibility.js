function tokens(text) {
  return new Set(String(text || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .match(/[a-z0-9+#.-]+/g) || []);
}

export function calculateCompatibility(job, resumeText = "", profile = {}) {
  const resume = tokens(`${resumeText} ${profile.technologies || ""} ${profile.roles || ""}`);
  const jobTokens = tokens(`${job.title} ${job.description}`);
  const weighted = [...jobTokens].filter((token) =>
    token.length >= 3 && !["para", "com", "como", "the", "and", "will", "that", "from"].includes(token));
  const matches = weighted.filter((token) => resume.has(token));
  const score = weighted.length ? Math.min(100, Math.round((matches.length / Math.min(weighted.length, 30)) * 100)) : 0;
  const reasons = matches.slice(0, 8);
  const missing = weighted.filter((token) => !resume.has(token)).slice(0, 8);
  return { score, reasons, missing };
}
