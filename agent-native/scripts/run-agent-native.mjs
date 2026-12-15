import "dotenv/config"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const args = process.argv.slice(2)
const command = args[0]
const configuredDatabase = process.env.AGENT_NATIVE_DATABASE_URL?.trim()
const productionCommand = command === "build" || command === "start" || command === "--tsx"

if (!configuredDatabase && productionCommand) {
  console.error(
    "AGENT_NATIVE_DATABASE_URL is required for Agent Native build, start, and migration commands.",
  )
  process.exit(1)
}

const databaseUrl = configuredDatabase || "file:./data/feedback-portal-agent.db"
const basePath = "/agent-native"
const environment = {
  ...process.env,
  NODE_ENV: "production",
  AGENT_MODE: "production",
  AGENT_ENGINE: "feedback-portal-openrouter",
  AUTH_DISABLED: "false",
  AGENT_PROD_CODE_EXECUTION: "off",
  AGENT_TERMINAL_ENABLED: "false",
  DATABASE_URL: databaseUrl,
  APP_BASE_PATH: basePath,
  VITE_APP_BASE_PATH: basePath,
  // guard:allow-env-credential — deployment-owned public model label, not a key
  VITE_FEEDBACK_AGENT_MODEL: process.env.FEEDBACK_AGENT_MODEL || "deepseek/deepseek-v4.1-flash-1214",
  // guard:allow-env-credential — default deployment model identifier, not a key
  FEEDBACK_AGENT_MODEL: process.env.FEEDBACK_AGENT_MODEL || "deepseek/deepseek-v4.1-flash-1214",
}

const executable =
  command === "--tsx"
    ? fileURLToPath(new URL("../node_modules/tsx/dist/cli.mjs", import.meta.url))
    : fileURLToPath(
        new URL(
          "../node_modules/@agent-native/core/bin/agent-native.js",
          import.meta.url,
        ),
      )
const childArgs = command === "--tsx" ? args.slice(1) : args
const result = spawnSync(process.execPath, [executable, ...childArgs], {
  cwd: process.cwd(),
  env: environment,
  stdio: "inherit",
})

if (result.error) throw result.error
process.exit(result.status ?? 1)
