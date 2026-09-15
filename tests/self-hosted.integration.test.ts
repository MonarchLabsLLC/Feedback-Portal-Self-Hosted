import assert from "node:assert/strict";
import test from "node:test";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
const configured = process.env.FEEDBACK_AGENT_TEST_DATABASE_URL;
if (!configured || new URL(configured).hostname !== "127.0.0.1" || new URL(configured).port !== "25432" || new URL(configured).pathname !== "/feedback_agent_test") throw new Error("Use only the dedicated loopback :25432/feedback_agent_test database.");
process.env.DATABASE_URL = configured;
process.env.DATABASE_SSL = "false";
process.env.INSTALLATION_SLUG = "self-hosted-test-" + randomBytes(6).toString("hex");
process.env.OWNER_BOOTSTRAP_EMAIL = "owner@example.test";
process.env.AI_SETTINGS_ENCRYPTION_KEY = randomBytes(32).toString("hex");
process.env.PORTAL_ORIGIN = "https://feedback.example";
test("self-hosted installation identity, encrypted settings and mocked providers", async t => {
 const { db } = await import("../src/lib/db");
 const { provisionOidcUser } = await import("../src/lib/oidc-provisioning");
 const { maskedAiSettings, updateAiSettings, resolveAiConfiguration, clearAiSettings } = await import("../src/lib/ai/settings");
 const { generatePortalText, testAiConfiguration } = await import("../src/lib/ai/openrouter");
 const { accessibleAttachment } = await import("../src/lib/attachment-access");
 const tenant = await db.tenant.create({ data: { slug: process.env.INSTALLATION_SLUG!, name: "Synthetic installation" } });
 const other = await db.tenant.create({ data: { slug: process.env.INSTALLATION_SLUG!+"-other", name: "Synthetic other namespace" } });
 let owner: Awaited<ReturnType<typeof provisionOidcUser>>;
 const originalFetch = globalThis.fetch;
 try {
  await t.test("explicit owner bootstrap happens once and subjects cannot claim another account", async () => {
   const member = await provisionOidcUser({ userId: "member-subject-"+tenant.id, email: "member@example.test", name: "Synthetic member" });
   assert.equal(member.role,"user");
   assert.equal((await db.tenant.findUniqueOrThrow({where:{id:tenant.id}})).ownerBootstrappedAt,null);
   owner = await provisionOidcUser({ userId: "owner-subject-"+tenant.id, email: "owner@example.test", name: "Synthetic owner" });
   assert.equal(owner.role,"superadmin");
   await db.user.update({where:{id:owner.id},data:{role:"user"}});
   assert.equal((await provisionOidcUser({userId:owner.authProviderId!,email:owner.email,name:"Synthetic owner"})).role,"user");
   await assert.rejects(provisionOidcUser({userId:"impostor-subject",email:owner.email,name:"Impostor"}));
   const foreign = await db.user.create({data:{tenantId:other.id,email:"foreign@example.test",authProviderId:"foreign-subject-"+tenant.id}});
   await assert.rejects(provisionOidcUser({userId:foreign.authProviderId!,email:foreign.email,name:"Foreign"}));
  });
  await t.test("saved overrides are encrypted and masked; clear restores environment; missing encryption fails closed", async () => {
   process.env.OPENROUTER_API_KEY = "synthetic-env-openrouter";
   const empty = await maskedAiSettings(tenant.id); assert.equal(empty.openrouter.source,"environment");
   await updateAiSettings(tenant.id,{openrouterKey:"synthetic-saved-openrouter",openaiKey:"synthetic-saved-openai",textModel:"deepseek/deepseek-v4.1-flash",agentModel:"deepseek/deepseek-v4.1-flash"});
   const row = await db.aiSetting.findUniqueOrThrow({where:{tenantId:tenant.id}});
   assert.ok(!row.openrouterKey!.includes("synthetic-saved"));
   const masked = JSON.stringify(await maskedAiSettings(tenant.id)); assert.ok(!masked.includes("synthetic-saved")); assert.ok(!masked.includes(row.openrouterKey!));
   assert.equal((await resolveAiConfiguration(tenant.id)).openrouterKey,"synthetic-saved-openrouter");
   assert.equal((await maskedAiSettings(other.id)).openrouter.source,"environment");
   const encryption = process.env.AI_SETTINGS_ENCRYPTION_KEY;
   delete process.env.AI_SETTINGS_ENCRYPTION_KEY;
   await assert.rejects(updateAiSettings(tenant.id,{openrouterKey:"synthetic-blocked-key"}));
   await assert.rejects(resolveAiConfiguration(tenant.id));
   assert.equal((await maskedAiSettings(tenant.id)).persistenceEnabled,false);
   process.env.AI_SETTINGS_ENCRYPTION_KEY = encryption;
   await clearAiSettings(tenant.id,["openrouterKey"]);
   assert.equal((await resolveAiConfiguration(tenant.id)).openrouterKey,"synthetic-env-openrouter");
   await assert.rejects(updateAiSettings(tenant.id,{role:"superadmin",endpoint:"http://foreign.example"}));
  });
  await t.test("text and provider tests call only fixed official endpoints and sanitize failures", async () => {
   const requests: string[] = [];
   globalThis.fetch = async (input, init) => {
    const url = String(input instanceof Request ? input.url : input); requests.push(url);
    assert.ok(["https://openrouter.ai/api/v1/chat/completions","https://api.openai.com/v1/models"].includes(url));
    assert.ok(String(new Headers(init?.headers).get("authorization")).startsWith("Bearer synthetic-"));
    if (url.includes("openrouter")) { const body = JSON.parse(String(init?.body)); assert.equal(body.model,"deepseek/deepseek-v4.1-flash"); }
    return Response.json({choices:[{message:{content:"Synthetic draft"}}]});
   };
   assert.equal((await generatePortalText(tenant.id,"system","prompt")).text,"Synthetic draft");
   assert.equal((await testAiConfiguration(tenant.id,"openrouter","agent")).ok,true);
   assert.equal((await testAiConfiguration(tenant.id,"openai")).ok,true);
   assert.equal(requests.length,3);
   globalThis.fetch = async () => Response.json({error:"synthetic-env-openrouter"},{status:401});
   await assert.rejects(generatePortalText(tenant.id,"system","prompt"),e => !String(e).includes("synthetic-env-openrouter"));
   assert.ok(!JSON.stringify(await testAiConfiguration(tenant.id,"openrouter")).includes("synthetic-env-openrouter"));
  });
  await t.test("mocked Resend delivery uses generic sender and private GCS links enforce ticket ownership", async () => {
   process.env.RESEND_API_KEY = "synthetic-resend-key"; process.env.EMAIL_FROM = "Portal <notifications@example.test>";
   globalThis.fetch = async (input,init) => { assert.equal(String(input),"https://api.resend.com/emails"); const body = JSON.parse(String(init?.body)); assert.equal(body.from,process.env.EMAIL_FROM); return Response.json({id:"synthetic-mail"}); };
   const { sendEmail } = await import("../src/lib/email");
   assert.equal(await sendEmail({to:"member@example.test",subject:"Synthetic",html:"<p>Hello</p>"}),true);
   const app = await db.app.create({data:{slug:tenant.id,displayName:"Synthetic product"}});
   const issue = await db.issue.create({data:{tenantId:tenant.id,appId:app.id,createdByUserId:owner.id,type:"bug",title:"Private synthetic support",body:"A synthetic private support description.",classification:"helpdesk_ticket"}});
   const attachment = await db.attachment.create({data:{tenantId:tenant.id,issueId:issue.id,uploadedByUserId:owner.id,fileName:"synthetic.png",mimeType:"image/png",sizeBytes:100,storageKey:"synthetic/private.png"}});
   const actor = {id:owner.authProviderId!,dbUserId:owner.id,tenantId:tenant.id,email:owner.email,name:"Owner",role:"user" as const};
   assert.ok(await accessibleAttachment(attachment.id,actor));
   const member = await db.user.findFirstOrThrow({where:{tenantId:tenant.id,email:"member@example.test"}});
   assert.equal(await accessibleAttachment(attachment.id,{...actor,id:member.authProviderId!,dbUserId:member.id,email:member.email}),null);
   assert.equal(await accessibleAttachment(attachment.id,{...actor,tenantId:other.id}),null);
   assert.ok(await accessibleAttachment(attachment.id,{...actor,dbUserId:member.id,role:"support"}));
   const { Storage } = createRequire(import.meta.url)("@google-cloud/storage") as typeof import("@google-cloud/storage");
   const originalBucket = Storage.prototype.bucket;
   try {
    process.env.GCS_PROJECT_ID = "synthetic-project"; process.env.GCS_BUCKET_NAME = "synthetic-private"; process.env.GCS_USE_APPLICATION_DEFAULT_CREDENTIALS = "true";
    // Test-only SDK seam; no provider credentials or real storage requests.
    Storage.prototype.bucket = (() => ({file:()=>({getSignedUrl:async (options:{action:string})=>["https://storage.example.test/"+options.action]})})) as unknown as typeof Storage.prototype.bucket;
    const { getPresignedUploadUrl, getPresignedDownloadUrl } = await import("../src/lib/storage");
    const upload = await getPresignedUploadUrl(tenant.id,issue.id,"sample.png","image/png",100); assert.match(upload.uploadUrl,/write/);
    const download = await getPresignedDownloadUrl(attachment.storageKey,3600); assert.ok(download.expiresAt.getTime()-Date.now() <= 600_000);
    await assert.rejects(getPresignedUploadUrl(tenant.id,issue.id,"bad.exe","application/x-msdownload",100));
   } finally { Storage.prototype.bucket = originalBucket; }
  });
 } finally {
  globalThis.fetch = originalFetch;
  await db.issue.deleteMany({where:{tenantId:{in:[tenant.id,other.id]}}});
  await db.app.deleteMany({where:{slug:tenant.id}});
  await db.tenant.deleteMany({where:{id:{in:[tenant.id,other.id]}}});
  await db.$disconnect();
 }
});
