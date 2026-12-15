import assert from "node:assert/strict";
import test from "node:test";
import { randomBytes, createHmac, createHash } from "node:crypto";
import { sealData } from "iron-session";

// Run against an explicitly started SYNTHETIC production-mode QA portal/mock
// OIDC provider only. Never accept a deployed service or an existing database.
const origin = process.env.FEEDBACK_HTTP_TEST_ORIGIN;
const database = process.env.DATABASE_URL;
if (origin !== "https://localhost:25430" || !database || new URL(database).hostname !== "127.0.0.1" || new URL(database).port !== "25432" || new URL(database).pathname !== "/feedback_release_test") throw Error("HTTP tests require the isolated :25430 portal and :25432/feedback_release_test database.");
type Jar = Map<string,string>;
async function request(path: string, jar: Jar = new Map(), init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (jar.size) headers.set("cookie", [...jar].map(([k,v])=>k+"="+v).join("; "));
  const response = await fetch(new URL(path,origin),{...init,headers,redirect:"manual"});
  for (const cookie of response.headers.getSetCookie()) { const pair=cookie.split(";")[0], i=pair.indexOf("="); if(i>0)jar.set(pair.slice(0,i),pair.slice(i+1)); }
  return response;
}
async function signIn(profile:string) {
  const jar:Jar=new Map();
  const login=await request("/api/auth/oidc/login",jar); assert.equal(login.status,307);
  const url=new URL(login.headers.get("location")!); assert.equal(url.origin,"https://localhost:25431"); url.searchParams.set("profile",profile);
  const authorize=await fetch(url,{redirect:"manual"});
  const callback=new URL(authorize.headers.get("location")!);
  const result=await request(callback.pathname+callback.search,jar);
  return {jar,result};
}
function signedConfig(body:string) {
  const actor=JSON.parse(body).actor, now=Math.floor(Date.now()/1000);
  const header=Buffer.from(JSON.stringify({alg:"HS256",typ:"JWT"})).toString("base64url");
  const payload=Buffer.from(JSON.stringify({iss:"feedback-portal-agent-sidecar",aud:"feedback-portal-product-bridge",sub:actor.email,org:actor.tenantId,action:"resolve-ai-configuration",bodyHash:createHash("sha256").update(body).digest("hex"),nonce:randomBytes(24).toString("base64url"),iat:now,exp:now+30})).toString("base64url");
  return header+"."+payload+"."+createHmac("sha256",process.env.FEEDBACK_AGENT_BRIDGE_SECRET!).update(header+"."+payload).digest("base64url");
}
test("production HTTP authentication, permissions and server-only provider configuration",async t=>{
  const {db}=await import("../src/lib/db");
  const {consumeAgentSessionTicket,createAgentSessionTicket,getAgentAccessGeneration}=await import("../src/modules/agent-native/session-tickets");
  try {
    const owner=await signIn("owner"); assert.equal(owner.result.status,307);
    const cookies=owner.result.headers.getSetCookie().join(";"); assert.match(cookies,/HttpOnly/i);assert.match(cookies,/Secure/i);assert.match(cookies,/SameSite=Lax/i);assert.match(cookies,/Path=\//i);
    const identity=await (await request("/api/auth/user",owner.jar)).json(); assert.equal(identity.role,"superadmin");
    const user=await db.user.findUniqueOrThrow({where:{id:identity.id}});
    await t.test("OIDC rejects expiry/unverified emails; production never enables development login",async()=>{
      for(const profile of ["expired","unverified"]){const login=await signIn(profile);assert.equal(login.result.status,401);assert.equal((await request("/api/auth/user",login.jar)).status,401);}
      assert.equal((await request("/api/auth/dev-login",owner.jar,{method:"POST",headers:{origin:origin!}})).status,403);
    });
    await t.test("IdP/browser role spoofing cannot grant staff permissions and settings are masked",async()=>{
      const member=await signIn("member"); assert.equal(member.result.status,307);
      const memberIdentity=await (await request("/api/auth/user",member.jar)).json();assert.equal(memberIdentity.role,"user");
      assert.equal((await request("/api/admin/ai-settings",member.jar)).status,403);
      assert.equal((await request("/api/agent-native/session-tickets",member.jar,{method:"POST",headers:{origin:origin!,"content-type":"application/json"},body:JSON.stringify({expectedGeneration:0})})).status,403);
      const memberRow=await db.user.findUniqueOrThrow({where:{id:memberIdentity.id}});
      const sealed=await sealData({userId:memberRow.authProviderId,authProvider:"oidc",expiresAt:Math.floor(Date.now()/1000)+60,email:memberIdentity.email,role:"superadmin",tenantId:user.tenantId},{password:process.env.SESSION_SECRET!});
      assert.equal((await request("/api/admin/ai-settings",new Map([["feedback_session",sealed]]))).status,403);
      const expired=await sealData({userId:user.authProviderId,authProvider:"oidc",expiresAt:Math.floor(Date.now()/1000)-1},{password:process.env.SESSION_SECRET!});
      assert.equal((await request("/api/auth/user",new Map([["feedback_session",expired]]))).status,401);
      await db.user.update({where:{id:memberIdentity.id},data:{role:"support"}});
      assert.equal((await request("/api/admin/ai-settings",member.jar)).status,403);
      assert.equal((await request("/api/admin/team-members",member.jar,{method:"POST",headers:{origin:origin!,"content-type":"application/json"},body:JSON.stringify({name:"Forbidden target"})})).status,403);
      await db.user.update({where:{id:memberIdentity.id},data:{role:"user"}});
      const settings=await request("/api/admin/ai-settings",owner.jar);assert.equal(settings.status,200);assert.equal(settings.headers.get("cache-control"),"no-store");assert.ok(!(await settings.text()).includes("synthetic-qa-never-real-provider-key"));
      assert.equal((await request("/api/admin/ai-settings",owner.jar,{method:"PUT",headers:{origin:"https://foreign.example","content-type":"application/json"},body:"{}"})).status,400);
      assert.equal((await request("/api/admin/ai-settings/test",owner.jar,{method:"POST",headers:{origin:origin!,"content-type":"application/json"},body:JSON.stringify({provider:"openrouter",endpoint:"https://foreign.example"})})).status,400);
    });
    await t.test("signed provider resolution validates session/actor/body/nonce and logout revokes it",async()=>{
      const actor={id:user.authProviderId!,dbUserId:user.id,tenantId:user.tenantId,email:user.email,name:user.name||"Owner",role:"superadmin" as const};
      const ticket=await createAgentSessionTicket(actor,await getAgentAccessGeneration(user.id)); const session=await consumeAgentSessionTicket(ticket.ticket);
      const body=JSON.stringify({sessionId:session.sessionId,actor:{email:user.email,tenantId:user.tenantId}}), token=signedConfig(body);
      const call=(raw:string,jwt:string)=>request("/api/internal/agent-native/configuration/resolve",new Map(),{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+jwt},body:raw});
      const response=await call(body,token);assert.equal(response.status,200);assert.equal(response.headers.get("cache-control"),"no-store");
      const result=await response.json();assert.equal(result.data.model,"deepseek/deepseek-v4.1-flash-1214");assert.equal(result.data.apiKey,"synthetic-qa-never-real-provider-key");
      assert.equal((await call(body,token)).status,401);
      assert.equal((await call(body+" ",signedConfig(body))).status,401);
      assert.equal((await call(body,signedConfig(body).slice(0,-2)+"XX")).status,401);
      await request("/api/auth/logout",owner.jar);
      assert.equal((await call(body,signedConfig(body))).status,401);
    });
  } finally {await db.$disconnect();}
});
