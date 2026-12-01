-- CreateTable
CREATE TABLE "role" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "permissionKeys" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "role_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "role_key_key" ON "role"("key");

-- Seed the two reserved system roles.
--   super_admin — the implicit all-permissions break-glass floor. Its
--                 permissionKeys are ignored by code (it always has everything);
--                 locked (cannot be edited or deleted).
--   member      — the role a newly-added person starts with. Starts with NO
--                 permissions (deny-by-default); its permissions are editable in
--                 /admin so a client can set the baseline everyone gets.
INSERT INTO "role" ("id", "key", "name", "description", "isSystem", "updatedAt")
VALUES
  ('role_sys_super_admin', 'super_admin', 'Super admin',
   'Full access to everything, including managing people and roles. Cannot be edited or deleted.',
   true, CURRENT_TIMESTAMP),
  ('role_sys_member', 'member', 'Member',
   'The role every newly-added person starts with. It has no permissions until you grant some — edit it to set the baseline everyone gets.',
   true, CURRENT_TIMESTAMP);
