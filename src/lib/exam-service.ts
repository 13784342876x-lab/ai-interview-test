import { prisma } from "@/lib/prisma";
import { abilityLevel, abilityTags, scoreObjectiveAnswers } from "@/lib/scoring";
import { gradingProgress } from "@/lib/grading";
import { sortExamQuestions } from "@/lib/question-order";
import {
  CURRENT_EXAM_VERSION,
  normalizeExamVersion,
  projectQuestionForVersion,
  questionIdsForVersion,
} from "@/lib/exam-version";

export class ExamSubmissionError extends Error {}

export function isValidSubmissionLink(value: unknown) {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value.trim());
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export async function publicQuestions(examVersion?: string | null) {
  const ids = questionIdsForVersion(examVersion);
  const questions = await prisma.question.findMany({
    where: { enabled: true, id: { in: [...ids] } },
    orderBy: { order: "asc" },
  });
  return sortExamQuestions(questions.map((question) => projectQuestionForVersion(question, examVersion))).map((question) => ({
    id: question.id, type: question.type,
    prompt: question.prompt, context: question.context, score: question.score, order: question.order,
    options: question.options ? JSON.parse(question.options) : null,
  }));
}

export async function submitCandidate(candidateId: string) {
  return prisma.$transaction(async (tx) => {
    const candidate = await tx.candidate.findUnique({
      where: { id: candidateId },
      include: { answers: true, uploads: { select: { id: true } } },
    });
    if (!candidate) throw new Error("答卷不存在");
    if (candidate.submittedAt) return candidate;

    const version = normalizeExamVersion(candidate.examVersion);
    if (version === CURRENT_EXAM_VERSION && candidate.expiresAt.getTime() > Date.now()) {
      const codingAnswer = candidate.answers.find((answer) => answer.questionId === "coding-01");
      let link: unknown = "";
      try {
        const value = codingAnswer ? JSON.parse(codingAnswer.value) : null;
        link = value && typeof value === "object" ? value.links : "";
      } catch {}
      if (!isValidSubmissionLink(link) && candidate.uploads.length === 0) {
        throw new ExamSubmissionError("AI 应用题须至少提交在线网页 / Git 仓库链接或一份作品附件");
      }
    }

    const objectiveQuestionsRaw = await tx.question.findMany({
      where: {
        enabled: true,
        id: { in: [...questionIdsForVersion(version)] },
        correctAnswer: { not: null },
      },
      select: { id: true, order: true, score: true, correctAnswer: true },
    });
    const objectiveQuestions = objectiveQuestionsRaw.map((question) => projectQuestionForVersion(question, version));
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
  const progress = gradingProgress(candidate.grades, candidate.examVersion);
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
      abilityTags: fullyGraded ? JSON.stringify(abilityTags(moduleScores, candidate.examVersion)) : "[]",
      status: fullyGraded ? "GRADED" : "SUBMITTED",
    },
  });
}
