function normalizeSearchText(value) {
  return String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
}

export function filterJobs(jobs, { term = "", location = "" } = {}) {
  const normalizedTerm = normalizeSearchText(term);
  const normalizedLocation = normalizeSearchText(location);
  return jobs.filter((job) => {
    const matchesTerm = !normalizedTerm ||
      normalizeSearchText(`${job.title} ${job.company} ${job.location}`).includes(normalizedTerm);
    const matchesLocation = !normalizedLocation ||
      normalizeSearchText(job.location).includes(normalizedLocation);
    return matchesTerm && matchesLocation;
  });
}
