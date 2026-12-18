export async function fetchRemotive({ keywords = "", periodDays = 30 } = {}) {
  const url = new URL("https://remotive.com/api/remote-jobs");
  if (keywords) url.searchParams.set("search", keywords);
  url.searchParams.set("limit", "100");
  const response = await fetch(url, { headers: { "User-Agent": "JobFinder-Inteligente/1.0" } });
  if (!response.ok) throw new Error(`Remotive returned HTTP ${response.status}`);
  const payload = await response.json();
  const cutoff = Date.now() - periodDays * 24 * 60 * 60 * 1000;
  return (payload.jobs || [])
    .filter((job) => !job.publication_date || Date.parse(job.publication_date) >= cutoff)
    .map((job) => ({
      sourceJobId: String(job.id),
      company: job.company_name || "Empresa não identificada",
      title: job.title,
      location: job.candidate_required_location || "Remoto",
      city: null,
      state: null,
      country: null,
      modality: "Remoto",
      contractType: job.job_type || null,
      level: null,
      salary: job.salary || null,
      description: job.description || "",
      url: job.url,
      applyUrl: job.url,
      email: null,
      whatsapp: null,
      postedAt: job.publication_date ? new Date(job.publication_date).toISOString() : null,
      internationalEligible: "Elegibilidade internacional não confirmada",
      geographicRestriction: job.candidate_required_location || null,
    }));
}
