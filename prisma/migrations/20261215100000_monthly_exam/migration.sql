-- CreateTable
CREATE TABLE "monthly_exam" (
    "id" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "opensOn" TEXT NOT NULL,
    "closesOn" TEXT NOT NULL,
    "durationMinutes" INTEGER NOT NULL DEFAULT 30,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "monthly_exam_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "monthly_exam_material" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "monthly_exam_material_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "monthly_exam_question" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "text" TEXT NOT NULL,
    "options" TEXT[],
    "correctIndex" INTEGER NOT NULL,
    "explanation" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "monthly_exam_question_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "monthly_exam_start" (
    "examId" TEXT NOT NULL,
    "appUserId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "monthly_exam_start_pkey" PRIMARY KEY ("examId","appUserId")
);

-- CreateTable
CREATE TABLE "monthly_exam_attempt" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "appUserId" TEXT NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "total" INTEGER NOT NULL,
    "correct" INTEGER NOT NULL,
    "wrong" INTEGER NOT NULL,
    "answers" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "monthly_exam_attempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "monthly_exam_month_key" ON "monthly_exam"("month");

-- CreateIndex
CREATE UNIQUE INDEX "monthly_exam_material_storageKey_key" ON "monthly_exam_material"("storageKey");

-- CreateIndex
CREATE INDEX "monthly_exam_material_examId_idx" ON "monthly_exam_material"("examId");

-- CreateIndex
CREATE INDEX "monthly_exam_question_examId_position_idx" ON "monthly_exam_question"("examId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "monthly_exam_attempt_examId_appUserId_key" ON "monthly_exam_attempt"("examId", "appUserId");

-- AddForeignKey
ALTER TABLE "monthly_exam_material" ADD CONSTRAINT "monthly_exam_material_examId_fkey" FOREIGN KEY ("examId") REFERENCES "monthly_exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "monthly_exam_question" ADD CONSTRAINT "monthly_exam_question_examId_fkey" FOREIGN KEY ("examId") REFERENCES "monthly_exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "monthly_exam_start" ADD CONSTRAINT "monthly_exam_start_examId_fkey" FOREIGN KEY ("examId") REFERENCES "monthly_exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "monthly_exam_attempt" ADD CONSTRAINT "monthly_exam_attempt_examId_fkey" FOREIGN KEY ("examId") REFERENCES "monthly_exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

