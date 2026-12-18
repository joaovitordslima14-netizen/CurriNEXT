import test from "node:test";
import assert from "node:assert/strict";
import { buildPublicJobSearchLinks } from "../src/services/web-search-links.js";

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
