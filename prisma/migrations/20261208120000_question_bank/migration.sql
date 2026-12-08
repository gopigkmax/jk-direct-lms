-- CreateTable
CREATE TABLE "topic_question" (
    "id" TEXT NOT NULL,
    "programmeId" TEXT NOT NULL,
    "dayNumber" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "options" TEXT[],
    "correctIndex" INTEGER NOT NULL,
    "explanation" TEXT,
    "use" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "topic_question_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_start" (
    "examId" TEXT NOT NULL,
    "enrolmentId" TEXT NOT NULL,
    "activeSeconds" INTEGER NOT NULL DEFAULT 0,
    "lastTickAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exam_start_pkey" PRIMARY KEY ("examId","enrolmentId")
);

-- CreateIndex
CREATE INDEX "topic_question_programmeId_dayNumber_idx" ON "topic_question"("programmeId", "dayNumber");

-- AddForeignKey
ALTER TABLE "topic_question" ADD CONSTRAINT "topic_question_programmeId_fkey" FOREIGN KEY ("programmeId") REFERENCES "programme"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_start" ADD CONSTRAINT "exam_start_examId_fkey" FOREIGN KEY ("examId") REFERENCES "programme_exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_start" ADD CONSTRAINT "exam_start_enrolmentId_fkey" FOREIGN KEY ("enrolmentId") REFERENCES "enrolment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

