-- One monthly exam per subject (it was current affairs only), hidden from students until staff open it.
-- The exams that exist are current affairs ones students can already see.
ALTER TABLE "monthly_exam" ADD COLUMN "subject" TEXT NOT NULL DEFAULT 'current_affairs',
ADD COLUMN "published" BOOLEAN NOT NULL DEFAULT true;

-- DropIndex
DROP INDEX "monthly_exam_month_key";

-- CreateIndex
CREATE UNIQUE INDEX "monthly_exam_month_subject_key" ON "monthly_exam"("month", "subject");
