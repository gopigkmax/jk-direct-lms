-- AlterTable
ALTER TABLE "programme_day" ADD COLUMN     "aiGeneratedAt" TIMESTAMP(3),
ADD COLUMN     "keyFacts" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "programme_file" ADD COLUMN     "pageCount" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "day_question" (
    "id" TEXT NOT NULL,
    "dayId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "text" TEXT NOT NULL,
    "options" TEXT[],
    "correctIndex" INTEGER NOT NULL,
    "explanation" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "day_question_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "day_check" (
    "enrolmentId" TEXT NOT NULL,
    "dayNumber" INTEGER NOT NULL,
    "score" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "passed" BOOLEAN NOT NULL DEFAULT false,
    "passedOn" TEXT,
    "missedQuestionIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "day_check_pkey" PRIMARY KEY ("enrolmentId","dayNumber")
);

-- CreateIndex
CREATE INDEX "day_question_dayId_position_idx" ON "day_question"("dayId", "position");

-- AddForeignKey
ALTER TABLE "day_question" ADD CONSTRAINT "day_question_dayId_fkey" FOREIGN KEY ("dayId") REFERENCES "programme_day"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "day_check" ADD CONSTRAINT "day_check_enrolmentId_fkey" FOREIGN KEY ("enrolmentId") REFERENCES "enrolment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

