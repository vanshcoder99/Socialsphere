ALTER TYPE "ModerationType" ADD VALUE 'REPORT_REVIEW_STARTED';
ALTER TYPE "ModerationType" ADD VALUE 'APPEAL_UPHELD';
ALTER TYPE "ModerationType" ADD VALUE 'APPEAL_REDUCED';

CREATE TYPE "AppealDecision" AS ENUM ('UPHOLD', 'REDUCE_PENALTY', 'RESTORE_ACCOUNT', 'RESTORE_POST');

CREATE TABLE "Appeal" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "actionId" TEXT NOT NULL REFERENCES "ModerationAction"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "explanation" TEXT NOT NULL,
    "supportingInfo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decision" "AppealDecision",
    "decisionReason" TEXT,
    "decidedAt" TIMESTAMP(3),
    "reviewerId" TEXT REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Appeal_decision_fields_check" CHECK (
        ("decision" IS NULL AND "decisionReason" IS NULL AND "decidedAt" IS NULL AND "reviewerId" IS NULL)
        OR ("decision" IS NOT NULL AND "decisionReason" IS NOT NULL AND "decidedAt" IS NOT NULL AND "reviewerId" IS NOT NULL)
    )
);

CREATE UNIQUE INDEX "Appeal_actionId_key" ON "Appeal"("actionId");
CREATE INDEX "Appeal_decision_createdAt_idx" ON "Appeal"("decision", "createdAt");

ALTER TABLE "ModerationAction" ADD COLUMN "appealId" TEXT
REFERENCES "Appeal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "ModerationAction_appealId_key" ON "ModerationAction"("appealId");
CREATE INDEX "ModerationAction_createdAt_id_idx" ON "ModerationAction"("createdAt", "id");
