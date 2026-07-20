import { spawnSync } from "node:child_process";

const name = process.argv[2] || "test.db";
const prisma = process.platform === "win32" ? "node_modules\\.bin\\prisma.cmd" : "node_modules/.bin/prisma";
const env = { ...process.env, DATABASE_URL: `file:./${name}`, RUST_BACKTRACE: "1", RUST_LOG: process.env.RUST_LOG || "info" };
for (const args of [["db", "push", "--force-reset", "--skip-generate"], ["db", "seed"]]) {
  let result = spawnSync(prisma, args, { stdio: "inherit", env, shell: process.platform === "win32" });
  if (result.status !== 0) result = spawnSync(prisma, args, { stdio: "inherit", env, shell: process.platform === "win32" });
  if (result.status !== 0) process.exit(result.status || 1);
}
