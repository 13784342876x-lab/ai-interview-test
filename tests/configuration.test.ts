import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("Prisma 与数据库脚本配置", () => {
  it("使用 prisma.config.ts 且 package.json 不再包含废弃配置", () => {
    const pkg = JSON.parse(readFileSync("package.json", "utf8"));
    const config = readFileSync("prisma.config.ts", "utf8");
    expect(pkg.prisma).toBeUndefined();
    expect(config).toContain('schema: "prisma/schema.prisma"');
    expect(config).toContain('path: "prisma/migrations"');
    expect(config).toContain('url: env("DATABASE_URL")');
  });
  it("通过 Node 执行 Prisma CLI，不使用 shell:true", () => {
    for (const file of ["scripts/init-db.mjs", "scripts/init-test-db.mjs"]) {
      const source = readFileSync(file, "utf8");
      expect(source).toContain("process.execPath");
      expect(source).toContain("createRequire");
      expect(source).not.toMatch(/shell\s*:\s*true/);
    }
    const e2eServer = readFileSync("e2e/global-setup.ts", "utf8");
    expect(e2eServer).toContain("process.execPath");
    expect(e2eServer).not.toMatch(/shell\s*:\s*true/);
  });
});
