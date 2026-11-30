// Build-time setup for the Tikal demo: apply migrations and seed the demo
// schema (tikal_demo) using the same DATABASE_URL, with the schema pinned.
import { spawnSync } from "node:child_process";
import { withSchema, TIKAL_SCHEMA } from "./tikal-db.mjs";

const env = { ...process.env, DATABASE_URL: withSchema(process.env.DATABASE_URL) };
console.log(`[tikal] using schema ${TIKAL_SCHEMA}`);

function run(cmd, args) {
  const r = spawnSync(cmd, args, { stdio: "inherit", env, shell: false });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")} failed with ${r.status}`);
}

run("npx", ["prisma", "migrate", "deploy"]);
run("npx", ["tsx", "prisma/seed-prod.ts"]);
run("npx", ["tsx", "prisma/seed-tikal.ts"]);
