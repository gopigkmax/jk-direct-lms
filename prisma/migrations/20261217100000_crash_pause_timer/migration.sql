-- AlterTable
ALTER TABLE "crash_start" ADD COLUMN "activeSeconds" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "lastTickAt" TIMESTAMP(3);
