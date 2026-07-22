-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "QuestionType" AS ENUM ('SINGLE', 'MULTIPLE', 'TRUE_FALSE', 'SCENARIO_CHOICE', 'LONG_TEXT', 'CODING_SUBMISSION');

-- CreateEnum
CREATE TYPE "Section" AS ENUM ('BASICS', 'OFFICE', 'VERIFICATION', 'CODING', 'SAFETY');

-- CreateEnum
CREATE TYPE "AttemptStatus" AS ENUM ('IN_PROGRESS', 'SUBMITTED', 'GRADED', 'ABANDONED');

-- CreateEnum
CREATE TYPE "SubmissionMode" AS ENUM ('MANUAL', 'TIMEOUT');

-- CreateEnum
CREATE TYPE "GradeModule" AS ENUM ('OFFICE', 'VERIFICATION', 'CODING', 'SAFETY');

-- CreateTable
CREATE TABLE "Question" (
    "id" TEXT NOT NULL,
    "section" "Section" NOT NULL,
    "type" "QuestionType" NOT NULL,
    "title" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "context" TEXT,
    "options" TEXT,
    "correctAnswer" TEXT,
    "score" DOUBLE PRECISION NOT NULL,
    "rubric" TEXT,
    "order" INTEGER NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Question_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Candidate" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "position" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "aiTools" TEXT NOT NULL,
    "aiExperience" TEXT NOT NULL,
    "usedCodingAI" BOOLEAN NOT NULL,
    "declaration" BOOLEAN NOT NULL,
    "continuousConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "examCode" TEXT NOT NULL,
    "examVersion" TEXT NOT NULL DEFAULT 'v1',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "submittedAt" TIMESTAMP(3),
    "submissionMode" "SubmissionMode",
    "lastActiveAt" TIMESTAMP(3),
    "invalidatedAt" TIMESTAMP(3),
    "status" "AttemptStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "objectiveScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "subjectiveScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "abilityLevel" TEXT,
    "abilityTags" TEXT NOT NULL DEFAULT '[]',

    CONSTRAINT "Candidate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Answer" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "score" DOUBLE PRECISION,
    "savedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Answer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Upload" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "storedName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Upload_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Grade" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "module" "GradeModule" NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "breakdown" TEXT NOT NULL DEFAULT '{}',
    "comment" TEXT NOT NULL DEFAULT '',
    "riskTags" TEXT NOT NULL DEFAULT '[]',
    "reviewNotes" TEXT NOT NULL DEFAULT '',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Grade_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Question_enabled_order_idx" ON "Question"("enabled", "order");

-- CreateIndex
CREATE INDEX "Candidate_status_submittedAt_idx" ON "Candidate"("status", "submittedAt");

-- CreateIndex
CREATE INDEX "Candidate_status_expiresAt_idx" ON "Candidate"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "Candidate_position_idx" ON "Candidate"("position");

-- CreateIndex
CREATE UNIQUE INDEX "Candidate_examCode_identifier_key" ON "Candidate"("examCode", "identifier");

-- CreateIndex
CREATE INDEX "Answer_candidateId_idx" ON "Answer"("candidateId");

-- CreateIndex
CREATE UNIQUE INDEX "Answer_candidateId_questionId_key" ON "Answer"("candidateId", "questionId");

-- CreateIndex
CREATE INDEX "Upload_candidateId_idx" ON "Upload"("candidateId");

-- CreateIndex
CREATE UNIQUE INDEX "Grade_candidateId_module_key" ON "Grade"("candidateId", "module");

-- AddForeignKey
ALTER TABLE "Answer" ADD CONSTRAINT "Answer_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Answer" ADD CONSTRAINT "Answer_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Upload" ADD CONSTRAINT "Upload_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Grade" ADD CONSTRAINT "Grade_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
