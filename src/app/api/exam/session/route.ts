import { NextResponse } from "next/server";
import { candidateSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { finalizeExpiredExams, publicQuestions, timingPayload } from "@/lib/exam-service";
import { serviceUnavailable } from "@/lib/api-response";

export async function GET() {
  try {
    const id = await candidateSession();
    if (!id) return NextResponse.json({ error: "未找到有效考试会话" }, { status: 401 });
    const now = new Date();
    await finalizeExpiredExams(now);
    let candidate = await prisma.candidate.findUnique({ where: { id }, include: { answers: true, uploads: true } });
    if (!candidate) return NextResponse.json({ error: "答卷不存在" }, { status: 404 });
    if (candidate.status === "ABANDONED" || candidate.invalidatedAt) {
      return NextResponse.json({ error: "考试已结束，且未检测到有效作答" }, { status: 410 });
    }
    if (!candidate.submittedAt) {
      candidate = await prisma.candidate.update({
        where: { id }, data: { lastActiveAt: now }, include: { answers: true, uploads: true },
      });
    }
    const questions = await publicQuestions(candidate.examVersion);
    return NextResponse.json({
      candidate: {
        name: candidate.name,
        examVersion: candidate.examVersion,
        startedAt: candidate.startedAt,
        submittedAt: candidate.submittedAt,
        submissionMode: candidate.submissionMode,
        status: candidate.status,
        answers: candidate.answers.map((answer) => ({ questionId: answer.questionId, value: JSON.parse(answer.value) })),
        uploads: candidate.uploads.map((upload) => ({ id: upload.id, originalName: upload.originalName, size: upload.size })),
      },
      timing: timingPayload(candidate.expiresAt, now),
      questions,
    });
  } catch {
    return serviceUnavailable("考试恢复暂时不可用，请稍后重试");
  }
}
