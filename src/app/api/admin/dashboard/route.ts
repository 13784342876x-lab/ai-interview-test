import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { gradingDashboardSummary, gradingProgress, gradingStatusLabel } from "@/lib/grading";

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "未授权" }, { status: 401 });
  const candidates = await prisma.candidate.findMany({
    include: { answers: { include: { question: true } }, grades: true },
    orderBy: { submittedAt: "desc" },
  });
  const summary = gradingDashboardSummary(candidates);
  const gradedCandidates = candidates.filter((candidate) => candidate.submittedAt && gradingProgress(candidate.grades, candidate.examVersion).status === "GRADED");
  const average = (values: number[]) => values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length * 10) / 10 : 0;
  const moduleScores = { BASICS: [] as number[], OFFICE: [] as number[], VERIFICATION: [] as number[], CODING: [] as number[], SAFETY: [] as number[] };

  for (const candidate of gradedCandidates) {
    const scores: Record<string, number> = { BASICS: 0, OFFICE: 0, VERIFICATION: 0, CODING: 0, SAFETY: 0 };
    candidate.answers.forEach((answer) => { scores[answer.question.section] += answer.score || 0; });
    candidate.grades.forEach((grade) => { scores[grade.module] += grade.score; });
    Object.keys(moduleScores).forEach((key) => moduleScores[key as keyof typeof moduleScores].push(scores[key]));
  }

  const totals = gradedCandidates.map((candidate) => candidate.totalScore);
  const distribution = [
    { label: "85—100", count: totals.filter((score) => score >= 85).length },
    { label: "70—84", count: totals.filter((score) => score >= 70 && score < 85).length },
    { label: "60—69", count: totals.filter((score) => score >= 60 && score < 70).length },
    { label: "60 以下", count: totals.filter((score) => score < 60).length },
  ];

  const recent = candidates.filter((candidate) => candidate.submittedAt).slice(0, 8).map((candidate) => {
    const progress = gradingProgress(candidate.grades, candidate.examVersion);
    return {
      id: candidate.id,
      name: candidate.name,
      position: candidate.position,
      submittedAt: candidate.submittedAt,
      manualProgress: `${progress.completed}/${progress.total}`,
      gradingStatus: progress.status,
      gradingStatusLabel: gradingStatusLabel(progress.status),
      finalScore: progress.status === "GRADED" ? candidate.totalScore : null,
    };
  });

  return NextResponse.json({
    summary,
    moduleAverages: Object.fromEntries(Object.entries(moduleScores).map(([key, values]) => [key, average(values)])),
    distribution,
    recent,
  });
}
