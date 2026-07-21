import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import {
  finalizeExpiredExams,
  hasMeaningfulAnswer,
  inspectExistingCandidateExam,
  startOrResumeCandidate,
  timingPayload,
} from "@/lib/exam-service";
import { CURRENT_EXAM_VERSION } from "@/lib/exam-version";

const created: string[] = [];
const run = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const startInput = {
  name: "连续考试测试",
  position: "测试工程师",
  phoneLast4: "4826",
  examCode: "AI2026",
  aiTools: ["Codex"],
  aiExperience: "1—2 年",
  usedCodingAI: true,
  continuousConfirmed: true as const,
};

async function createExpired(identifier: string, expiresAt: Date) {
  const candidate = await prisma.candidate.create({ data: {
    name: "超时测试", position: "测试工程师", identifier, examCode: "AI2026",
    examVersion: CURRENT_EXAM_VERSION, aiTools: "[]", aiExperience: "少于 3 个月",
    usedCodingAI: false, declaration: true, continuousConfirmed: true,
    startedAt: new Date(expiresAt.getTime() - 60 * 60_000), expiresAt,
  } });
  created.push(candidate.id);
  return candidate;
}

describe("连续考试、超时结算和无效启动记录", () => {
  it("开考前只读预检不会创建答卷或生成截止时间", async () => {
    const phoneLast4 = "7391";
    const before = await prisma.candidate.count({ where: { examCode: "AI2026", identifier: phoneLast4 } });
    const result = await inspectExistingCandidateExam("AI2026", phoneLast4, new Date("2026-07-21T01:00:00.000Z"));
    expect(result).toEqual({ state: "NEW" });
    expect(await prisma.candidate.count({ where: { examCode: "AI2026", identifier: phoneLast4 } })).toBe(before);
  });

  it("只把真实选择、非空文字、有效链接、说明或附件视为有效作答", () => {
    expect(hasMeaningfulAnswer("SINGLE", "\"A\"")).toBe(true);
    expect(hasMeaningfulAnswer("MULTIPLE", "[]")).toBe(false);
    expect(hasMeaningfulAnswer("MULTIPLE", "[\"A\"]")).toBe(true);
    expect(hasMeaningfulAnswer("LONG_TEXT", "\"   \"")).toBe(false);
    expect(hasMeaningfulAnswer("LONG_TEXT", "\"核验结果\"")).toBe(true);
    expect(hasMeaningfulAnswer("CODING_SUBMISSION", JSON.stringify({ links: "ftp://example.com" }))).toBe(false);
    expect(hasMeaningfulAnswer("CODING_SUBMISSION", JSON.stringify({ links: "https://example.com" }))).toBe(true);
    expect(hasMeaningfulAnswer("CODING_SUBMISSION", JSON.stringify({ tools: "Codex", readme: "" }))).toBe(true);
  });

  it("同一身份重复开始会恢复同一答卷、答案和原截止时间", async () => {
    const startedAt = new Date("2026-07-21T02:00:00.000Z");
    const first = await startOrResumeCandidate(startInput, startedAt);
    created.push(first.candidate.id);
    expect(first.state).toBe("STARTED");
    expect(first.candidate.expiresAt.getTime() - first.candidate.startedAt.getTime()).toBe(60 * 60_000);
    await prisma.answer.create({ data: { candidateId: first.candidate.id, questionId: "basic-01", value: JSON.stringify("整理会议纪要") } });

    const resumedAt = new Date(startedAt.getTime() + 20 * 60_000);
    const inspected = await inspectExistingCandidateExam(startInput.examCode, startInput.phoneLast4, resumedAt);
    expect(inspected.state).toBe("RESUME");
    expect(inspected).toMatchObject({
      startedAt: first.candidate.startedAt.toISOString(),
      deadlineAt: first.candidate.expiresAt.toISOString(),
      remainingSeconds: 40 * 60,
    });
    const resumed = await startOrResumeCandidate(startInput, resumedAt);
    expect(resumed.state).toBe("RESUMED");
    expect(resumed.candidate.id).toBe(first.candidate.id);
    expect(resumed.candidate.expiresAt.getTime()).toBe(first.candidate.expiresAt.getTime());
    expect(await prisma.candidate.count({ where: { examCode: startInput.examCode, identifier: startInput.phoneLast4 } })).toBe(1);
    expect(await prisma.answer.findUnique({ where: { candidateId_questionId: { candidateId: first.candidate.id, questionId: "basic-01" } } })).not.toBeNull();
    expect(timingPayload(resumed.candidate.expiresAt, resumedAt).remainingSeconds).toBe(40 * 60);

    await prisma.candidate.update({
      where: { id: first.candidate.id },
      data: { status: "SUBMITTED", submissionMode: "MANUAL", submittedAt: resumedAt },
    });
    const submitted = await inspectExistingCandidateExam(startInput.examCode, startInput.phoneLast4, resumedAt);
    expect(submitted).toEqual({ state: "SUBMITTED", submissionMode: "MANUAL" });
    const rejectedRestart = await startOrResumeCandidate(startInput, new Date(resumedAt.getTime() + 1_000));
    expect(rejectedRestart.state).toBe("SUBMITTED");
    expect(rejectedRestart.created).toBe(false);
  });

  it("有部分答案的过期考试自动评分并以 TIMEOUT 锁定", async () => {
    const deadline = new Date("2026-07-20T04:00:00.000Z");
    const candidate = await createExpired(`TIMEOUT-${run}`, deadline);
    const question = await prisma.question.findFirstOrThrow({ where: { correctAnswer: { not: null }, enabled: true }, orderBy: { order: "asc" } });
    await prisma.answer.create({ data: { candidateId: candidate.id, questionId: question.id, value: question.correctAnswer! } });

    const result = await finalizeExpiredExams(new Date(deadline.getTime() + 1_000));
    expect(result.submitted).toBeGreaterThanOrEqual(1);
    const submitted = await prisma.candidate.findUniqueOrThrow({ where: { id: candidate.id } });
    expect(submitted.status).toBe("SUBMITTED");
    expect(submitted.submissionMode).toBe("TIMEOUT");
    expect(submitted.submittedAt?.getTime()).toBe(deadline.getTime());
    expect(submitted.objectiveScore).toBe(question.score);
  });

  it("完全空白的过期考试先失效，宽限 24 小时后幂等标记为 ABANDONED", async () => {
    const deadline = new Date("2026-07-18T04:00:00.000Z");
    const candidate = await createExpired(`EMPTY-${run}`, deadline);
    await finalizeExpiredExams(new Date(deadline.getTime() + 1_000));
    let record = await prisma.candidate.findUniqueOrThrow({ where: { id: candidate.id } });
    expect(record.status).toBe("IN_PROGRESS");
    expect(record.invalidatedAt).not.toBeNull();
    expect(record.submittedAt).toBeNull();

    await finalizeExpiredExams(new Date(deadline.getTime() + 25 * 60 * 60_000));
    await finalizeExpiredExams(new Date(deadline.getTime() + 26 * 60 * 60_000));
    record = await prisma.candidate.findUniqueOrThrow({ where: { id: candidate.id } });
    expect(record.status).toBe("ABANDONED");
    expect(record.submittedAt).toBeNull();
  });

  it("有附件的过期记录会提交，有评分的空记录不会被清理", async () => {
    const deadline = new Date("2026-07-17T04:00:00.000Z");
    const withUpload = await createExpired(`UPLOAD-${run}`, deadline);
    await prisma.upload.create({ data: { candidateId: withUpload.id, originalName: "work.zip", storedName: `safe-${run}.zip`, mimeType: "application/zip", size: 1 } });

    const withGrade = await createExpired(`GRADE-${run}`, deadline);
    await prisma.grade.create({ data: { candidateId: withGrade.id, module: "OFFICE", score: 1, breakdown: JSON.stringify({ information: 1 }), comment: "", riskTags: "[]", reviewNotes: "" } });
    await finalizeExpiredExams(new Date(deadline.getTime() + 25 * 60 * 60_000));

    expect((await prisma.candidate.findUniqueOrThrow({ where: { id: withUpload.id } })).submissionMode).toBe("TIMEOUT");
    const protectedRecord = await prisma.candidate.findUniqueOrThrow({ where: { id: withGrade.id } });
    expect(protectedRecord.status).toBe("IN_PROGRESS");
    expect(protectedRecord.invalidatedAt).not.toBeNull();
  });
});

afterAll(async () => {
  await prisma.candidate.deleteMany({ where: { id: { in: created } } });
  await prisma.$disconnect();
});
