import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { gradingProgress, gradingStatusLabel, manualGradingModules } from "@/lib/grading";
import { compareExamQuestions } from "@/lib/question-order";
import { objectiveMaxForVersion, projectQuestionForVersion } from "@/lib/exam-version";
import { finalizeExpiredExams } from "@/lib/exam-service";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "未授权" }, { status: 401 });
  await finalizeExpiredExams();
  const { id } = await params;
  const candidate = await prisma.candidate.findFirst({
    where: { id, submittedAt: { not: null } },
    include: { answers: { include: { question: true }, orderBy: { question: { order: "asc" } } }, uploads: true, grades: true },
  });
  if (!candidate) return NextResponse.json({ error: "候选人不存在" }, { status: 404 });
  const progress = gradingProgress(candidate.grades, candidate.examVersion);
  const projectedAnswers = candidate.answers.map((answer) => ({
    ...answer,
    question: projectQuestionForVersion(answer.question, candidate.examVersion),
  }));
  const sortedAnswers = projectedAnswers.sort((a, b) => compareExamQuestions(a.question, b.question));
  return NextResponse.json({ candidate: {
    ...candidate,
    aiTools: JSON.parse(candidate.aiTools), abilityTags: progress.status === "GRADED" ? JSON.parse(candidate.abilityTags) : [],
    gradingProgress: progress,
    gradingModules: manualGradingModules(candidate.examVersion),
    objectiveMaxScore: objectiveMaxForVersion(candidate.examVersion),
    gradingStatus: gradingStatusLabel(progress.status),
    finalScore: progress.status === "GRADED" ? candidate.totalScore : null,
    abilityLevel: progress.status === "GRADED" ? candidate.abilityLevel : null,
    answers: sortedAnswers.map((a) => ({ ...a, value: JSON.parse(a.value), question: { ...a.question, options: a.question.options ? JSON.parse(a.question.options) : null, correctAnswer: a.question.correctAnswer ? JSON.parse(a.question.correctAnswer) : null } })),
    grades: candidate.grades.map((g) => ({ ...g, breakdown: JSON.parse(g.breakdown), riskTags: JSON.parse(g.riskTags) })),
  } });
}
