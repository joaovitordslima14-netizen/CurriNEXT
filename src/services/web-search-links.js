export const jobPlatforms = [
  { name: "LinkedIn Jobs", domain: "linkedin.com/jobs", portalUrl: "https://www.linkedin.com/jobs/" },
  { name: "Gupy", domain: "gupy.io", portalUrl: "https://portal.gupy.io/" },
  { name: "Indeed", domain: "indeed.com", portalUrl: "https://br.indeed.com/" },
  { name: "InfoJobs", domain: "infojobs.com.br", portalUrl: "https://www.infojobs.com.br/" },
  { name: "Vagas.com", domain: "vagas.com.br", portalUrl: "https://www.vagas.com.br/" },
  { name: "Catho", domain: "catho.com.br", portalUrl: "https://www.catho.com.br/" },
  { name: "Trabalha Brasil", domain: "trabalhabrasil.com.br", portalUrl: "https://www.trabalhabrasil.com.br/" },
  { name: "Programathor", domain: "programathor.com.br", portalUrl: "https://programathor.com.br/" },
  { name: "Glassdoor", domain: "glassdoor.com", portalUrl: "https://www.glassdoor.com/Job/index.htm" },
  { name: "Greenhouse", domain: "greenhouse.io", portalUrl: "https://www.greenhouse.io/" },
  { name: "Lever", domain: "jobs.lever.co", portalUrl: "https://jobs.lever.co/" },
];

const searchEngines = jobPlatforms;

export function buildPublicJobSearchLinks({ role = "", keywords = "", location = "" } = {}) {
  const terms = [role, keywords, location].filter(Boolean).join(" ").trim();
  if (!terms) return [];
  return searchEngines.map(({ name, domain }) => {
    const url = new URL("https://www.google.com/search");
    url.searchParams.set("q", `site:${domain} ${terms} (vaga OR emprego OR job OR careers)`);
    return { name, url: url.toString() };
  });
}
