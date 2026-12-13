-- AlterTable
ALTER TABLE "programme_question" ADD COLUMN     "explanationMl" TEXT,
ADD COLUMN     "mlApprovedFor" TEXT,
ADD COLUMN     "mlNote" TEXT,
ADD COLUMN     "optionsMl" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "textMl" TEXT;

-- AlterTable
ALTER TABLE "topic_question" ADD COLUMN     "explanationMl" TEXT,
ADD COLUMN     "mlApprovedFor" TEXT,
ADD COLUMN     "mlNote" TEXT,
ADD COLUMN     "optionsMl" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "pendingReview" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "textMl" TEXT,
ALTER COLUMN "dayNumber" DROP NOT NULL;

-- AlterTable
ALTER TABLE "day_question" ADD COLUMN     "explanationMl" TEXT,
ADD COLUMN     "mlApprovedFor" TEXT,
ADD COLUMN     "mlNote" TEXT,
ADD COLUMN     "optionsMl" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "textMl" TEXT;

