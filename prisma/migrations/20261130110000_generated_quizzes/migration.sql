-- AlterTable
ALTER TABLE "subject_quiz" ADD COLUMN     "generated" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'staff',
ADD COLUMN     "ownerId" TEXT,
ADD COLUMN     "sourceNoteId" TEXT;

-- CreateIndex
CREATE INDEX "subject_quiz_ownerId_createdAt_idx" ON "subject_quiz"("ownerId", "createdAt");

-- CreateIndex
CREATE INDEX "subject_quiz_sourceNoteId_idx" ON "subject_quiz"("sourceNoteId");

