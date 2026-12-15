
-- A Staff role: runs the study side and sees the class, but cannot add people (that stays super-admin only).
-- Created only if no role with the key exists, so a Staff role already made by hand in /admin is left as it is.
INSERT INTO "role" ("id", "key", "name", "description", "permissionKeys", "isSystem", "updatedAt")
VALUES (
  'role_staff', 'staff', 'Staff',
  'Runs Smart Topics, tasks, subjects, previous papers, classes and home-screen updates, and sees the class and its students. Cannot add or remove people.',
  ARRAY['smart-topic:manage','task:manage','subject:manage','exam-paper:manage','course:manage','update:manage','progress:view-class','people:view'],
  false, CURRENT_TIMESTAMP
)
ON CONFLICT ("key") DO NOTHING;
