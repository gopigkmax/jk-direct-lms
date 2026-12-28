-- CreateTable
CREATE TABLE "advanced_settings" (
    "id" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "subtitle" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "advanced_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "advanced_topic" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "durationMinutes" INTEGER NOT NULL DEFAULT 20,
    "questionLimit" INTEGER,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "advanced_topic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "advanced_question" (
    "id" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "text" TEXT NOT NULL,
    "options" TEXT[],
    "correctIndex" INTEGER NOT NULL,
    "explanation" TEXT,
    "sourceFile" TEXT,
    "checkAnswer" BOOLEAN NOT NULL DEFAULT false,
    "textMl" TEXT,
    "optionsMl" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "explanationMl" TEXT,
    "mlNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "advanced_question_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "advanced_start" (
    "topicId" TEXT NOT NULL,
    "appUserId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "activeSeconds" INTEGER NOT NULL DEFAULT 0,
    "lastTickAt" TIMESTAMP(3),

    CONSTRAINT "advanced_start_pkey" PRIMARY KEY ("topicId","appUserId")
);

-- CreateTable
CREATE TABLE "advanced_attempt" (
    "id" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,
    "appUserId" TEXT NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "total" INTEGER NOT NULL,
    "correct" INTEGER NOT NULL,
    "wrong" INTEGER NOT NULL,
    "answers" JSONB NOT NULL,
    "secondsTaken" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "advanced_attempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "advanced_topic_position_idx" ON "advanced_topic"("position");

-- CreateIndex
CREATE INDEX "advanced_question_topicId_position_idx" ON "advanced_question"("topicId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "advanced_attempt_topicId_appUserId_key" ON "advanced_attempt"("topicId", "appUserId");

-- AddForeignKey
ALTER TABLE "advanced_question" ADD CONSTRAINT "advanced_question_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "advanced_topic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "advanced_start" ADD CONSTRAINT "advanced_start_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "advanced_topic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "advanced_attempt" ADD CONSTRAINT "advanced_attempt_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "advanced_topic"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- The one settings row. Permanent: on from the start, with no end date.
INSERT INTO "advanced_settings" ("id", "enabled", "subtitle", "updatedAt")
VALUES ('main', true, 'Topic-wise practice exams', CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;

-- Whoever sees Smart Topics or Tasks sees Advanced Topics too; whoever managed the crash course (task:manage) manages it.
UPDATE "role"
SET "permissionKeys" = array_append("permissionKeys", 'advanced-topic:manage')
WHERE 'task:manage' = ANY("permissionKeys") AND NOT ('advanced-topic:manage' = ANY("permissionKeys"));
UPDATE "role"
SET "permissionKeys" = array_append("permissionKeys", 'advanced-topic:view')
WHERE "permissionKeys" && ARRAY['smart-topic:view','smart-topic:manage','task:view']
  AND NOT ("permissionKeys" && ARRAY['advanced-topic:view','advanced-topic:manage']);
