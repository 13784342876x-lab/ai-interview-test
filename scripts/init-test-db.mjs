import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { closeSync, existsSync, openSync } from "node:fs";
import path from "node:path";
import { prepareSqliteSchema } from "./prepare-sqlite-schema.mjs";

const require = createRequire(import.meta.url);
const prismaCli = require.resolve("prisma/build/index.js");
const name = process.argv[2] || "test.db";
const testSchema = prepareSqliteSchema("test");

if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*\.db$/.test(name) || name.includes("..")) {
  console.error("[测试数据库] 文件名无效，仅允许安全的 .db 文件名。");
  process.exit(2);
}

// Prisma's Windows schema engine can fail to create a brand-new SQLite file
// when endpoint protection races the child process. Pre-create only the
// validated, isolated test database; db push performs the actual reset.
const testDatabase = path.join(path.dirname(testSchema), name);
if (!existsSync(testDatabase)) closeSync(openSync(testDatabase, "wx"));

const env = {
  ...process.env,
  DATABASE_URL: `file:./${name}`,
  RUST_BACKTRACE: "1",
  RUST_LOG: process.env.RUST_LOG || "info",
};

function runPrisma(args, label, attempts = 1) {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const result = spawnSync(process.execPath, [prismaCli, ...args], { stdio: "inherit", env });
    if (!result.error && result.status === 0) return;
    if (attempt < attempts) {
      console.warn(`[测试数据库] ${label}第 ${attempt} 次执行失败，正在重试。`);
      continue;
    }
    if (result.error) console.error(`[测试数据库] ${label}无法启动：${result.error.message}`);
    else console.error(`[测试数据库] ${label}失败，退出码：${result.status ?? "未知"}`);
    process.exit(result.status || 1);
  }
}

runPrisma(["generate", "--schema", testSchema], "测试客户端生成");
runPrisma(["db", "push", "--schema", testSchema, "--force-reset", "--skip-generate"], "测试数据库重置", 3);
runPrisma(["db", "seed"], "示例题初始化");
