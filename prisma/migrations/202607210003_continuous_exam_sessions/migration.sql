-- Add continuous-exam lifecycle metadata without changing historical scores,
-- answers, grades, uploads, start times, deadlines, or submission times.
ALTER TABLE "Candidate" ADD COLUMN "continuousConfirmed" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Candidate" ADD COLUMN "submissionMode" TEXT;
ALTER TABLE "Candidate" ADD COLUMN "lastActiveAt" DATETIME;
ALTER TABLE "Candidate" ADD COLUMN "invalidatedAt" DATETIME;

CREATE INDEX "Candidate_status_expiresAt_idx" ON "Candidate"("status", "expiresAt");
