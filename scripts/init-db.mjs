import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const prismaCli = require.resolve("prisma/build/index.js");
const env = { ...process.env, RUST_BACKTRACE: "1", RUST_LOG: process.env.RUST_LOG || "info" };

function runPrisma(args, label) {
  const result = spawnSync(process.execPath, [prismaCli, ...args], { stdio: "inherit", env });
  if (result.error) {
    console.error(`[数据库初始化] ${label}无法启动：${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(`[数据库初始化] ${label}失败，退出码：${result.status ?? "未知"}`);
    process.exit(result.status || 1);
  }
}

runPrisma(["migrate", "deploy"], "数据库迁移");
runPrisma(["db", "seed"], "示例题初始化");
