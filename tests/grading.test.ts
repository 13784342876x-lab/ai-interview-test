import { describe, expect, it } from "vitest";
import { gradingDashboardSummary, gradingProgress, validateBreakdown } from "@/lib/grading";

const completeOffice = { module: "OFFICE", score: 25, breakdown: { information: 6, distinction: 6, usability: 5, manualChanges: 4, verification: 4 } };
const completeVerification = { module: "VERIFICATION", score: 20, breakdown: { errors: 6, classification: 4, revision: 5, confirmation: 5 } };
const completeCoding = { module: "CODING", score: 25, breakdown: { runnable: 5, core: 8, edgeCases: 3, interaction: 3, debugging: 4, security: 2 } };
const completeSafety = { module: "SAFETY", score: 5, breakdown: { risks: 2, response: 2, prevention: 1 } };

describe("人工评分工作流", () => {
  it("正确区分待评分、评分中和已评分", () => {
    expect(gradingProgress([]).status).toBe("PENDING");
    expect(gradingProgress([{ module: "OFFICE", score: 6, breakdown: { information: 6 } }])).toMatchObject({ completed: 0, status: "GRADING" });
    expect(gradingProgress([completeOffice, completeVerification, completeCoding, completeSafety])).toMatchObject({ completed: 4, total: 4, status: "GRADED" });
  });

  it("限制分项与模块总分并允许部分评分", () => {
    expect(validateBreakdown("OFFICE", { information: 6 })).toMatchObject({ ok: true, score: 6, complete: false });
    expect(validateBreakdown("OFFICE", { information: 7 })).toMatchObject({ ok: false, error: "信息完整性必须在 0—6 分之间" });
    expect(validateBreakdown("OFFICE", { information: 6, distinction: 6, usability: 5, manualChanges: 4, verification: 4 })).toMatchObject({ ok: true, score: 25, complete: true });
  });

  it("看板只用已评分答卷计算成绩且排除未提交记录", () => {
    const summary = gradingDashboardSummary([
      { submittedAt: new Date(), totalScore: 90, grades: [completeOffice, completeVerification, completeCoding, completeSafety] },
      { submittedAt: new Date(), totalScore: 0, grades: [] },
      { submittedAt: new Date(), totalScore: 0, grades: [{ module: "OFFICE", score: 6, breakdown: { information: 6 } }] },
      { submittedAt: null, totalScore: 100, grades: [completeOffice, completeVerification, completeCoding, completeSafety] },
    ]);
    expect(summary).toMatchObject({ submitted: 3, pending: 1, grading: 1, graded: 1, unsubmitted: 1, average: 90, highest: 90, lowest: 90 });
  });
});
