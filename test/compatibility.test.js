import test from "node:test";
import assert from "node:assert/strict";
import { calculateCompatibility } from "../src/services/compatibility.js";
import { jobHash } from "../src/services/dedupe.js";

test("compatibility rewards matching technologies and explains missing terms", () => {
  const result = calculateCompatibility(
    { title: "Analista de Dados Júnior", description: "Power BI SQL Excel análise de indicadores" },
    "Experiência com SQL, Excel e Power BI",
  );
  assert.equal(result.score > 0, true);
  assert.ok(Array.isArray(result.reasons));
  assert.ok(Array.isArray(result.missing));
});

test("deduplication hash is stable", () => {
  const job = { company: "Empresa X", title: "Analista", location: "Porto Alegre", url: "https://example.com/1" };
  assert.equal(jobHash(job), jobHash({ ...job }));
});
