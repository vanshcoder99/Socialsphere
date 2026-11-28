CREATE TYPE "ModerationType" AS ENUM ('DISMISS', 'WARN', 'HIDE_POST', 'RESTORE_POST', 'SUSPEND_TEMPORARY', 'SUSPEND_PERMANENT', 'RESTORE_ACCOUNT');

ALTER TABLE "User"
ADD COLUMN "sessionVersion" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "suspendedAt" TIMESTAMP(3),
ADD COLUMN "suspensionEndsAt" TIMESTAMP(3),
ADD COLUMN "suspensionReason" TEXT;

ALTER TABLE "Tweet" ADD COLUMN "hiddenAt" TIMESTAMP(3);
ALTER TABLE "Notification" ADD COLUMN "message" TEXT;
ALTER TYPE "NotificationType" ADD VALUE 'MODERATION';

CREATE TABLE "ModerationAction" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "type" "ModerationType" NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "adminId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "targetUserId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "postId" TEXT,
    "reportId" TEXT REFERENCES "Report"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    "previousStatus" TEXT,
    "newStatus" TEXT
);

CREATE INDEX "ModerationAction_targetUserId_createdAt_idx" ON "ModerationAction"("targetUserId", "createdAt");
CREATE INDEX "ModerationAction_reportId_createdAt_idx" ON "ModerationAction"("reportId", "createdAt");
