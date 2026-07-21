import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { recalculateCandidate, submitCandidate } from "@/lib/exam-service";
import { gradingProgress } from "@/lib/grading";

const identifier = `TEST-${Date.now()}`;
let candidateId = "";

describe("提交锁定、自动评分和管理员评分", () => {
  it("保存答案并由服务端计算全部客观题得分", async () => {
    const questions = await prisma.question.findMany({ where: { enabled: true, correctAnswer: { not: null } } });
    expect(questions.length).toBe(17);
    const now = new Date();
    const candidate = await prisma.candidate.create({ data: {
      name: "自动化测试候选人", position: "测试工程师", identifier, examCode: "AI2026",
      aiTools: JSON.stringify(["Codex"]), aiExperience: "1—2 年", usedCodingAI: true, declaration: true,
      expiresAt: new Date(now.getTime() + 75 * 60_000),
    } });
    candidateId = candidate.id;
    for (const question of questions) {
      await prisma.answer.create({ data: { candidateId, questionId: question.id, value: question.correctAnswer! } });
    }
    const saved = await prisma.answer.count({ where: { candidateId } });
    expect(saved).toBe(17);
    const historicalAnswer = await prisma.answer.findUniqueOrThrow({ where: { candidateId_questionId: { candidateId, questionId: "basic-03" } }, include: { question: true } });
    expect(historicalAnswer.questionId).toBe("basic-03");
    expect(historicalAnswer.question.id).toBe("basic-03");
    const submitted = await submitCandidate(candidateId);
    expect(submitted.objectiveScore).toBe(25);
    expect(submitted.status).toBe("SUBMITTED");
  });

  it("重复提交保持首次提交时间并锁定结果", async () => {
    const before = await prisma.candidate.findUniqueOrThrow({ where: { id: candidateId } });
    const repeated = await submitCandidate(candidateId);
    expect(repeated.submittedAt?.getTime()).toBe(before.submittedAt?.getTime());
    expect(repeated.objectiveScore).toBe(25);
  });

  it("部分评分保持评分中且不生成最终总分", async () => {
    await prisma.grade.create({ data: { candidateId, module: "OFFICE", score: 6, breakdown: JSON.stringify({ information: 6 }), comment: "部分评分", riskTags: "[]", reviewNotes: "" } });
    const result = await recalculateCandidate(candidateId);
    const grades = await prisma.grade.findMany({ where: { candidateId } });
    expect(gradingProgress(grades)).toMatchObject({ completed: 0, total: 4, status: "GRADING" });
    expect(result.totalScore).toBe(0);
    expect(result.abilityLevel).toBeNull();
    expect(result.status).toBe("SUBMITTED");
  });

  it("人工评分进度从 0/4 更新至 4/4 后才计算最终结果", async () => {
    await prisma.grade.update({ where: { candidateId_module: { candidateId, module: "OFFICE" } }, data: { score: 25, breakdown: JSON.stringify({ information: 6, distinction: 6, usability: 5, manualChanges: 4, verification: 4 }) } });
    for (const [gradeModule, score, breakdown] of [
      ["VERIFICATION", 20, { errors: 6, classification: 4, revision: 5, confirmation: 5 }],
      ["CODING", 25, { runnable: 5, core: 8, edgeCases: 3, interaction: 3, debugging: 4, security: 2 }],
      ["SAFETY", 5, { risks: 2, response: 2, prevention: 1 }],
    ] as const) {
      await prisma.grade.create({ data: { candidateId, module: gradeModule, score, breakdown: JSON.stringify(breakdown), comment: "测试评分", riskTags: "[]", reviewNotes: "自动化复盘" } });
    }
    const result = await recalculateCandidate(candidateId);
    const grades = await prisma.grade.findMany({ where: { candidateId } });
    expect(gradingProgress(grades)).toMatchObject({ completed: 4, total: 4, status: "GRADED" });
    expect(result.subjectiveScore).toBe(75);
    expect(result.totalScore).toBe(100);
    expect(result.abilityLevel).toBe("熟练使用");
    expect(result.status).toBe("GRADED");
  });
});

afterAll(async () => {
  if (candidateId) await prisma.candidate.delete({ where: { id: candidateId } }).catch(() => undefined);
  await prisma.$disconnect();
});
