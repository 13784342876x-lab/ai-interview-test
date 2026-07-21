import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { recalculateCandidate, submitCandidate } from "@/lib/exam-service";
import { gradingProgress } from "@/lib/grading";
import { EXAM_DURATION_MINUTES } from "@/lib/constants";
import { CURRENT_EXAM_VERSION, questionIdsForVersion } from "@/lib/exam-version";

const identifier = `TEST-${Date.now()}`;
let candidateId = "";

describe("提交锁定、自动评分和管理员评分", () => {
  it("保存答案并由服务端计算全部客观题得分", async () => {
    const questions = await prisma.question.findMany({ where: { id: { in: [...questionIdsForVersion(CURRENT_EXAM_VERSION)] }, enabled: true, correctAnswer: { not: null } } });
    expect(questions.length).toBe(20);
    const now = new Date();
    const candidate = await prisma.candidate.create({ data: {
      name: "自动化测试候选人", position: "测试工程师", identifier, examCode: "AI2026",
      aiTools: JSON.stringify(["Codex"]), aiExperience: "1—2 年", usedCodingAI: true, declaration: true,
      examVersion: CURRENT_EXAM_VERSION,
      expiresAt: new Date(now.getTime() + EXAM_DURATION_MINUTES * 60_000),
    } });
    candidateId = candidate.id;
    for (const question of questions) {
      await prisma.answer.create({ data: { candidateId, questionId: question.id, value: question.correctAnswer! } });
    }
    await prisma.answer.create({ data: { candidateId, questionId: "coding-01", value: JSON.stringify({ links: "https://example.com/work", tools: "Codex", readme: "打开链接并测试新增、编辑、删除和 CSV 导出。" }) } });
    const saved = await prisma.answer.count({ where: { candidateId } });
    expect(saved).toBe(21);
    const historicalAnswer = await prisma.answer.findUniqueOrThrow({ where: { candidateId_questionId: { candidateId, questionId: "basic-03" } }, include: { question: true } });
    expect(historicalAnswer.questionId).toBe("basic-03");
    expect(historicalAnswer.question.id).toBe("basic-03");
    const submitted = await submitCandidate(candidateId);
    expect(submitted.objectiveScore).toBe(40);
    expect(submitted.status).toBe("SUBMITTED");
    expect(submitted.submissionMode).toBe("MANUAL");
  });

  it("重复提交保持首次提交时间并锁定结果", async () => {
    const before = await prisma.candidate.findUniqueOrThrow({ where: { id: candidateId } });
    const repeated = await submitCandidate(candidateId);
    expect(repeated.submittedAt?.getTime()).toBe(before.submittedAt?.getTime());
    expect(repeated.objectiveScore).toBe(40);
  });

  it("部分评分保持评分中且不生成最终总分", async () => {
    await prisma.grade.create({ data: { candidateId, module: "OFFICE", score: 2, breakdown: JSON.stringify({ information: 2 }), comment: "部分评分", riskTags: "[]", reviewNotes: "" } });
    const result = await recalculateCandidate(candidateId);
    const grades = await prisma.grade.findMany({ where: { candidateId } });
    expect(gradingProgress(grades)).toMatchObject({ completed: 0, total: 4, status: "GRADING" });
    expect(result.totalScore).toBe(0);
    expect(result.abilityLevel).toBeNull();
    expect(result.status).toBe("SUBMITTED");
  });

  it("人工评分进度从 0/4 更新至 4/4 后才计算最终结果", async () => {
    await prisma.grade.update({ where: { candidateId_module: { candidateId, module: "OFFICE" } }, data: { score: 10, breakdown: JSON.stringify({ information: 2, distinction: 2, usability: 2, manualChanges: 2, verification: 2 }) } });
    expect((await prisma.grade.findUniqueOrThrow({ where: { candidateId_module: { candidateId, module: "OFFICE" } } })).comment).toBe("部分评分");
    for (const [gradeModule, score, breakdown] of [
      ["VERIFICATION", 10, { errors: 3, classification: 2, revision: 3, confirmation: 2 }],
      ["CODING", 30, { runnable: 6, core: 10, edgeCases: 4, interaction: 4, documentation: 4, security: 2 }],
      ["SAFETY", 10, { risks: 4, response: 3, prevention: 3 }],
    ] as const) {
      await prisma.grade.create({ data: { candidateId, module: gradeModule, score, breakdown: JSON.stringify(breakdown), comment: "测试评分", riskTags: "[]", reviewNotes: "自动化复盘" } });
    }
    const result = await recalculateCandidate(candidateId);
    const grades = await prisma.grade.findMany({ where: { candidateId } });
    expect(gradingProgress(grades)).toMatchObject({ completed: 4, total: 4, status: "GRADED" });
    expect(result.subjectiveScore).toBe(60);
    expect(result.totalScore).toBe(100);
    expect(result.abilityLevel).toBe("熟练使用");
    expect(result.status).toBe("GRADED");
  });
});

afterAll(async () => {
  if (candidateId) await prisma.candidate.delete({ where: { id: candidateId } }).catch(() => undefined);
  await prisma.$disconnect();
});
