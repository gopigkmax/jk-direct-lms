-- CreateTable
CREATE TABLE "programme" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "targetExam" TEXT,
    "description" TEXT,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "programme_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "programme_day" (
    "id" TEXT NOT NULL,
    "programmeId" TEXT NOT NULL,
    "dayNumber" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "titleMl" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "programme_day_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "programme_file" (
    "id" TEXT NOT NULL,
    "dayId" TEXT NOT NULL,
    "appUserId" TEXT,
    "storageKey" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "programme_file_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "programme_exam" (
    "id" TEXT NOT NULL,
    "programmeId" TEXT NOT NULL,
    "dayNumber" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "programme_exam_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "programme_question" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "text" TEXT NOT NULL,
    "options" TEXT[],
    "correctIndex" INTEGER NOT NULL,
    "explanation" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "programme_question_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enrolment" (
    "id" TEXT NOT NULL,
    "programmeId" TEXT NOT NULL,
    "appUserId" TEXT NOT NULL,
    "startsOn" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "enrolment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "day_read" (
    "enrolmentId" TEXT NOT NULL,
    "dayNumber" INTEGER NOT NULL,
    "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "day_read_pkey" PRIMARY KEY ("enrolmentId","dayNumber")
);

-- CreateTable
CREATE TABLE "exam_attempt" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "enrolmentId" TEXT NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "total" INTEGER NOT NULL,
    "correct" INTEGER NOT NULL,
    "wrong" INTEGER NOT NULL,
    "answers" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exam_attempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "programme_day_programmeId_dayNumber_key" ON "programme_day"("programmeId", "dayNumber");

-- CreateIndex
CREATE UNIQUE INDEX "programme_file_storageKey_key" ON "programme_file"("storageKey");

-- CreateIndex
CREATE INDEX "programme_file_dayId_appUserId_idx" ON "programme_file"("dayId", "appUserId");

-- CreateIndex
CREATE UNIQUE INDEX "programme_exam_programmeId_dayNumber_key" ON "programme_exam"("programmeId", "dayNumber");

-- CreateIndex
CREATE INDEX "programme_question_examId_position_idx" ON "programme_question"("examId", "position");

-- CreateIndex
CREATE INDEX "enrolment_appUserId_idx" ON "enrolment"("appUserId");

-- CreateIndex
CREATE UNIQUE INDEX "enrolment_programmeId_appUserId_key" ON "enrolment"("programmeId", "appUserId");

-- CreateIndex
CREATE UNIQUE INDEX "exam_attempt_examId_enrolmentId_key" ON "exam_attempt"("examId", "enrolmentId");

-- AddForeignKey
ALTER TABLE "programme_day" ADD CONSTRAINT "programme_day_programmeId_fkey" FOREIGN KEY ("programmeId") REFERENCES "programme"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "programme_file" ADD CONSTRAINT "programme_file_dayId_fkey" FOREIGN KEY ("dayId") REFERENCES "programme_day"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "programme_exam" ADD CONSTRAINT "programme_exam_programmeId_fkey" FOREIGN KEY ("programmeId") REFERENCES "programme"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "programme_question" ADD CONSTRAINT "programme_question_examId_fkey" FOREIGN KEY ("examId") REFERENCES "programme_exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrolment" ADD CONSTRAINT "enrolment_programmeId_fkey" FOREIGN KEY ("programmeId") REFERENCES "programme"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "day_read" ADD CONSTRAINT "day_read_enrolmentId_fkey" FOREIGN KEY ("enrolmentId") REFERENCES "enrolment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_attempt" ADD CONSTRAINT "exam_attempt_examId_fkey" FOREIGN KEY ("examId") REFERENCES "programme_exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_attempt" ADD CONSTRAINT "exam_attempt_enrolmentId_fkey" FOREIGN KEY ("enrolmentId") REFERENCES "enrolment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

