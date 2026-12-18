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
  const terms = [role, keywords].filter(Boolean).join(" ").trim();
  if (!terms) return [];
  return searchEngines.map(({ name, domain }) => {
    let url;
    let kind = "Busca pública";
    if (name === "LinkedIn Jobs") {
      url = new URL("https://www.linkedin.com/jobs/search/");
      url.searchParams.set("keywords", terms);
      if (location) url.searchParams.set("location", location);
      kind = "Resultados do portal";
    } else if (name === "Gupy") {
      url = new URL("https://portal.gupy.io/job-search/term");
      url.searchParams.set("search", [terms, location].filter(Boolean).join(" "));
      kind = "Resultados do portal";
    } else if (name === "Indeed") {
      url = new URL("https://br.indeed.com/jobs");
      url.searchParams.set("q", terms);
      if (location) url.searchParams.set("l", location);
      kind = "Resultados do portal";
    } else if (name === "InfoJobs") {
      url = new URL("https://www.infojobs.com.br/empregos.aspx");
      url.searchParams.set("palabra", terms);
      if (location) url.searchParams.set("provincia", location);
      kind = "Resultados do portal";
    } else if (name === "Vagas.com") {
      const slug = terms.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      url = new URL(`https://www.vagas.com.br/vagas-de-${encodeURIComponent(slug)}`);
      kind = "Resultados do portal";
    } else if (name === "Programathor") {
      url = new URL("https://programathor.com.br/jobs");
      url.searchParams.set("search", [terms, location].filter(Boolean).join(" "));
      kind = "Resultados do portal";
    } else {
      url = new URL("https://www.google.com/search");
      url.searchParams.set("q", `site:${domain} ${terms} ${location} (vaga OR emprego OR job OR careers)`);
    }
    return { name, kind, url: url.toString() };
  });
}
