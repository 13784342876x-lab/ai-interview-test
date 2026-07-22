import { beforeEach, describe, expect, it, vi } from "vitest";

const queryRaw = vi.fn();

vi.mock("@/lib/prisma", () => ({ prisma: { $queryRaw: queryRaw } }));

describe("健康检查错误处理", () => {
  beforeEach(() => {
    queryRaw.mockReset();
    process.env.STORAGE_DRIVER = "local";
  });

  it("数据库不可用时返回 503 且不泄露底层错误", async () => {
    queryRaw.mockRejectedValueOnce(new Error("postgresql://user:secret@private-host/database"));
    const { GET } = await import("@/app/api/health/route");
    const response = await GET();
    const body = await response.text();
    expect(response.status).toBe(503);
    expect(body).toContain('"database":"unavailable"');
    expect(body).not.toContain("secret");
    expect(body).not.toContain("private-host");
  });
});
