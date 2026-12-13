-- A day's notes come in English and Malayalam; files already uploaded are filed as English.
ALTER TABLE "programme_file" ADD COLUMN "language" TEXT NOT NULL DEFAULT 'en';
