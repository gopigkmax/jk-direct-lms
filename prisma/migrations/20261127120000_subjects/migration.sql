-- CreateTable
CREATE TABLE "subject_note" (
    "id" TEXT NOT NULL,
    "subjectKey" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT,
    "storageKey" TEXT,
    "filename" TEXT,
    "contentType" TEXT,
    "bytes" INTEGER,
    "pageCount" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subject_note_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subject_quiz" (
    "id" TEXT NOT NULL,
    "subjectKey" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subject_quiz_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subject_quiz_question" (
    "id" TEXT NOT NULL,
    "quizId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "text" TEXT NOT NULL,
    "options" TEXT[],
    "correctIndex" INTEGER NOT NULL,
    "explanation" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subject_quiz_question_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subject_quiz_attempt" (
    "id" TEXT NOT NULL,
    "quizId" TEXT NOT NULL,
    "appUserId" TEXT NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "total" INTEGER NOT NULL,
    "correct" INTEGER NOT NULL,
    "wrong" INTEGER NOT NULL,
    "answers" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subject_quiz_attempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "subject_note_storageKey_key" ON "subject_note"("storageKey");

-- CreateIndex
CREATE INDEX "subject_note_subjectKey_createdAt_idx" ON "subject_note"("subjectKey", "createdAt");

-- CreateIndex
CREATE INDEX "subject_quiz_subjectKey_idx" ON "subject_quiz"("subjectKey");

-- CreateIndex
CREATE INDEX "subject_quiz_question_quizId_position_idx" ON "subject_quiz_question"("quizId", "position");

-- CreateIndex
CREATE INDEX "subject_quiz_attempt_quizId_appUserId_idx" ON "subject_quiz_attempt"("quizId", "appUserId");

-- CreateIndex
CREATE INDEX "subject_quiz_attempt_appUserId_idx" ON "subject_quiz_attempt"("appUserId");

-- AddForeignKey
ALTER TABLE "subject_quiz_question" ADD CONSTRAINT "subject_quiz_question_quizId_fkey" FOREIGN KEY ("quizId") REFERENCES "subject_quiz"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subject_quiz_attempt" ADD CONSTRAINT "subject_quiz_attempt_quizId_fkey" FOREIGN KEY ("quizId") REFERENCES "subject_quiz"("id") ON DELETE CASCADE ON UPDATE CASCADE;

