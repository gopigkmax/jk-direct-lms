-- Notes uploaded before files carried a language were all filed as English. Where the file's own name says it is
-- the Malayalam set, file it as that. Data only; students' own uploads are left alone.
UPDATE "programme_file"
SET "language" = 'ml'
WHERE "appUserId" IS NULL
  AND "language" = 'en'
  AND ("filename" ILIKE '%malayalam%' OR "filename" LIKE '%മലയാളം%')
  AND "filename" NOT ILIKE '%english%';
