import { createServer, type ServerResponse, type RequestListener } from "node:http";
import { createServer as createSecureServer } from "node:https";
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
export async function startMockOidc(port = 0, tls?: { key: string; cert: string }) {
 const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
 const jwk = { ...publicKey.export({ format: "jwk" }), kid: "synthetic-test-key", alg: "RS256", use: "sig" };
 const codes = new Map<string, { nonce: string; challenge: string; email: string; verified: boolean; expOffset: number; subject: string }>();
 let issuer = "";
 const json = (r: ServerResponse, data: unknown, status = 200) => { r.writeHead(status, { "Content-Type": "application/json" }); r.end(JSON.stringify(data)); };
 const handler: RequestListener = async (req, res) => {
  const url = new URL(req.url!, issuer);
  if (url.pathname === "/.well-known/openid-configuration") return json(res, { issuer, authorization_endpoint: issuer+"/authorize", token_endpoint: issuer+"/token", jwks_uri: issuer+"/jwks", response_types_supported: ["code"], subject_types_supported: ["public"], id_token_signing_alg_values_supported: ["RS256"], token_endpoint_auth_methods_supported: ["client_secret_post"], code_challenge_methods_supported: ["S256"] });
  if (url.pathname === "/jwks") return json(res, { keys: [jwk] });
  if (url.pathname === "/authorize") {
   const code = randomBytes(16).toString("hex");
   const profile = url.searchParams.get("profile") || "owner";
   codes.set(code, { nonce: url.searchParams.get("nonce")!, challenge: url.searchParams.get("code_challenge")!, email: profile+"@example.test", verified: profile !== "unverified", expOffset: profile === "expired" ? -60 : 3600, subject: profile });
   const callback = new URL(url.searchParams.get("redirect_uri")!);
   callback.searchParams.set("code",code); callback.searchParams.set("state",url.searchParams.get("state")!);
   res.writeHead(302,{Location:callback.toString()});return res.end();
  }
  if (url.pathname === "/token") {
   let raw = ""; for await (const chunk of req) raw += chunk;
   const input = new URLSearchParams(raw), value = codes.get(input.get("code")!);
   codes.delete(input.get("code")!);
   if (!value || input.get("client_id") !== "synthetic-client" || input.get("client_secret") !== "synthetic-provider-secret" || createHash("sha256").update(input.get("code_verifier") || "").digest("base64url") !== value.challenge) return json(res,{error:"invalid_grant"},400);
   const now = Math.floor(Date.now()/1000), header = Buffer.from(JSON.stringify({alg:"RS256",kid:jwk.kid})).toString("base64url");
   const payload = Buffer.from(JSON.stringify({iss:issuer,aud:"synthetic-client",sub:value.subject,email:value.email,email_verified:value.verified,name:"Synthetic "+value.subject,nonce:value.nonce,iat:now,exp:now+value.expOffset,roles:["superadmin"],realm_access:{roles:["admin"]}})).toString("base64url");
   const token = header+"."+payload+"."+sign("RSA-SHA256",Buffer.from(header+"."+payload),privateKey).toString("base64url");
   return json(res,{access_token:"synthetic-access-token",token_type:"Bearer",expires_in:3600,id_token:token});
  }
  json(res,{error:"not_found"},404);
 };
 const server = tls ? createSecureServer(tls, handler) : createServer(handler);
 await new Promise<void>(resolve => server.listen(port,"127.0.0.1",resolve));
 const address = server.address(); if (!address || typeof address === "string") throw Error("Mock provider failed");
 issuer = (tls ? "https://localhost:" : "http://127.0.0.1:")+address.port;
 return { issuer, close: () => new Promise<void>((resolve,reject) => { server.close(e=>e?reject(e):resolve()); server.closeAllConnections(); }) };
}
