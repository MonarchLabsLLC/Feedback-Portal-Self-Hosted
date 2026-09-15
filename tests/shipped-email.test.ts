import assert from "node:assert/strict";
import test from "node:test";
import { generateShippedStatusEmail, shouldSendShippedStatusEmail } from "../src/lib/email";
test("shipped notifications and generic installer-owned links", () => {
 process.env.PORTAL_ORIGIN = "https://feedback.example";
 for (const status of ["open","planned","investigating","in_progress","wont_fix"]) assert.equal(shouldSendShippedStatusEmail(status),false);
 assert.equal(shouldSendShippedStatusEmail("shipped"),true);
 const email = generateShippedStatusEmail({ recipientName: "Taylor", issueTitle: "Export reports as CSV", issueId: "issue-123" });
 assert.match(email.subject,/Export reports as CSV/);
 assert.match(email.html,/https:\/\/feedback\.example\/issues\/issue-123/);
 assert.match(email.html,/https:\/\/feedback\.example\/settings/);
 assert.doesNotMatch(email.html,/groove|scaleplus|mikefilsaime/i);
});
test("email escapes user-controlled HTML and header line breaks", () => {
 const email = generateShippedStatusEmail({ recipientName: '<img src=x onerror="alert(1)">', issueTitle: "Fix <script>alert(1)</script>\r\nInjected", issueId: "safe-id" });
 assert.doesNotMatch(email.html,/<script>|<img src=x/);
 assert.match(email.html,/&lt;script&gt;/);
 assert.doesNotMatch(email.subject,/[\r\n]/);
});
