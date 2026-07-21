import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { ExamSubmissionError, submitCandidate } from "@/lib/exam-service";
import { CURRENT_EXAM_VERSION, LEGACY_EXAM_VERSION, questionIdsForVersion } from "@/lib/exam-version";

const created: string[] = [];

async function createCandidate(version: string) {
  const candidate = await prisma.candidate.create({
    data: {
      name: "版本兼容测试", position: "测试工程师", identifier: `${version}-${Date.now()}-${Math.random()}`,
      examCode: "AI2026", examVersion: version, aiTools: "[]", aiExperience: "少于 6 个月",
      usedCodingAI: false, declaration: true, expiresAt: new Date(Date.now() + 60 * 60_000),
    },
  });
  created.push(candidate.id);
  return candidate;
}

describe("历史试卷与新版试卷兼容", () => {
  it("历史 v1 缺少新增三题仍可按原 25 分客观题正常提交", async () => {
    const candidate = await createCandidate(LEGACY_EXAM_VERSION);
    const questions = await prisma.question.findMany({
      where: { id: { in: [...questionIdsForVersion(LEGACY_EXAM_VERSION)] }, correctAnswer: { not: null } },
    });
    expect(questions).toHaveLength(17);
    await prisma.answer.createMany({
      data: questions.map((question) => ({ candidateId: candidate.id, questionId: question.id, value: question.correctAnswer! })),
    });
    const submitted = await submitCandidate(candidate.id);
    expect(submitted.objectiveScore).toBe(25);
    expect(submitted.status).toBe("SUBMITTED");
  });

  it("新版 AI 应用没有链接和附件时拒绝手动提交", async () => {
    const candidate = await createCandidate(CURRENT_EXAM_VERSION);
    await expect(submitCandidate(candidate.id)).rejects.toEqual(expect.objectContaining<Partial<ExamSubmissionError>>({
      message: "AI 应用题须至少提交在线网页 / Git 仓库链接或一份作品附件",
    }));
    expect((await prisma.candidate.findUniqueOrThrow({ where: { id: candidate.id } })).submittedAt).toBeNull();
  });

  it("新版 AI 应用有附件时允许提交且不执行附件", async () => {
    const candidate = await createCandidate(CURRENT_EXAM_VERSION);
    await prisma.upload.create({ data: {
      candidateId: candidate.id, originalName: "work.html", storedName: "safe-test-file.html",
      mimeType: "text/html", size: 10,
    } });
    const submitted = await submitCandidate(candidate.id);
    expect(submitted.status).toBe("SUBMITTED");
  });
});

afterAll(async () => {
  await prisma.candidate.deleteMany({ where: { id: { in: created } } });
  await prisma.$disconnect();
});
