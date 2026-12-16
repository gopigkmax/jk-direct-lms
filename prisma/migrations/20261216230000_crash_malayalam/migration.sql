-- AlterTable
ALTER TABLE "crash_question" ADD COLUMN     "explanationMl" TEXT,
ADD COLUMN     "mlNote" TEXT,
ADD COLUMN     "optionsMl" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "textMl" TEXT;

