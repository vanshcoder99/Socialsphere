CREATE TYPE "ReportAnalysisState" AS ENUM ('QUEUED', 'PROCESSING', 'READY', 'UNAVAILABLE');

ALTER TABLE "Report"
ADD COLUMN "analysisState" "ReportAnalysisState" NOT NULL DEFAULT 'QUEUED',
ADD COLUMN "analysisClaimedAt" TIMESTAMP(3),
ADD COLUMN "aiAnalysis" JSONB;

CREATE INDEX "Report_type_targetId_createdAt_idx" ON "Report"("type", "targetId", "createdAt");
CREATE INDEX "Report_analysisState_analysisClaimedAt_createdAt_idx"
ON "Report"("analysisState", "analysisClaimedAt", "createdAt");
