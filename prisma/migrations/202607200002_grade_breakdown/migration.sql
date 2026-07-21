-- Preserve all existing Grade rows while adding criterion-level score storage.
ALTER TABLE "Grade" ADD COLUMN "breakdown" TEXT NOT NULL DEFAULT '{}';
