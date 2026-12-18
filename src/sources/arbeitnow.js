export async function fetchArbeitnow({ keywords = "", periodDays = 30 } = {}) {
  const url = "https://www.arbeitnow.com/api/job-board-api";
  const response = await fetch(url, { headers: { "User-Agent": "JobFinder-Inteligente/1.0" } });
  if (!response.ok) throw new Error(`Arbeitnow returned HTTP ${response.status}`);
  const payload = await response.json();
  const cutoff = Date.now() - periodDays * 24 * 60 * 60 * 1000;
  const terms = keywords.toLowerCase().split(/[,\s]+/).filter(Boolean);
  return (payload.data || [])
    .filter((job) => {
      const date = job.created_at ? job.created_at * 1000 : null;
      if (date && date < cutoff) return false;
      if (!terms.length) return true;
      const haystack = `${job.title} ${job.description} ${job.tags?.join(" ")}`.toLowerCase();
      return terms.some((term) => haystack.includes(term));
    })
    .map((job) => ({
      sourceJobId: job.slug || String(job.url),
      company: job.company_name || "Empresa não identificada",
      title: job.title,
      location: job.location || "Localização não informada",
      city: job.location || null,
      state: null,
      country: null,
      modality: job.remote ? "Remoto" : "Não informado",
      contractType: null,
      level: null,
      salary: null,
      description: job.description || "",
      url: job.url,
      applyUrl: job.url,
      email: null,
      whatsapp: null,
      postedAt: job.created_at ? new Date(job.created_at * 1000).toISOString() : null,
      internationalEligible: job.remote ? "Elegibilidade internacional não confirmada" : null,
      geographicRestriction: job.location || null,
    }));
}
