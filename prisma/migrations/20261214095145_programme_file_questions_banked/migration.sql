-- AlterTable
ALTER TABLE "programme_file" ADD COLUMN     "questionsBankedAt" TIMESTAMP(3);

-- Days whose practice questions were already collected (the activity log says so) are not collected again.
UPDATE "programme_file" f SET "questionsBankedAt" = CURRENT_TIMESTAMP
FROM "programme_day" d, "activity_log" a
WHERE f."dayId" = d."id" AND f."appUserId" IS NULL
  AND a."action" = 'smart_topic.bank_read' AND a."subjectId" = d."programmeId"
  AND a."summary" LIKE '%practice questions from the day ' || d."dayNumber" || ' notes%';
