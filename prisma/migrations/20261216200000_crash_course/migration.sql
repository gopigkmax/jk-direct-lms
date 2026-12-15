-- CreateTable
CREATE TABLE "crash_course" (
    "id" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "heading" TEXT NOT NULL,
    "subtitle" TEXT,
    "examOn" TEXT,
    "clearedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "crash_course_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crash_topic" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "durationMinutes" INTEGER NOT NULL DEFAULT 20,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "crash_topic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crash_question" (
    "id" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "text" TEXT NOT NULL,
    "options" TEXT[],
    "correctIndex" INTEGER NOT NULL,
    "explanation" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "crash_question_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crash_start" (
    "topicId" TEXT NOT NULL,
    "appUserId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "crash_start_pkey" PRIMARY KEY ("topicId","appUserId")
);

-- CreateTable
CREATE TABLE "crash_attempt" (
    "id" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,
    "appUserId" TEXT NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "total" INTEGER NOT NULL,
    "correct" INTEGER NOT NULL,
    "wrong" INTEGER NOT NULL,
    "answers" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "crash_attempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "crash_topic_courseId_position_idx" ON "crash_topic"("courseId", "position");

-- CreateIndex
CREATE INDEX "crash_question_topicId_position_idx" ON "crash_question"("topicId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "crash_attempt_topicId_appUserId_key" ON "crash_attempt"("topicId", "appUserId");

-- AddForeignKey
ALTER TABLE "crash_topic" ADD CONSTRAINT "crash_topic_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "crash_course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crash_question" ADD CONSTRAINT "crash_question_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "crash_topic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crash_start" ADD CONSTRAINT "crash_start_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "crash_topic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crash_attempt" ADD CONSTRAINT "crash_attempt_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "crash_topic"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- The one settings row: off until the director switches it on. The banner hides itself after the night of the exam.
INSERT INTO "crash_course" ("id", "enabled", "heading", "subtitle", "examOn", "updatedAt")
VALUES ('main', false, 'CBA Mains Exam', 'Company Board Assistant mains · topic-wise practice exams', '2026-12-19', CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;
