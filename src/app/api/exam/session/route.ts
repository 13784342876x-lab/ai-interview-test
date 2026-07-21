import { NextResponse } from "next/server";
import { candidateSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { publicQuestions, submitCandidate } from "@/lib/exam-service";

export async function GET() {
  const id = await candidateSession();
  if (!id) return NextResponse.json({ error: "未找到有效考试会话" }, { status: 401 });
  let candidate = await prisma.candidate.findUnique({ where: { id }, include: { answers: true, uploads: true } });
  if (!candidate) return NextResponse.json({ error: "答卷不存在" }, { status: 404 });
  if (!candidate.submittedAt && candidate.expiresAt.getTime() <= Date.now()) {
    await submitCandidate(id);
    candidate = await prisma.candidate.findUnique({ where: { id }, include: { answers: true, uploads: true } });
  }
  const questions = await publicQuestions(candidate!.examVersion);
  return NextResponse.json({
    candidate: {
      name: candidate!.name,
      examVersion: candidate!.examVersion,
      expiresAt: candidate!.expiresAt,
      submittedAt: candidate!.submittedAt,
      status: candidate!.status,
      answers: candidate!.answers.map((a) => ({ questionId: a.questionId, value: JSON.parse(a.value) })),
      uploads: candidate!.uploads.map((upload) => ({ id: upload.id, originalName: upload.originalName, size: upload.size })),
    },
    questions,
  });
}
