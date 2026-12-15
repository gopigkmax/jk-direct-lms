-- AlterTable
ALTER TABLE "exam_paper" ADD COLUMN     "durationMinutes" INTEGER,
ADD COLUMN     "keyFilename" TEXT,
ADD COLUMN     "keyStorageKey" TEXT,
ADD COLUMN     "pscCode" TEXT;

-- AlterTable
ALTER TABLE "exam_paper_question" ADD COLUMN     "deleted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "number" INTEGER;

-- CreateTable
CREATE TABLE "exam_paper_start" (
    "id" TEXT NOT NULL,
    "paperId" TEXT NOT NULL,
    "appUserId" TEXT NOT NULL,
    "durationMinutes" INTEGER NOT NULL,
    "questionIds" TEXT[],
    "answers" JSONB NOT NULL DEFAULT '[]',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exam_paper_start_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "exam_paper_start_paperId_appUserId_key" ON "exam_paper_start"("paperId", "appUserId");

-- CreateIndex
CREATE UNIQUE INDEX "exam_paper_pscCode_key" ON "exam_paper"("pscCode");

-- AddForeignKey
ALTER TABLE "exam_paper_start" ADD CONSTRAINT "exam_paper_start_paperId_fkey" FOREIGN KEY ("paperId") REFERENCES "exam_paper"("id") ON DELETE CASCADE ON UPDATE CASCADE;

