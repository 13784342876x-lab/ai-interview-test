import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { gradingProgress, gradingStatusLabel, manualGradingModules } from "@/lib/grading";
import { objectiveMaxForVersion, projectQuestionForVersion, questionIdsForVersion } from "@/lib/exam-version";
import { finalizeExpiredExams } from "@/lib/exam-service";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "未授权" }, { status: 401 });
  await finalizeExpiredExams();
  const { id } = await params;
  const candidate = await prisma.candidate.findFirst({
    where: { id, submittedAt: { not: null } },
    include: { answers: true, uploads: true, grades: true },
  });
  if (!candidate) return NextResponse.json({ error: "候选人不存在" }, { status: 404 });
  const questions = await prisma.question.findMany({
    where: { id: { in: [...questionIdsForVersion(candidate.examVersion)] } },
  });
  const progress = gradingProgress(candidate.grades, candidate.examVersion);
  const answersByQuestion = new Map(candidate.answers.map((answer) => [answer.questionId, answer]));
  const sortedAnswers = questions
    .map((question) => projectQuestionForVersion(question, candidate.examVersion))
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    .map((question) => ({ answer: answersByQuestion.get(question.id), question }));
  const durationSeconds = Math.max(0, Math.round((candidate.submittedAt!.getTime() - candidate.startedAt.getTime()) / 1000));
  return NextResponse.json({ candidate: {
    id: candidate.id,
    name: candidate.name,
    position: candidate.position,
    identifier: candidate.identifier,
    examVersion: candidate.examVersion,
    startedAt: candidate.startedAt,
    submittedAt: candidate.submittedAt,
    submissionMode: candidate.submissionMode,
    objectiveScore: candidate.objectiveScore,
    durationSeconds,
    abilityTags: progress.status === "GRADED" ? JSON.parse(candidate.abilityTags) : [],
    gradingProgress: progress,
    gradingModules: manualGradingModules(candidate.examVersion),
    objectiveMaxScore: objectiveMaxForVersion(candidate.examVersion),
    gradingStatus: gradingStatusLabel(progress.status),
    finalScore: progress.status === "GRADED" ? candidate.totalScore : null,
    abilityLevel: progress.status === "GRADED" ? candidate.abilityLevel : null,
    answers: sortedAnswers.map(({ answer, question }) => ({
      id: answer?.id ?? null,
      questionId: question.id,
      value: answer ? JSON.parse(answer.value) : null,
      score: answer?.score ?? null,
      savedAt: answer?.savedAt ?? null,
      question: {
        id: question.id,
        section: question.section,
        type: question.type,
        prompt: question.prompt,
        context: question.context,
        score: question.score,
        rubric: question.rubric,
        order: question.order,
        options: question.options ? JSON.parse(question.options) : null,
        correctAnswer: question.correctAnswer ? JSON.parse(question.correctAnswer) : null,
      },
    })),
    uploads: candidate.uploads.map((upload) => ({ id: upload.id, originalName: upload.originalName, size: upload.size })),
    grades: candidate.grades.map((grade) => ({
      id: grade.id,
      module: grade.module,
      score: grade.score,
      breakdown: JSON.parse(grade.breakdown),
      updatedAt: grade.updatedAt,
    })),
  } });
}
