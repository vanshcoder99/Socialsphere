ALTER TYPE "ModerationType" ADD VALUE 'APPEAL_CORRECTED';

ALTER TABLE "Appeal" ADD COLUMN "decisionVersion" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX "ModerationAction_appealId_createdAt_idx" ON "ModerationAction"("appealId", "createdAt");
DROP INDEX "ModerationAction_appealId_key";
