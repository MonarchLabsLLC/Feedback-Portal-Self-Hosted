import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
async function main() {
 if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
 const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: true } : false, max: 1 });
 const db = new PrismaClient({ adapter: new PrismaPg(pool), log: [] });
 try {
  await db.tenant.upsert({ where: { slug: process.env.INSTALLATION_SLUG || "feedback-portal" }, update: {}, create: { slug: process.env.INSTALLATION_SLUG || "feedback-portal", name: process.env.INSTALLATION_NAME || "Feedback Portal" } });
  console.info("Empty installation namespace ready. No users, apps, tickets or credentials were seeded.");
 } finally { await db.$disconnect(); await pool.end(); }
}
main().catch(() => { console.error("Bootstrap failed. Check DATABASE_URL and apply migrations first."); process.exitCode = 1; });
