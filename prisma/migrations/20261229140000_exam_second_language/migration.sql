-- The weekly and monthly exams' questions in Malayalam, beside the English. Additive.
ALTER TABLE "task_question" ADD COLUMN "textMl" TEXT,
ADD COLUMN "optionsMl" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "explanationMl" TEXT,
ADD COLUMN "mlNote" TEXT;

ALTER TABLE "monthly_exam_question" ADD COLUMN "textMl" TEXT,
ADD COLUMN "optionsMl" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "explanationMl" TEXT,
ADD COLUMN "mlNote" TEXT;
