import { describe, expect, it } from "vitest";
import { gradingDashboardSummary, gradingProgress, validateBreakdown } from "@/lib/grading";

const completeOffice = { module: "OFFICE", score: 10, breakdown: { information: 2, distinction: 2, usability: 2, manualChanges: 2, verification: 2 } };
const completeVerification = { module: "VERIFICATION", score: 10, breakdown: { errors: 3, classification: 2, revision: 3, confirmation: 2 } };
const completeCoding = { module: "CODING", score: 30, breakdown: { runnable: 6, core: 10, edgeCases: 4, interaction: 4, documentation: 4, security: 2 } };
const completeSafety = { module: "SAFETY", score: 10, breakdown: { risks: 4, response: 3, prevention: 3 } };

describe("人工评分工作流", () => {
  it("正确区分待评分、评分中和已评分", () => {
    expect(gradingProgress([]).status).toBe("PENDING");
    expect(gradingProgress([{ module: "OFFICE", score: 2, breakdown: { information: 2 } }])).toMatchObject({ completed: 0, status: "GRADING" });
    expect(gradingProgress([completeOffice, completeVerification, completeCoding, completeSafety])).toMatchObject({ completed: 4, total: 4, status: "GRADED" });
  });

  it("限制分项与模块总分并允许部分评分", () => {
    expect(validateBreakdown("OFFICE", { information: 2 })).toMatchObject({ ok: true, score: 2, complete: false });
    expect(validateBreakdown("OFFICE", { information: 3 })).toMatchObject({ ok: false, error: "信息完整性必须在 0—2 分之间" });
    expect(validateBreakdown("OFFICE", { information: 2, distinction: 2, usability: 2, manualChanges: 2, verification: 2 })).toMatchObject({ ok: true, score: 10, complete: true });
    expect(validateBreakdown("CODING", { runnable: 7 })).toMatchObject({ ok: false, error: "作品可以正常打开或运行必须在 0—6 分之间" });
  });

  it("看板只用已评分答卷计算成绩且排除未提交记录", () => {
    const summary = gradingDashboardSummary([
      { submittedAt: new Date(), totalScore: 90, grades: [completeOffice, completeVerification, completeCoding, completeSafety] },
      { submittedAt: new Date(), totalScore: 0, grades: [] },
      { submittedAt: new Date(), totalScore: 0, grades: [{ module: "OFFICE", score: 2, breakdown: { information: 2 } }] },
      { submittedAt: null, totalScore: 100, grades: [completeOffice, completeVerification, completeCoding, completeSafety] },
    ]);
    expect(summary).toMatchObject({ submitted: 3, pending: 1, grading: 1, graded: 1, unsubmitted: 1, average: 90, highest: 90, lowest: 90 });
  });
});
