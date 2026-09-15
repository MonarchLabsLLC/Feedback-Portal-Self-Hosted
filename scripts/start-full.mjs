import { spawn } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { parseEnv } from "node:util";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const load = path => existsSync(path) ? parseEnv(readFileSync(path, "utf8")) : {};
const portalEnv = { ...load(root + ".env"), ...process.env };
const enabled = ["true", "1", "yes", "on"].includes((portalEnv.FEEDBACK_AGENT_ENABLED || "").toLowerCase());
const children = [];
const detached = process.platform !== "win32";
const safeBase = Object.fromEntries(Object.entries(process.env).filter(([key]) => /^(PATH|LANG|LC_.*|TZ|HOME|TMPDIR|TEMP|TMP|SYSTEMROOT|WINDIR|NODE_EXTRA_CA_CERTS)$/.test(key)));
if (enabled) {
 const sidecarEnv = { ...safeBase, ...load(root + "agent-native/.env") };
 // Docker/operators may pass a separately scoped sidecar env file.
 if (process.env.FEEDBACK_SIDECAR_ENV_FILE) Object.assign(sidecarEnv, load(process.env.FEEDBACK_SIDECAR_ENV_FILE));
 for (const name of ["AGENT_NATIVE_DATABASE_URL", "BETTER_AUTH_SECRET", "FEEDBACK_AGENT_BRIDGE_SECRET", "FEEDBACK_AGENT_SESSION_SECRET", "FEEDBACK_PORTAL_INTERNAL_URL", "FEEDBACK_AGENT_HOST_ORIGIN", "VITE_FEEDBACK_AGENT_HOST_ORIGIN"]) if (!sidecarEnv[name]) throw new Error("Complete the private sidecar environment before enabling Agent Native.");
 if (sidecarEnv.AGENT_NATIVE_DATABASE_URL === portalEnv.DATABASE_URL) throw new Error("Portal and sidecar databases must differ.");
 if (sidecarEnv.FEEDBACK_AGENT_BRIDGE_SECRET !== portalEnv.FEEDBACK_AGENT_BRIDGE_SECRET || sidecarEnv.FEEDBACK_AGENT_SESSION_SECRET !== portalEnv.FEEDBACK_AGENT_SESSION_SECRET) throw new Error("Portal and sidecar bridge/session secrets must match their corresponding boundary.");
 const secrets = [portalEnv.SESSION_SECRET, portalEnv.AI_SETTINGS_ENCRYPTION_KEY, sidecarEnv.BETTER_AUTH_SECRET, sidecarEnv.FEEDBACK_AGENT_BRIDGE_SECRET, sidecarEnv.FEEDBACK_AGENT_SESSION_SECRET].filter(Boolean);
 if (secrets.some(value => value.length < 32) || new Set(secrets).size !== secrets.length) throw new Error("Use independent random secrets for every boundary.");
 if (sidecarEnv.FEEDBACK_AGENT_HOST_ORIGIN !== portalEnv.PORTAL_ORIGIN || sidecarEnv.VITE_FEEDBACK_AGENT_HOST_ORIGIN !== portalEnv.PORTAL_ORIGIN) throw new Error("Host origins must match the exact portal origin.");
 children.push(spawn(process.execPath, ["scripts/run-agent-native.mjs", "start"], { cwd: root + "agent-native", env: sidecarEnv, detached, stdio: "inherit" }));
}
children.push(spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", portalEnv.PORTAL_BIND_HOST || "127.0.0.1", "-p", portalEnv.PORT || "3000"], { cwd: root, env: { ...portalEnv, NODE_ENV: "production" }, detached, stdio: "inherit" }));
let closing = false;
function stop(code = 0) {
 if (closing) return; closing = true;
 // Terminate each owned process group, including framework grandchildren.
 // Never leave a listening sidecar behind when the portal exits.
 for (const child of children) { try { if (detached && child.pid) process.kill(-child.pid, "SIGTERM"); else child.kill("SIGTERM"); } catch { /* Already exited. */ } }
 process.exitCode = code;
}
for (const child of children) {
 child.on("error", () => { console.error("Portal or sidecar startup failed."); stop(1); });
 child.on("exit", code => { if (!closing) stop(code || 1); });
}
process.on("SIGINT", () => stop()); process.on("SIGTERM", () => stop());
