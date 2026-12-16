-- AlterTable
ALTER TABLE "crash_topic" ADD COLUMN     "questionLimit" INTEGER;

-- AlterTable
ALTER TABLE "crash_question" ADD COLUMN     "sourceFile" TEXT;

