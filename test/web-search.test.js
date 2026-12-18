import test from "node:test";
import assert from "node:assert/strict";
import { buildPublicJobSearchLinks, jobPlatforms } from "../src/services/web-search-links.js";

test("public portal links are generated from the saved-search terms", () => {
  const links = buildPublicJobSearchLinks({
    role: "Analista de Dados",
    keywords: "SQL Power BI",
    location: "Porto Alegre",
  });
  assert.equal(links.length, 11);
  const linkedin = new URL(links[0].url);
  assert.equal(linkedin.hostname, "www.google.com");
  assert.match(linkedin.searchParams.get("q"), /site:linkedin\.com\/jobs/);
  assert.match(linkedin.searchParams.get("q"), /Porto Alegre/);
  assert.deepEqual(buildPublicJobSearchLinks({}), []);
});

test("platform access shortcuts use HTTPS and never include account credentials", () => {
  assert.ok(jobPlatforms.length >= 8);
  for (const platform of jobPlatforms) {
    assert.equal(new URL(platform.portalUrl).protocol, "https:");
    assert.equal(platform.portalUrl.includes("@"), false);
  }
});
