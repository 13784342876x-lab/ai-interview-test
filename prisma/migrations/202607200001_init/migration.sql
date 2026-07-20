CREATE TABLE "Question" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "section" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "context" TEXT,
    "options" TEXT,
    "correctAnswer" TEXT,
    "score" REAL NOT NULL,
    "rubric" TEXT,
    "order" INTEGER NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
CREATE TABLE "Candidate" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "position" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "aiTools" TEXT NOT NULL,
    "aiExperience" TEXT NOT NULL,
    "usedCodingAI" BOOLEAN NOT NULL,
    "declaration" BOOLEAN NOT NULL,
    "examCode" TEXT NOT NULL,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" DATETIME NOT NULL,
    "submittedAt" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'IN_PROGRESS',
    "objectiveScore" REAL NOT NULL DEFAULT 0,
    "subjectiveScore" REAL NOT NULL DEFAULT 0,
    "totalScore" REAL NOT NULL DEFAULT 0,
    "abilityLevel" TEXT,
    "abilityTags" TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE "Answer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "candidateId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "score" REAL,
    "savedAt" DATETIME NOT NULL,
    CONSTRAINT "Answer_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Answer_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "Upload" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "candidateId" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "storedName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Upload_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "Grade" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "candidateId" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    "score" REAL NOT NULL,
    "comment" TEXT NOT NULL DEFAULT '',
    "riskTags" TEXT NOT NULL DEFAULT '[]',
    "reviewNotes" TEXT NOT NULL DEFAULT '',
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Grade_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "Question_enabled_order_idx" ON "Question"("enabled", "order");
CREATE INDEX "Candidate_status_submittedAt_idx" ON "Candidate"("status", "submittedAt");
CREATE INDEX "Candidate_position_idx" ON "Candidate"("position");
CREATE UNIQUE INDEX "Candidate_examCode_identifier_key" ON "Candidate"("examCode", "identifier");
CREATE INDEX "Answer_candidateId_idx" ON "Answer"("candidateId");
CREATE UNIQUE INDEX "Answer_candidateId_questionId_key" ON "Answer"("candidateId", "questionId");
CREATE INDEX "Upload_candidateId_idx" ON "Upload"("candidateId");
CREATE UNIQUE INDEX "Grade_candidateId_module_key" ON "Grade"("candidateId", "module");
