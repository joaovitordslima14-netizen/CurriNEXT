const searchEngines = [
  { name: "LinkedIn Jobs", domain: "linkedin.com/jobs" },
  { name: "Gupy", domain: "gupy.io" },
  { name: "Indeed", domain: "indeed.com" },
  { name: "InfoJobs", domain: "infojobs.com.br" },
  { name: "Vagas.com", domain: "vagas.com.br" },
  { name: "Catho", domain: "catho.com.br" },
  { name: "Trabalha Brasil", domain: "trabalhabrasil.com.br" },
  { name: "Programathor", domain: "programathor.com.br" },
  { name: "Glassdoor", domain: "glassdoor.com" },
  { name: "Greenhouse", domain: "greenhouse.io" },
  { name: "Lever", domain: "jobs.lever.co" },
];

export function buildPublicJobSearchLinks({ role = "", keywords = "", location = "" } = {}) {
  const terms = [role, keywords, location].filter(Boolean).join(" ").trim();
  if (!terms) return [];
  return searchEngines.map(({ name, domain }) => {
    const url = new URL("https://www.google.com/search");
    url.searchParams.set("q", `site:${domain} ${terms} (vaga OR emprego OR job OR careers)`);
    return { name, url: url.toString() };
  });
}
