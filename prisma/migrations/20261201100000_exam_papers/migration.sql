-- CreateTable
CREATE TABLE "psc_exam" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "psc_exam_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_paper" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "storageKey" TEXT,
    "filename" TEXT,
    "contentType" TEXT,
    "bytes" INTEGER,
    "source" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exam_paper_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_paper_question" (
    "id" TEXT NOT NULL,
    "paperId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "text" TEXT NOT NULL,
    "options" TEXT[],
    "correctIndex" INTEGER NOT NULL,
    "explanation" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exam_paper_question_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_paper_attempt" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "paperId" TEXT,
    "appUserId" TEXT NOT NULL,
    "questionIds" TEXT[],
    "score" DOUBLE PRECISION NOT NULL,
    "total" INTEGER NOT NULL,
    "correct" INTEGER NOT NULL,
    "wrong" INTEGER NOT NULL,
    "answers" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exam_paper_attempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "psc_exam_key_key" ON "psc_exam"("key");

-- CreateIndex
CREATE UNIQUE INDEX "exam_paper_storageKey_key" ON "exam_paper"("storageKey");

-- CreateIndex
CREATE INDEX "exam_paper_examId_year_idx" ON "exam_paper"("examId", "year");

-- CreateIndex
CREATE INDEX "exam_paper_question_paperId_position_idx" ON "exam_paper_question"("paperId", "position");

-- CreateIndex
CREATE INDEX "exam_paper_attempt_examId_appUserId_idx" ON "exam_paper_attempt"("examId", "appUserId");

-- CreateIndex
CREATE INDEX "exam_paper_attempt_appUserId_idx" ON "exam_paper_attempt"("appUserId");

-- AddForeignKey
ALTER TABLE "exam_paper" ADD CONSTRAINT "exam_paper_examId_fkey" FOREIGN KEY ("examId") REFERENCES "psc_exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_paper_question" ADD CONSTRAINT "exam_paper_question_paperId_fkey" FOREIGN KEY ("paperId") REFERENCES "exam_paper"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_paper_attempt" ADD CONSTRAINT "exam_paper_attempt_examId_fkey" FOREIGN KEY ("examId") REFERENCES "psc_exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Data: every role that can see Subjects can also see previous year papers
-- (roles are data; without this the new page would be hidden from students).
UPDATE "role"
SET "permissionKeys" = array_append("permissionKeys", 'exam-paper:view')
WHERE 'subject:view' = ANY("permissionKeys") AND NOT ('exam-paper:view' = ANY("permissionKeys"));
