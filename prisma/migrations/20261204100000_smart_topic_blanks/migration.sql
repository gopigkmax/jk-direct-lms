-- AlterTable
ALTER TABLE "day_question" ADD COLUMN     "acceptedAnswers" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "answer" TEXT,
ALTER COLUMN "options" SET DEFAULT ARRAY[]::TEXT[],
ALTER COLUMN "correctIndex" SET DEFAULT 0;

-- AlterTable
ALTER TABLE "day_start" ADD COLUMN     "factsAckAt" TIMESTAMP(3);

