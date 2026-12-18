import test from "node:test";
import assert from "node:assert/strict";
import { filterJobs } from "../public/job-filters.js";

const jobs = [
  { title: "Analista de Dados", company: "Acme", location: "São Paulo, SP" },
  { title: "Suporte", company: "Beta", location: "Rio de Janeiro" },
];

test("location filter matches accent-insensitively", () => {
  assert.deepEqual(filterJobs(jobs, { location: "sao paulo" }), [jobs[0]]);
});

test("text and location filters are applied together", () => {
  assert.deepEqual(filterJobs(jobs, { term: "dados", location: "sp" }), [jobs[0]]);
  assert.deepEqual(filterJobs(jobs, { term: "dados", location: "rio" }), []);
});
