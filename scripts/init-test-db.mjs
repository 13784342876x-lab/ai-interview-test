import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const prismaCli = require.resolve("prisma/build/index.js");
const name = process.argv[2] || "test.db";

if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*\.db$/.test(name) || name.includes("..")) {
  console.error("[测试数据库] 文件名无效，仅允许安全的 .db 文件名。");
  process.exit(2);
}

const env = {
  ...process.env,
  DATABASE_URL: `file:./${name}`,
  RUST_BACKTRACE: "1",
  RUST_LOG: process.env.RUST_LOG || "info",
};

function runPrisma(args, label) {
  const result = spawnSync(process.execPath, [prismaCli, ...args], { stdio: "inherit", env });
  if (result.error) {
    console.error(`[测试数据库] ${label}无法启动：${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(`[测试数据库] ${label}失败，退出码：${result.status ?? "未知"}`);
    process.exit(result.status || 1);
  }
}

runPrisma(["db", "push", "--force-reset", "--skip-generate"], "数据库重置");
runPrisma(["db", "seed"], "示例题初始化");
