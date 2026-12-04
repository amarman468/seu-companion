-- Keep published announcements if their author account is deleted.
ALTER TABLE "Announcement" DROP CONSTRAINT "Announcement_adminId_fkey";
ALTER TABLE "Announcement" ALTER COLUMN "adminId" DROP NOT NULL;
ALTER TABLE "Announcement"
  ADD CONSTRAINT "Announcement_adminId_fkey"
  FOREIGN KEY ("adminId") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
