import test from "node:test";
import assert from "node:assert/strict";
import { buildPublicJobSearchLinks, jobPlatforms } from "../src/services/web-search-links.js";

test("public portal links are generated from the saved-search terms", () => {
  const links = buildPublicJobSearchLinks({
    role: "Analista de Dados",
    keywords: "SQL Power BI",
    location: "Porto Alegre",
  });
  assert.equal(links.length, 9);
  assert.equal(links.some(({ name }) => ["Greenhouse", "Lever"].includes(name)), false);
  const linkedin = new URL(links[0].url);
  assert.equal(linkedin.hostname, "www.linkedin.com");
  assert.equal(linkedin.pathname, "/jobs/search/");
  assert.equal(linkedin.searchParams.get("keywords"), "Analista de Dados SQL Power BI");
  assert.equal(linkedin.searchParams.get("location"), "Porto Alegre");
  const gupy = new URL(links[1].url);
  assert.equal(gupy.hostname, "portal.gupy.io");
  assert.equal(gupy.pathname, "/job-search/term");
  assert.match(gupy.searchParams.get("search"), /Porto Alegre/);
  assert.deepEqual(buildPublicJobSearchLinks({}), []);
});

test("platform access shortcuts use HTTPS and never include account credentials", () => {
  assert.equal(jobPlatforms.some(({ name }) => ["Greenhouse", "Lever"].includes(name)), false);
  for (const platform of jobPlatforms) {
    assert.equal(new URL(platform.portalUrl).protocol, "https:");
    assert.equal(platform.portalUrl.includes("@"), false);
  }
});
