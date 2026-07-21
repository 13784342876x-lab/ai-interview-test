import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("管理员看板与候选人列表", () => {
  it("看板不再包含旧模块均分、分数段或未提交入口", () => {
    const component = readFileSync("src/components/admin-dashboard.tsx", "utf8");
    const route = readFileSync("src/app/api/admin/dashboard/route.ts", "utf8");
    expect(component).not.toContain("已评分答卷模块均分");
    expect(component).not.toContain("moduleAverages");
    expect(component).not.toContain("distribution");
    expect(component).not.toContain("未提交");
    expect(route).not.toContain("moduleAverages");
    expect(route).not.toContain("distribution");
    expect(route).not.toContain("answers: true");
  });

  it("候选人接口和页面始终只查询已提交答卷", () => {
    const component = readFileSync("src/components/admin-candidates.tsx", "utf8");
    const route = readFileSync("src/app/api/admin/candidates/route.ts", "utf8");
    expect(component).not.toContain("recordView");
    expect(component).not.toContain("未提交记录");
    expect(route).toContain("submittedAt: { not: null }");
    expect(route).not.toContain("recordView");
    expect(route).toContain("超时自动提交");
  });
});
