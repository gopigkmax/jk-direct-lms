-- Students open previous year papers from Home's exam box, so the student role may see them.
UPDATE "role"
SET "permissionKeys" = array_append("permissionKeys", 'exam-paper:view')
WHERE "key" = 'student' AND NOT ('exam-paper:view' = ANY("permissionKeys"));
