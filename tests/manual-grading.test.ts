import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { manualGradingModules } from "@/lib/grading";

describe("简化的逐题人工评分", () => {
  it("页面移除评语、风险标签、复盘记录和独立评分任务区", () => {
    const source = readFileSync("src/components/admin-candidates.tsx", "utf8");
    for (const removed of ["<span>评语</span>", "风险标签（逗号分隔）", "面试复盘记录", "人工评分任务", "人工评分表单"]) {
      expect(source).not.toContain(removed);
    }
    expect(source).toContain("人工题评分导航");
    expect(source).toContain("grading={definition ? <ManualGradeForm");
    expect(source).toContain("保存本题评分");
  });

  it("评分请求只发送 questionId 和服务端校验的 breakdown", () => {
    const component = readFileSync("src/components/admin-candidates.tsx", "utf8");
    const route = readFileSync("src/app/api/admin/candidates/[id]/grade/route.ts", "utf8");
    expect(component).toContain("JSON.stringify({ questionId, breakdown: scores })");
    expect(component).not.toContain("form.get(\"comment\")");
    expect(component).not.toContain("riskTags:");
    expect(component).not.toContain("reviewNotes:");
    expect(route).toContain("validateBreakdown");
    expect(route).toContain("update: { score, breakdown: JSON.stringify(breakdown) }");
    expect(route).not.toContain("body.comment");
    expect(route).not.toContain("body.riskTags");
    expect(route).not.toContain("body.reviewNotes");
  });

  it("v2 三道主观题上限为 10，AI 应用上限为 30；v1 规则仍保留", () => {
    expect(Object.fromEntries(manualGradingModules("v2").map((item) => [item.id, item.maxScore]))).toEqual({
      OFFICE: 10, VERIFICATION: 10, CODING: 30, SAFETY: 10,
    });
    expect(Object.fromEntries(manualGradingModules("v1").map((item) => [item.id, item.maxScore]))).toEqual({
      OFFICE: 25, VERIFICATION: 20, CODING: 25, SAFETY: 5,
    });
  });

  it("详情接口按版本加载完整题目并严格使用 Question.order", () => {
    const route = readFileSync("src/app/api/admin/candidates/[id]/route.ts", "utf8");
    expect(route).toContain("questionIdsForVersion(candidate.examVersion)");
    expect(route).toContain(".sort((a, b) => a.order - b.order");
    expect(route).toContain("answer: answersByQuestion.get(question.id)");
    expect(route).not.toContain("riskTags: JSON.parse");
  });

  it("CSV 只包含成绩字段，不包含历史备注字段", () => {
    const route = readFileSync("src/app/api/admin/candidates/route.ts", "utf8");
    expect(route).toContain("第21题得分（AI协助办公）");
    expect(route).toContain("第24题得分（AI应用）");
    expect(route).toContain("人工评分合计");
    expect(route).not.toContain("评语");
    expect(route).not.toContain("风险标签");
    expect(route).not.toContain("面试复盘");
  });
});
