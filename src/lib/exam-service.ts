import { randomUUID } from "node:crypto";
import { Prisma, SubmissionMode } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { abilityLevel, abilityTags, scoreObjectiveAnswers } from "@/lib/scoring";
import { gradingProgress } from "@/lib/grading";
import { sortExamQuestions } from "@/lib/question-order";
import { EXAM_DURATION_MINUTES } from "@/lib/constants";
import {
  CURRENT_EXAM_VERSION,
  normalizeExamVersion,
  projectQuestionForVersion,
  questionIdsForVersion,
} from "@/lib/exam-version";

const ABANDON_GRACE_MS = 24 * 60 * 60 * 1000;

const candidateWorkArgs = Prisma.validator<Prisma.CandidateDefaultArgs>()({
  include: {
    answers: { include: { question: { select: { type: true } } } },
    uploads: { select: { id: true } },
    grades: { select: { id: true } },
  },
});
type CandidateWithWork = Prisma.CandidateGetPayload<typeof candidateWorkArgs>;

export class ExamSubmissionError extends Error {}
export class EmptyExpiredExamError extends Error {}

export type StartExamInput = {
  name: string;
  position: string;
  phoneLast4: string;
  aiTools: string[];
  aiExperience: string;
  usedCodingAI: boolean;
  examCode: string;
  continuousConfirmed: true;
};

export async function inspectExistingCandidateExam(examCode: string, phoneLast4: string, now = new Date()) {
  await finalizeExpiredExams(now);
  const candidate = await prisma.candidate.findUnique({
    where: { examCode_identifier: { examCode, identifier: phoneLast4 } },
    select: {
      id: true,
      status: true,
      submittedAt: true,
      submissionMode: true,
      startedAt: true,
      expiresAt: true,
      invalidatedAt: true,
    },
  });

  if (!candidate) return { state: "NEW" as const };
  if (candidate.submittedAt) {
    return { state: "SUBMITTED" as const, submissionMode: candidate.submissionMode };
  }
  if (candidate.status === "ABANDONED" || candidate.invalidatedAt || candidate.expiresAt <= now) {
    return { state: "EXPIRED_EMPTY" as const };
  }
  return {
    state: "RESUME" as const,
    startedAt: candidate.startedAt.toISOString(),
    ...timingPayload(candidate.expiresAt, now),
  };
}

export function isValidSubmissionLink(value: unknown) {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value.trim());
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function parsedAnswer(value: unknown) {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function nonBlank(value: unknown) {
  return typeof value === "string" ? value.trim().length > 0 : value !== null && value !== undefined;
}

export function hasMeaningfulAnswer(questionType: string, storedValue: unknown) {
  const value = parsedAnswer(storedValue);
  if (["SINGLE", "SCENARIO_CHOICE", "TRUE_FALSE"].includes(questionType)) return nonBlank(value);
  if (questionType === "MULTIPLE") return Array.isArray(value) && value.some(nonBlank);
  if (questionType === "LONG_TEXT") return typeof value === "string" && value.trim().length > 0;
  if (questionType === "CODING_SUBMISSION") {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    const source = value as Record<string, unknown>;
    if (isValidSubmissionLink(source.links)) return true;
    return ["tools", "readme", "generated", "modified", "errors", "tests", "issues", "external"]
      .some((key) => typeof source[key] === "string" && source[key].trim().length > 0);
  }
  return false;
}

export function hasMeaningfulCandidateWork(candidate: Pick<CandidateWithWork, "answers" | "uploads">) {
  return candidate.uploads.length > 0 || candidate.answers.some((answer) =>
    hasMeaningfulAnswer(answer.question.type, answer.value),
  );
}

export function timingPayload(expiresAt: Date, now = new Date()) {
  return {
    serverNow: now.toISOString(),
    deadlineAt: expiresAt.toISOString(),
    remainingSeconds: Math.max(0, Math.ceil((expiresAt.getTime() - now.getTime()) / 1000)),
  };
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

async function finalizeSubmission(
  tx: Prisma.TransactionClient,
  candidate: CandidateWithWork,
  mode: SubmissionMode,
  now: Date,
) {
  const version = normalizeExamVersion(candidate.examVersion);
  if (mode === "MANUAL" && version === CURRENT_EXAM_VERSION) {
    const codingAnswer = candidate.answers.find((answer) => answer.questionId === "coding-01");
    const codingValue = parsedAnswer(codingAnswer?.value);
    const link = codingValue && typeof codingValue === "object" && !Array.isArray(codingValue)
      ? (codingValue as Record<string, unknown>).links
      : "";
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
    await tx.answer.updateMany({ where: { candidateId: candidate.id, questionId }, data: { score } });
  }
  return tx.candidate.update({
    where: { id: candidate.id },
    data: {
      submittedAt: mode === "TIMEOUT" ? candidate.expiresAt : now,
      submissionMode: mode,
      status: "SUBMITTED",
      objectiveScore: result.total,
      totalScore: 0,
      abilityLevel: null,
      abilityTags: "[]",
      lastActiveAt: now,
    },
  });
}

async function processExpiredCandidate(candidateId: string, now: Date) {
  return prisma.$transaction(async (tx) => {
    const candidate = await tx.candidate.findUnique({ where: { id: candidateId }, ...candidateWorkArgs });
    if (!candidate || !candidate.continuousConfirmed || candidate.submittedAt || candidate.status !== "IN_PROGRESS" || candidate.expiresAt > now) {
      return "UNCHANGED" as const;
    }
    if (hasMeaningfulCandidateWork(candidate)) {
      await finalizeSubmission(tx, candidate, "TIMEOUT", now);
      return "SUBMITTED" as const;
    }
    const beyondGrace = now.getTime() >= candidate.expiresAt.getTime() + ABANDON_GRACE_MS;
    const canAbandon = candidate.uploads.length === 0 && candidate.grades.length === 0;
    await tx.candidate.update({
      where: { id: candidate.id },
      data: {
        invalidatedAt: candidate.invalidatedAt ?? now,
        ...(beyondGrace && canAbandon ? { status: "ABANDONED" } : {}),
      },
    });
    return beyondGrace && canAbandon ? "ABANDONED" as const : "INVALIDATED" as const;
  });
}

export async function finalizeExpiredExams(now = new Date()) {
  const expired = await prisma.candidate.findMany({
    where: { continuousConfirmed: true, status: "IN_PROGRESS", submittedAt: null, expiresAt: { lte: now } },
    select: { id: true },
  });
  const summary = { submitted: 0, invalidated: 0, abandoned: 0 };
  for (const candidate of expired) {
    const outcome = await processExpiredCandidate(candidate.id, now);
    if (outcome === "SUBMITTED") summary.submitted += 1;
    else if (outcome === "ABANDONED") summary.abandoned += 1;
    else if (outcome === "INVALIDATED") summary.invalidated += 1;
  }
  return summary;
}

export async function submitCandidate(candidateId: string, requestedMode: SubmissionMode = "MANUAL", now = new Date()) {
  return prisma.$transaction(async (tx) => {
    const candidate = await tx.candidate.findUnique({ where: { id: candidateId }, ...candidateWorkArgs });
    if (!candidate) throw new Error("答卷不存在");
    if (candidate.submittedAt) return candidate;
    if (candidate.status === "ABANDONED" || candidate.invalidatedAt) {
      throw new EmptyExpiredExamError("考试已结束，且未检测到有效作答");
    }
    const mode: SubmissionMode = candidate.expiresAt <= now ? "TIMEOUT" : requestedMode;
    if (mode === "TIMEOUT" && !hasMeaningfulCandidateWork(candidate)) {
      throw new EmptyExpiredExamError("考试已结束，且未检测到有效作答");
    }
    return finalizeSubmission(tx, candidate, mode, now);
  });
}

export async function startOrResumeCandidate(input: StartExamInput, now = new Date()) {
  await finalizeExpiredExams(now);
  const proposedId = randomUUID();
  const expiresAt = new Date(now.getTime() + EXAM_DURATION_MINUTES * 60_000);
  let candidate = await prisma.candidate.upsert({
    where: { examCode_identifier: { examCode: input.examCode, identifier: input.phoneLast4 } },
    update: {},
    create: {
      id: proposedId,
      name: input.name,
      position: input.position,
      identifier: input.phoneLast4,
      aiTools: JSON.stringify(input.aiTools),
      aiExperience: input.aiExperience,
      usedCodingAI: input.usedCodingAI,
      declaration: true,
      continuousConfirmed: true,
      examCode: input.examCode,
      examVersion: CURRENT_EXAM_VERSION,
      startedAt: now,
      expiresAt,
      lastActiveAt: now,
    },
  });
  const created = candidate.id === proposedId;
  if (candidate.submittedAt) return { candidate, created, state: "SUBMITTED" as const };
  if (!created) {
    candidate = await prisma.candidate.update({ where: { id: candidate.id }, data: { lastActiveAt: now, continuousConfirmed: true } });
  }
  if (candidate.expiresAt <= now) {
    await processExpiredCandidate(candidate.id, now);
    candidate = await prisma.candidate.findUniqueOrThrow({ where: { id: candidate.id } });
    if (candidate.submittedAt) return { candidate, created, state: "SUBMITTED" as const };
  }
  if (candidate.status === "ABANDONED" || candidate.invalidatedAt) {
    return { candidate, created, state: "EXPIRED_EMPTY" as const };
  }
  return { candidate, created, state: created ? "STARTED" as const : "RESUMED" as const };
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
