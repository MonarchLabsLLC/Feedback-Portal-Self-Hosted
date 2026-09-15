import assert from "node:assert/strict";
import test from "node:test";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { encryptCredential, decryptCredential, credentialEncryptionKey } from "../src/lib/ai/credential-crypto";
import { authenticationConfigured, developmentLoginEnabled, safeReturnTo, assertSameOrigin } from "../src/lib/install-config";
import { authorizationUrl, exchangeAuthorizationCode, validatedIdentity } from "../src/lib/oidc";
import { startMockOidc } from "./helpers/mock-oidc";
test("encrypted keys are randomized, namespace/provider bound and authenticated", () => {
 process.env.AI_SETTINGS_ENCRYPTION_KEY = randomBytes(32).toString("hex");
 const plain = "synthetic-provider-key";
 const a = encryptCredential(plain,"namespace-a","openrouter"), b = encryptCredential(plain,"namespace-a","openrouter");
 assert.notEqual(a,b); assert.ok(!a.includes(plain)); assert.equal(decryptCredential(a,"namespace-a","openrouter"),plain);
 for (const [namespace,provider] of [["namespace-b","openrouter"],["namespace-a","openai"]]) assert.throws(()=>decryptCredential(a,namespace,provider));
 assert.throws(()=>decryptCredential(a.slice(0,-5)+"aaaaa","namespace-a","openrouter"));
 delete process.env.AI_SETTINGS_ENCRYPTION_KEY; assert.equal(credentialEncryptionKey(),null); assert.throws(()=>encryptCredential(plain,"a","openai"));
 process.env.AI_SETTINGS_ENCRYPTION_KEY = "bad-key"; assert.throws(credentialEncryptionKey); delete process.env.AI_SETTINGS_ENCRYPTION_KEY;
});
test("auth configuration, exact-origin writes, dev opt-in and redirect safety", () => {
 Object.assign(process.env, { NODE_ENV: "production" }); process.env.DEV_LOGIN_ENABLED = "true"; process.env.DEV_LOGIN_EMAIL = "owner@example.test";
 assert.equal(developmentLoginEnabled(),false); assert.equal(authenticationConfigured(),false);
 Object.assign(process.env, { NODE_ENV: "development" }); assert.equal(developmentLoginEnabled(),true); process.env.DEV_LOGIN_ENABLED = "false"; assert.equal(developmentLoginEnabled(),false);
 process.env.PORTAL_ORIGIN = "http://127.0.0.1:3000";
 assertSameOrigin(new Request("http://127.0.0.1:3000/api/test",{headers:{origin:process.env.PORTAL_ORIGIN}}));
 for (const origin of ["https://127.0.0.1:3000","http://127.0.0.1:3001","http://foreign.example"]) assert.throws(()=>assertSameOrigin(new Request("http://127.0.0.1:3000/api/test",{headers:{origin}})));
 for (const path of ["https://foreign.example","//foreign.example","/\\foreign.example","/api/auth/logout","/\r\nforeign"]) assert.equal(safeReturnTo(path),"/issues");
 assert.equal(safeReturnTo("/issues?app=synthetic"),"/issues?app=synthetic");
});
test("test OIDC provider verifies signed ID token, state, nonce, PKCE and expiry", async () => {
 const provider = await startMockOidc();
 Object.assign(process.env, { NODE_ENV: "development" }); process.env.OIDC_ALLOW_LOCAL_HTTP = "true"; process.env.OIDC_ISSUER = provider.issuer;
 process.env.OIDC_CLIENT_ID = "synthetic-client"; process.env.OIDC_CLIENT_SECRET = "synthetic-provider-secret";
 process.env.OWNER_BOOTSTRAP_EMAIL = "owner@example.test"; process.env.SESSION_SECRET = randomBytes(32).toString("hex"); process.env.PORTAL_ORIGIN = "http://127.0.0.1:3000";
 async function grant(profile = "owner", patch: Partial<{state:string;nonce:string;verifier:string}> = {}) {
  const state = randomBytes(16).toString("hex"), nonce = randomBytes(16).toString("hex"), verifier = randomBytes(32).toString("base64url");
  const url = await authorizationUrl(state,nonce,verifier); url.searchParams.set("profile",profile);
  const redirect = await fetch(url,{redirect:"manual"});
  const parameters = new URL(redirect.headers.get("location")!).searchParams;
  return exchangeAuthorizationCode(parameters,patch.state || state,patch.nonce || nonce,patch.verifier || verifier);
 }
 try {
  const token = await grant(), identity = validatedIdentity(token.claims());
  assert.equal(identity.email,"owner@example.test"); assert.equal("role" in identity,false); assert.equal("tenantId" in identity,false);
  assert.notEqual(identity.userId,"owner"); assert.equal(identity.userId.length,64);
  await assert.rejects(grant("owner",{state:"wrong"})); await assert.rejects(grant("owner",{nonce:"wrong"})); await assert.rejects(grant("owner",{verifier:"wrong"}));
  await assert.rejects(grant("expired")); assert.throws(()=>validatedIdentity((awaitToken => awaitToken)({sub:"owner",email:"owner@example.test",email_verified:false})));
  const unverified = await grant("unverified"); assert.throws(()=>validatedIdentity(unverified.claims()));
  Object.assign(process.env, { NODE_ENV: "production" }); assert.equal(authenticationConfigured(),false); assert.equal(developmentLoginEnabled(),false);
 } finally { await provider.close(); }
});
test("removed automation routes, controls and historical migrations are absent", () => {
 const base = new URL("../",import.meta.url);
 for (const p of ["src/app/api/batches/route.ts","src/app/api/webhooks/agent-runs/route.ts","src/app/api/internal/codex-dispatch/route.ts","src/app/api/admin/trusted-users/route.ts","src/app/api/admin/issues/[id]/teleport/route.ts","src/app/api/admin/issues/[id]/generate-prompt/route.ts","src/app/api/attachments/[id]/make-public/route.ts"]) assert.equal(existsSync(new URL(p,base)),false,p);
 const schema = readFileSync(new URL("prisma/schema.prisma",base),"utf8");
 assert.doesNotMatch(schema,/model (Batch|AgentRun|EngineeringPrompt|AutoClaudeLink)\b|automationEnabled|githubRepository|\n\s+trusted\s*\n/);
 for (const p of [".env.example","agent-native/.env.example"]) {
  const env = readFileSync(new URL(p,base),"utf8");
  assert.doesNotMatch(env,/groove|scaleplus|mikefilsaime|ghp_[A-Za-z0-9]/i);
 }
 const env = readFileSync(new URL(".env.example",base),"utf8");
 for (const flag of ["FEEDBACK_AGENT_ENABLED","FEEDBACK_AGENT_WRITES_ENABLED","FEEDBACK_AGENT_CONSEQUENTIAL_ENABLED","DEV_LOGIN_ENABLED"]) assert.ok(env.includes(flag+"=false"));
});
