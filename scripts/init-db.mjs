import { spawnSync } from "node:child_process";

const prisma = process.platform === "win32" ? "node_modules\\.bin\\prisma.cmd" : "node_modules/.bin/prisma";
const env = { ...process.env, RUST_BACKTRACE: "1", RUST_LOG: process.env.RUST_LOG || "info" };
for (const args of [["migrate", "deploy"], ["db", "seed"]]) {
  let result = spawnSync(prisma, args, { stdio: "inherit", env, shell: process.platform === "win32" });
  if (result.status !== 0) result = spawnSync(prisma, args, { stdio: "inherit", env, shell: process.platform === "win32" });
  if (result.status !== 0) process.exit(result.status || 1);
}
