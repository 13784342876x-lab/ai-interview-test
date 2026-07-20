import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { recalculateCandidate, submitCandidate } from "@/lib/exam-service";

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

  it("四个人工模块完成后自动计算总分、等级和状态", async () => {
    for (const [gradeModule, score] of [["OFFICE",25],["VERIFICATION",20],["CODING",25],["SAFETY",5]] as const) {
      await prisma.grade.create({ data: { candidateId, module: gradeModule, score, comment: "测试评分", riskTags: "[]", reviewNotes: "自动化复盘" } });
    }
    const result = await recalculateCandidate(candidateId);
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
