import { prisma } from "@/lib/prisma";
import { abilityLevel, abilityTags, scoreObjectiveAnswers } from "@/lib/scoring";
import { gradingProgress } from "@/lib/grading";

export async function publicQuestions() {
  const questions = await prisma.question.findMany({ where: { enabled: true }, orderBy: { order: "asc" } });
  return questions.map((question) => ({
    id: question.id, section: question.section, type: question.type, title: question.title,
    prompt: question.prompt, context: question.context, score: question.score, order: question.order,
    enabled: question.enabled, createdAt: question.createdAt, updatedAt: question.updatedAt,
    options: question.options ? JSON.parse(question.options) : null,
  }));
}

export async function submitCandidate(candidateId: string) {
  return prisma.$transaction(async (tx) => {
    const candidate = await tx.candidate.findUnique({ where: { id: candidateId }, include: { answers: true } });
    if (!candidate) throw new Error("答卷不存在");
    if (candidate.submittedAt) return candidate;

    const objectiveQuestions = await tx.question.findMany({
      where: { enabled: true, correctAnswer: { not: null } },
      select: { id: true, score: true, correctAnswer: true },
    });
    const result = scoreObjectiveAnswers(objectiveQuestions, candidate.answers);
    for (const [questionId, score] of result.scores) {
      await tx.answer.updateMany({ where: { candidateId, questionId }, data: { score } });
    }
    return tx.candidate.update({
      where: { id: candidateId },
      data: {
        submittedAt: new Date(), status: "SUBMITTED", objectiveScore: result.total,
        totalScore: 0, abilityLevel: null, abilityTags: "[]",
      },
    });
  });
}

export async function recalculateCandidate(candidateId: string) {
  const candidate = await prisma.candidate.findUnique({
    where: { id: candidateId },
    include: { answers: { include: { question: true } }, grades: true },
  });
  if (!candidate) throw new Error("候选人不存在");
  const subjective = candidate.grades.reduce((sum, grade) => sum + grade.score, 0);
  const progress = gradingProgress(candidate.grades);
  const fullyGraded = progress.status === "GRADED";
  const total = fullyGraded ? Math.min(100, candidate.objectiveScore + subjective) : 0;
  const moduleScores: Record<string, number> = { BASICS: 0, OFFICE: 0, VERIFICATION: 0, CODING: 0, SAFETY: 0 };
  for (const answer of candidate.answers) {
    if (answer.score) moduleScores[answer.question.section] += answer.score;
  }
  for (const grade of candidate.grades) moduleScores[grade.module] += grade.score;
  return prisma.candidate.update({
    where: { id: candidateId },
    data: {
      subjectiveScore: subjective,
      totalScore: total,
      abilityLevel: fullyGraded ? abilityLevel(total) : null,
      abilityTags: fullyGraded ? JSON.stringify(abilityTags(moduleScores)) : "[]",
      status: fullyGraded ? "GRADED" : "SUBMITTED",
    },
  });
}
