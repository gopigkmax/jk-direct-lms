-- CreateTable
CREATE TABLE "task_week" (
    "id" TEXT NOT NULL,
    "startsOn" TEXT NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "task_week_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "weekly_task" (
    "id" TEXT NOT NULL,
    "weekId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "note" TEXT,
    "opensOn" TEXT NOT NULL,
    "dueOn" TEXT NOT NULL,
    "target" INTEGER,
    "durationMinutes" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "weekly_task_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_file" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "appUserId" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "pageCount" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_file_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_review" (
    "taskId" TEXT NOT NULL,
    "appUserId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "remark" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_review_pkey" PRIMARY KEY ("taskId","appUserId")
);

-- CreateTable
CREATE TABLE "task_question" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "text" TEXT NOT NULL,
    "options" TEXT[],
    "correctIndex" INTEGER NOT NULL,
    "explanation" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_question_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_exam_start" (
    "taskId" TEXT NOT NULL,
    "appUserId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_exam_start_pkey" PRIMARY KEY ("taskId","appUserId")
);

-- CreateTable
CREATE TABLE "task_attempt" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "appUserId" TEXT NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "total" INTEGER NOT NULL,
    "correct" INTEGER NOT NULL,
    "wrong" INTEGER NOT NULL,
    "answers" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_attempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "task_week_startsOn_key" ON "task_week"("startsOn");

-- CreateIndex
CREATE UNIQUE INDEX "weekly_task_weekId_kind_key" ON "weekly_task"("weekId", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "task_file_storageKey_key" ON "task_file"("storageKey");

-- CreateIndex
CREATE INDEX "task_file_taskId_appUserId_idx" ON "task_file"("taskId", "appUserId");

-- CreateIndex
CREATE INDEX "task_question_taskId_position_idx" ON "task_question"("taskId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "task_attempt_taskId_appUserId_key" ON "task_attempt"("taskId", "appUserId");

-- AddForeignKey
ALTER TABLE "weekly_task" ADD CONSTRAINT "weekly_task_weekId_fkey" FOREIGN KEY ("weekId") REFERENCES "task_week"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_file" ADD CONSTRAINT "task_file_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "weekly_task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_review" ADD CONSTRAINT "task_review_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "weekly_task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_question" ADD CONSTRAINT "task_question_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "weekly_task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_exam_start" ADD CONSTRAINT "task_exam_start_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "weekly_task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_attempt" ADD CONSTRAINT "task_attempt_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "weekly_task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

