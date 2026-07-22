import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocalStorageAdapter, NetlifyBlobsStorageAdapter, uploadStorageKey } from "@/lib/storage";
import { sessionCookieOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { seedQuestions } from "../prisma/seed";
import { readFileSync } from "node:fs";

afterEach(() => vi.unstubAllEnvs());

describe("PostgreSQL 与 Netlify 部署配置", () => {
  it("生产 schema 和初始 migration 使用 PostgreSQL", () => {
    const schema = readFileSync("prisma/schema.prisma", "utf8");
    const migration = readFileSync("prisma/migrations/202607220001_postgresql_initial/migration.sql", "utf8");
    const lock = readFileSync("prisma/migrations/migration_lock.toml", "utf8");
    expect(schema).toContain('provider = "postgresql"');
    expect(migration).toContain('CREATE TYPE "AttemptStatus" AS ENUM');
    expect(migration).toContain('CREATE UNIQUE INDEX "Candidate_examCode_identifier_key"');
    expect(lock).toContain('provider = "postgresql"');
  });

  it("一次性迁移脚本只读源 SQLite 并核验五类业务数据", () => {
    const script = readFileSync("scripts/migrate-sqlite-to-postgres.ts", "utf8");
    expect(script).toContain("const beforeHash = await fileHash(sourcePath)");
    expect(script).toContain("if (beforeHash !== afterHash)");
    for (const model of ["question", "candidate", "answer", "grade", "upload"]) {
      expect(script).toContain(`source.${model}.findMany()`);
      expect(script).not.toMatch(new RegExp(`source\\.${model}\\.(create|update|delete)`));
    }
    for (const model of ["Question", "Candidate", "Answer", "Grade", "Upload"]) {
      expect(script).toContain(`verifyRows("${model}"`);
    }
  });

  it("Netlify 使用 migrate deploy 和官方自动 OpenNext 配置，不设置静态发布目录", () => {
    const config = readFileSync("netlify.toml", "utf8");
    const pkg = JSON.parse(readFileSync("package.json", "utf8"));
    expect(config).toContain('command = "npm run build:netlify"');
    expect(config).toContain('NODE_VERSION = "22"');
    expect(config).not.toMatch(/publish\s*=/);
    expect(pkg.scripts["build:netlify"]).toBe("prisma generate && prisma migrate deploy && next build");
  });

  it("生产 Cookie 强制 secure、httpOnly 和 SameSite=Lax", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(sessionCookieOptions(60)).toMatchObject({ secure: true, httpOnly: true, sameSite: "lax", path: "/" });
  });

  it("健康检查在数据库异常时返回 503 且不泄露连接信息", () => {
    const route = readFileSync("src/app/api/health/route.ts", "utf8");
    expect(route).toContain("status: 503");
    expect(route).toContain('database: "unavailable"');
    expect(route).not.toContain("DATABASE_URL");
  });
});

describe("存储适配器", () => {
  it("本地适配器按安全键写入、读取和删除附件", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "ai-exam-storage-"));
    try {
      const adapter = new LocalStorageAdapter(root);
      const key = uploadStorageKey("candidate-1", "work.zip");
      await adapter.put(key, new Uint8Array([1, 2, 3]));
      expect(Array.from((await adapter.get(key)) || [])).toEqual([1, 2, 3]);
      await adapter.delete(key);
      expect(await adapter.get(key)).toBeNull();
      expect(() => uploadStorageKey("../escape", "work.zip")).toThrow("存储键无效");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("Netlify Blobs 适配器通过二进制 put/get/delete 工作", async () => {
    const values = new Map<string, ArrayBuffer>();
    const fakeStore = {
      async set(key: string, value: ArrayBuffer) { values.set(key, value); return { modified: true }; },
      async get(key: string) { return values.get(key) ?? null; },
      async delete(key: string) { values.delete(key); },
    };
    const adapter = new NetlifyBlobsStorageAdapter(fakeStore as never);
    await adapter.put("candidate/work.zip", new Uint8Array([4, 5, 6]));
    expect(Array.from((await adapter.get("candidate/work.zip")) || [])).toEqual([4, 5, 6]);
    await adapter.delete("candidate/work.zip");
    expect(await adapter.get("candidate/work.zip")).toBeNull();
  });

  it("管理员附件路由先鉴权且始终强制下载", () => {
    const route = readFileSync("src/app/api/admin/files/[id]/route.ts", "utf8");
    expect(route.indexOf("await isAdmin()")).toBeLessThan(route.indexOf("getStorageAdapter().get"));
    expect(route).toContain("Content-Disposition");
    expect(route).toContain("attachment;");
    expect(route).toContain('"Content-Type": "application/octet-stream"');
    expect(route).toContain('"X-Content-Type-Options": "nosniff"');
  });
});

describe("题库初始化", () => {
  it("重复初始化保持 24 道题且不产生重复 ID", async () => {
    await seedQuestions(prisma);
    await seedQuestions(prisma);
    expect(await prisma.question.count()).toBe(24);
    expect(await prisma.question.count({ where: { id: "coding-01" } })).toBe(1);
  });
});
