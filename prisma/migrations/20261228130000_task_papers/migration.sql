-- AlterTable
ALTER TABLE "task_question" ADD COLUMN     "paperId" TEXT;

-- CreateTable
CREATE TABLE "task_paper" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_paper_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "task_paper_taskId_idx" ON "task_paper"("taskId");

-- CreateIndex
CREATE INDEX "task_question_paperId_idx" ON "task_question"("paperId");

-- AddForeignKey
ALTER TABLE "task_question" ADD CONSTRAINT "task_question_paperId_fkey" FOREIGN KEY ("paperId") REFERENCES "task_paper"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_paper" ADD CONSTRAINT "task_paper_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "weekly_task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

