-- CreateTable
CREATE TABLE "exam_paper_import_skip" (
    "pscCode" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "failedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exam_paper_import_skip_pkey" PRIMARY KEY ("pscCode")
);

