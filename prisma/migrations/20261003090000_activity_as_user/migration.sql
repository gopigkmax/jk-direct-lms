-- "Arjun, acting as Seena": who a super admin was viewing the app as when they did something.
ALTER TABLE "activity_log" ADD COLUMN "asUserId" TEXT;
