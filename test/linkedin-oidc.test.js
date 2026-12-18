import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { app } from "../src/app.js";

test("LinkedIn login is reported as unavailable until credentials are configured", async () => {
  const saved = {
    clientId: process.env.LINKEDIN_CLIENT_ID,
    clientSecret: process.env.LINKEDIN_CLIENT_SECRET,
    appUrl: process.env.APP_URL,
    redirectUri: process.env.LINKEDIN_REDIRECT_URI,
  };
  delete process.env.LINKEDIN_CLIENT_ID;
  delete process.env.LINKEDIN_CLIENT_SECRET;
  delete process.env.APP_URL;
  delete process.env.LINKEDIN_REDIRECT_URI;
  try {
    const status = await request(app).get("/api/auth/linkedin/status");
    const start = await request(app).get("/api/auth/linkedin");
    assert.equal(status.status, 200);
    assert.equal(status.body.configured, false);
    assert.equal(start.status, 503);
  } finally {
    if (saved.clientId !== undefined) process.env.LINKEDIN_CLIENT_ID = saved.clientId;
    if (saved.clientSecret !== undefined) process.env.LINKEDIN_CLIENT_SECRET = saved.clientSecret;
    if (saved.appUrl !== undefined) process.env.APP_URL = saved.appUrl;
    if (saved.redirectUri !== undefined) process.env.LINKEDIN_REDIRECT_URI = saved.redirectUri;
  }
});

test("LinkedIn callback rejects requests without an OAuth session", async () => {
  const response = await request(app)
    .get("/api/auth/linkedin/callback?code=not-a-real-code&state=not-a-real-state");
  assert.equal(response.status, 302);
  assert.equal(response.headers.location, "/?auth=linkedin_failed");
});
