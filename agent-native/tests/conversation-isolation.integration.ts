import assert from "node:assert/strict";
import { feedbackFrameworkSession } from "../server/lib/framework-identity.js";

const configured = process.env.AGENT_NATIVE_DATABASE_URL;
if (!configured)
  throw new Error("A dedicated Agent Native integration database is required");
const url = new URL(configured);
if (
  !["127.0.0.1", "localhost"].includes(url.hostname) ||
  url.port !== "25432" ||
  url.pathname !== "/feedback_agent_sidecar_test"
)
  throw new Error(
    "Conversation tests accept only the isolated loopback :25432/feedback_agent_sidecar_test database",
  );
const { runWithRequestContext } = await import("@agent-native/core/server");
const { createThread, deleteThread, listThreads, updateThreadData } =
  await import("@agent-native/core/server");
const { resolveAccess, getShareableResource } =
  await import("@agent-native/core/sharing");
// Use the public chat plugin to register Core's actual chat access policy,
// exactly as the Nitro application does. No copied ACL or framework internals.
const { H3 } = await import("h3");
const { createAgentChatPlugin, awaitBootstrap } =
  await import("@agent-native/core/server");
const closeHooks: Array<() => unknown> = [];
const nitro = {
  h3: new H3(),
  hooks: {
    hook(name: string, callback: () => unknown) {
      if (name === "close") closeHooks.push(callback);
    },
  },
};
createAgentChatPlugin({
  actions: {},
  frameworkTools: { preset: "minimal" },
  mcp: { enabled: false },
  a2aAgentDelegation: false,
  codeExecution: { production: "off" },
  durableBackgroundRuns: false,
})(nitro);
await awaitBootstrap(nitro);
const registrationDeadline = Date.now() + 5_000;
while (
  !getShareableResource("chat_thread") &&
  Date.now() < registrationDeadline
)
  await new Promise((resolve) => setTimeout(resolve, 10));
assert.ok(
  getShareableResource("chat_thread"),
  "The public chat plugin must register its access policy",
);
const suffix = crypto.randomUUID();
const session = {
  email: "same-email@example.test",
  userId: `actor-${suffix}`,
  orgId: `tenant-a-${suffix}`,
  name: "QA Staff",
};
const a = feedbackFrameworkSession(session);
const b = feedbackFrameworkSession({ ...session, orgId: `tenant-b-${suffix}` });
const c = feedbackFrameworkSession({
  ...session,
  userId: `other-actor-${suffix}`,
});
assert.notEqual(a.email, b.email);
assert.notEqual(a.email, c.email);
let threadId: string | undefined;
try {
  await runWithRequestContext(
    { userEmail: a.email, orgId: a.orgId },
    async () => {
      const thread = await createThread(a.email, {
        title: "Isolated tenant conversation test",
      });
      threadId = thread.id;
      // Core intentionally omits empty threads from conversation history.
      await updateThreadData(
        thread.id,
        JSON.stringify({
          messages: [
            {
              id: `message-${suffix}`,
              role: "user",
              content: [{ type: "text", text: "Private tenant message" }],
            },
          ],
        }),
        thread.title,
        "Private tenant message",
        1,
      );
      assert.equal(
        (await listThreads(a.email)).some((row) => row.id === thread.id),
        true,
      );
      assert.equal(
        (
          await resolveAccess("chat_thread", thread.id, {
            userEmail: a.email,
            orgId: a.orgId,
          })
        )?.role,
        "owner",
      );
    },
  );
  for (const other of [b, c])
    await runWithRequestContext(
      { userEmail: other.email, orgId: other.orgId },
      async () => {
        assert.equal(
          (await listThreads(other.email)).some((row) => row.id === threadId),
          false,
        );
        assert.equal(
          await resolveAccess("chat_thread", threadId!, {
            userEmail: other.email,
            orgId: other.orgId,
          }),
          null,
        );
      },
    );
  console.log(
    "PASS: same email across tenants and a different actor cannot list/read another staff conversation.",
  );
} finally {
  if (threadId)
    await runWithRequestContext({ userEmail: a.email, orgId: a.orgId }, () =>
      deleteThread(threadId!),
    );
  const { closeDbExec } = await import("@agent-native/core/db");
  for (const close of closeHooks) await close();
  await closeDbExec();
}
// Core's Nitro plugins also install framework background timers. The isolated
// test has awaited fixture cleanup and closed SQL; no app process should remain.
process.exit(0);
