import "server-only";
import * as client from "openid-client";
import { createHash } from "node:crypto";
import { authenticationConfigured, portalOrigin } from "./install-config";
let configuration: Promise<client.Configuration> | undefined;
export function getOidcConfig() {
  if (!authenticationConfigured()) throw new Error("Complete OIDC, origin, session secret, and owner setup in INSTALL.md");
  return configuration ??= client.discovery(new URL(process.env.OIDC_ISSUER!), process.env.OIDC_CLIENT_ID!, {
    client_id: process.env.OIDC_CLIENT_ID!,
    ...(process.env.OIDC_CLIENT_SECRET ? { client_secret: process.env.OIDC_CLIENT_SECRET, token_endpoint_auth_method: "client_secret_post" } : { token_endpoint_auth_method: "none" }),
  }, undefined, { timeout: 10, ...(process.env.NODE_ENV !== "production" && process.env.OIDC_ALLOW_LOCAL_HTTP === "true" ? { execute: [client.allowInsecureRequests] } : {}) })
    .catch(() => { configuration = undefined; throw new Error("OIDC discovery failed; check installer-owned configuration"); });
}
export const callbackUrl = () => portalOrigin() + "/api/auth/oidc/callback";
export async function authorizationUrl(state: string, nonce: string, verifier: string) {
  return client.buildAuthorizationUrl(await getOidcConfig(), { redirect_uri: callbackUrl(), scope: "openid profile email", response_type: "code", state, nonce, code_challenge: await client.calculatePKCECodeChallenge(verifier), code_challenge_method: "S256" });
}
export async function exchangeAuthorizationCode(parameters: URLSearchParams, state: string, nonce: string, verifier: string) {
  const url = new URL(callbackUrl()); parameters.forEach((v, k) => url.searchParams.append(k, v));
  return client.authorizationCodeGrant(await getOidcConfig(), url, { expectedState: state, expectedNonce: nonce, pkceCodeVerifier: verifier, idTokenExpected: true });
}
export function validatedIdentity(claims: Record<string, unknown> | undefined) {
  if (!claims || typeof claims.sub !== "string" || !claims.sub || claims.sub.length > 1024 || typeof claims.email !== "string" || claims.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(claims.email.trim()) || claims.email_verified !== true) throw new Error("Identity provider must supply a verified email and subject");
  return { userId: createHash("sha256").update(JSON.stringify([process.env.OIDC_ISSUER, claims.sub])).digest("hex"), email: claims.email.trim().toLowerCase(), name: typeof claims.name === "string" ? claims.name.slice(0, 200) : "User" };
}
export async function getLogoutUrl(redirect: string) {
  const endpoint = (await getOidcConfig()).serverMetadata().end_session_endpoint; if (!endpoint) return null;
  const url = new URL(endpoint); url.searchParams.set("post_logout_redirect_uri", redirect); url.searchParams.set("client_id", process.env.OIDC_CLIENT_ID!); return url.toString();
}
