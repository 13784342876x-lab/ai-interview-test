import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { gradingDashboardSummary, gradingProgress } from "@/lib/grading";
import { finalizeExpiredExams } from "@/lib/exam-service";

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "未授权" }, { status: 401 });
  await finalizeExpiredExams();
  const candidates = await prisma.candidate.findMany({
    where: { submittedAt: { not: null } },
    include: { grades: true },
    orderBy: { submittedAt: "desc" },
  });
  const summary = gradingDashboardSummary(candidates);
  const recent = candidates.slice(0, 8).map((candidate) => {
    const progress = gradingProgress(candidate.grades, candidate.examVersion);
    return {
      id: candidate.id,
      name: candidate.name,
      position: candidate.position,
      submittedAt: candidate.submittedAt,
      submissionMode: candidate.submissionMode,
      manualProgress: `${progress.completed}/${progress.total}`,
      gradingStatus: progress.status,
      finalScore: progress.status === "GRADED" ? candidate.totalScore : null,
    };
  });
  return NextResponse.json({ summary, recent });
}
