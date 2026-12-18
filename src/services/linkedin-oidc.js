import * as oidc from "openid-client";

const issuer = "https://www.linkedin.com/oauth";
const discoveryUrl = new URL("https://www.linkedin.com/oauth/.well-known/openid-configuration");
let configurationPromise;

export function getLinkedInRedirectUri() {
  if (process.env.LINKEDIN_REDIRECT_URI) return process.env.LINKEDIN_REDIRECT_URI;
  const appUrl = process.env.APP_URL;
  if (!appUrl) return null;
  return new URL("/api/auth/linkedin/callback", appUrl).toString();
}

export function isLinkedInConfigured() {
  return Boolean(
    process.env.LINKEDIN_CLIENT_ID &&
    process.env.LINKEDIN_CLIENT_SECRET &&
    getLinkedInRedirectUri(),
  );
}

export async function getLinkedInConfiguration() {
  if (!isLinkedInConfigured()) {
    throw new Error("LinkedIn OIDC não está configurado");
  }
  if (!configurationPromise) {
    configurationPromise = (async () => {
      const response = await fetch(discoveryUrl);
      if (!response.ok) {
        throw new Error(`Falha ao carregar metadados OIDC do LinkedIn (HTTP ${response.status})`);
      }
      const metadata = await response.json();
      if (metadata.issuer !== issuer) {
        throw new Error("Issuer OIDC do LinkedIn inesperado");
      }
      return new oidc.Configuration(
        metadata,
        process.env.LINKEDIN_CLIENT_ID,
        { client_secret: process.env.LINKEDIN_CLIENT_SECRET },
        oidc.ClientSecretPost(process.env.LINKEDIN_CLIENT_SECRET),
      );
    })().catch((error) => {
      configurationPromise = undefined;
      throw error;
    });
  }
  return configurationPromise;
}

export async function createLinkedInAuthorizationRequest(redirectUri) {
  const config = await getLinkedInConfiguration();
  const state = oidc.randomState();
  const nonce = oidc.randomNonce();
  const parameters = {
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid profile email",
    state,
    nonce,
  };
  let verifier = "";
  if (config.serverMetadata().code_challenge_methods_supported?.includes("S256")) {
    verifier = oidc.randomPKCECodeVerifier();
    parameters.code_challenge = await oidc.calculatePKCECodeChallenge(verifier);
    parameters.code_challenge_method = "S256";
  }
  const url = oidc.buildAuthorizationUrl(config, parameters);
  return { url, state, nonce, verifier };
}

export async function completeLinkedInAuthorization({ callbackUrl, verifier, state, nonce }) {
  const config = await getLinkedInConfiguration();
  const grantOptions = {
    expectedState: state,
    expectedNonce: nonce,
  };
  if (verifier) grantOptions.pkceCodeVerifier = verifier;
  const tokens = await oidc.authorizationCodeGrant(config, callbackUrl, grantOptions);
  const claims = tokens.claims();
  if (!claims?.sub) throw new Error("ID Token do LinkedIn não contém subject");
  const profileResponse = await oidc.fetchUserInfo(config, tokens.access_token, claims.sub);
  if (!profileResponse.ok) {
    throw new Error(`Falha ao consultar perfil OIDC do LinkedIn (HTTP ${profileResponse.status})`);
  }
  const profile = await profileResponse.json();
  if (!profile.sub || profile.sub !== claims.sub) {
    throw new Error("Subject do perfil não corresponde ao ID Token");
  }
  return {
    subject: claims.sub,
    name: profile.name || [profile.given_name, profile.family_name].filter(Boolean).join(" ") || null,
    email: profile.email || null,
    emailVerified: profile.email_verified === true,
  };
}
