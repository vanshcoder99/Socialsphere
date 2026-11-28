export const actionLabels = {
    DISMISS: "Dismissed report",
    WARN: "Warning",
    HIDE_POST: "Post removed from public view",
    RESTORE_POST: "Post restored",
    SUSPEND_TEMPORARY: "Temporary suspension",
    SUSPEND_PERMANENT: "Permanent suspension",
    RESTORE_ACCOUNT: "Account restored",
    REPORT_REVIEW_STARTED: "Report review started",
    APPEAL_UPHELD: "Original decision upheld",
    APPEAL_REDUCED: "Penalty reduced on appeal",
    APPEAL_CORRECTED: "Appeal decision reason corrected",
    REPLACE_SUSPENSION_WITH_WARNING: "Suspension revoked and warning issued",
};
export type ModerationAction = keyof typeof actionLabels;
export const isWarningAction = (type: ModerationAction) => type === "WARN" || type === "REPLACE_SUSPENSION_WITH_WARNING";
export type ModerationHistoryItem = { id: string; type: ModerationAction; reason: string; createdAt: string };

export const decisionLabels = {
    UPHOLD: "Original decision upheld",
    REDUCE_PENALTY: "Penalty reduced",
    RESTORE_ACCOUNT: "Account restored",
    RESTORE_POST: "Post restored",
    REPLACE_WITH_WARNING: "Suspension replaced with a warning",
};
export type AppealDecision = keyof typeof decisionLabels;

export type AppealStatus = {
    id: string;
    createdAt: string;
    decision: AppealDecision | null;
    decisionReason: string | null;
    decidedAt: string | null;
};
