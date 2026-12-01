-- AlterTable
ALTER TABLE "day_check" ADD COLUMN     "studySeconds" INTEGER;

-- CreateTable
CREATE TABLE "day_start" (
    "enrolmentId" TEXT NOT NULL,
    "dayNumber" INTEGER NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "day_start_pkey" PRIMARY KEY ("enrolmentId","dayNumber")
);

-- AddForeignKey
ALTER TABLE "day_start" ADD CONSTRAINT "day_start_enrolmentId_fkey" FOREIGN KEY ("enrolmentId") REFERENCES "enrolment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

