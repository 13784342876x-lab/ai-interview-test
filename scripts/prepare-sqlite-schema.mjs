import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function prepareSqliteSchema(mode = "test") {
  if (!new Set(["test", "source"]).has(mode)) throw new Error("SQLite schema 模式无效");
  const source = readFileSync(path.join(root, "prisma", "schema.prisma"), "utf8");
  const outputDir = path.join(root, ".generated", `sqlite-${mode}`);
  mkdirSync(outputDir, { recursive: true });
  const clientOutput = mode === "source" ? '\n  output   = "../sqlite-source-client"' : "";
  const schema = source
    .replace('provider = "prisma-client-js"', `provider = "prisma-client-js"${clientOutput}`)
    .replace('provider = "postgresql"', 'provider = "sqlite"')
    .replace('url      = env("DATABASE_URL")', `url      = env("${mode === "source" ? "SQLITE_SOURCE_URL" : "DATABASE_URL"}")`);
  const output = path.join(outputDir, "schema.prisma");
  writeFileSync(output, schema, "utf8");
  return output;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const mode = process.argv[2] || "test";
  const schema = prepareSqliteSchema(mode);
  const require = createRequire(import.meta.url);
  const prismaCli = require.resolve("prisma/build/index.js");
  const result = spawnSync(process.execPath, [prismaCli, "generate", "--schema", schema], { stdio: "inherit", env: process.env });
  if (result.error || result.status !== 0) process.exit(result.status || 1);
}
