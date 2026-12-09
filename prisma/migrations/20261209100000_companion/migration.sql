-- CreateTable
CREATE TABLE "companion_message" (
    "id" TEXT NOT NULL,
    "appUserId" TEXT NOT NULL,
    "author" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'text',
    "body" TEXT NOT NULL,
    "data" JSONB,
    "usedAi" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "companion_message_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "companion_message_appUserId_createdAt_idx" ON "companion_message"("appUserId", "createdAt");

