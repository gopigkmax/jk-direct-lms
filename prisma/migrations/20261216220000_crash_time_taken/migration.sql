-- AlterTable
ALTER TABLE "crash_question" ADD COLUMN     "checkAnswer" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "crash_attempt" ADD COLUMN     "secondsTaken" INTEGER;

