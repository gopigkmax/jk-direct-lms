-- AlterTable
ALTER TABLE "news_item" ADD COLUMN     "source" TEXT,
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'published';

-- CreateTable
CREATE TABLE "news_seen" (
    "url" TEXT NOT NULL,
    "seenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "news_seen_pkey" PRIMARY KEY ("url")
);

-- CreateTable
CREATE TABLE "news_source" (
    "id" TEXT NOT NULL,
    "checkedAt" TIMESTAMP(3),
    "found" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,

    CONSTRAINT "news_source_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "news_item_status_kind_idx" ON "news_item"("status", "kind");

