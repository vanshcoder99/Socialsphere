import type { RequestHandler, Response } from "express";
import { prisma } from "../index.js";
import { AppealDecision, Prisma } from "../generated/prisma/client.js";
import type { ModerationType } from "../generated/prisma/client.js";
import type { AuthenticatedRequest } from "../middleware/auth.middleware.js";
import { accountStatusSelect, accountSuspension } from "../lib/account-status.js";
import {
    actionSelect, appealableActions, changePostVisibility, createModerationNotice, dayMs, isModerationId,
    lockModerationTarget, ModerationError, newestActions, restoreAccount, suspensionDays, warningActions,
} from "../lib/moderation.js";
import { emitNotificationToUser } from "../socket.js";

const pageSize = 20;
const newestAppeals = [{ createdAt: "desc" }, { id: "desc" }] satisfies Prisma.AppealOrderByWithRelationInput[];
const suspensionActions: ModerationType[] = ["SUSPEND_TEMPORARY", "SUSPEND_PERMANENT", "RESTORE_ACCOUNT", "REPLACE_SUSPENSION_WITH_WARNING"];
const isSuspensionAction = (type: ModerationType) => type === "SUSPEND_TEMPORARY" || type === "SUSPEND_PERMANENT";
const suspensionHistoryFilter = {
    OR: [
        { type: { in: suspensionActions } },
        { type: "APPEAL_REDUCED", newStatus: { in: ["ACTIVE", "TEMPORARY"] } },
    ],
} satisfies Prisma.ModerationActionWhereInput;
const decisionSelect = { id: true, decision: true, decisionReason: true, createdAt: true, decidedAt: true } satisfies Prisma.AppealSelect;
const appealedActionSelect = {
    id: true, type: true, reason: true, createdAt: true, postId: true, appeal: { select: decisionSelect },
} satisfies Prisma.ModerationActionSelect;

function pageNumber(value: unknown) {
    if (value === undefined) return 1;
    return typeof value === "string" && /^[1-9][0-9]{0,4}$/.test(value) ? Number(value) : null;
}

export const listOwnedAppeals = async (req: AuthenticatedRequest, res: Response) => {
    res.set("Cache-Control", "no-store");
    const page = pageNumber(req.query.page);
    if (!page) return res.status(400).json({ error: "Invalid page." });
    const where = { targetUserId: req.user!.userId, type: { in: appealableActions } };
    const [actions, total] = await Promise.all([
        prisma.moderationAction.findMany({ where, select: appealedActionSelect, orderBy: newestActions, skip: (page - 1) * pageSize, take: pageSize }),
        prisma.moderationAction.count({ where }),
    ]);
    return res.json({ actions, total, page, pageSize });
};

export const submitAppeal = async (req: AuthenticatedRequest, res: Response) => {
    res.set("Cache-Control", "no-store");
    const { actionId, explanation, supportingInfo } = req.body ?? {};
    const text = typeof explanation === "string" ? explanation.trim() : "";
    if (!isModerationId(actionId) || !text || text.length > 2000 ||
        (supportingInfo !== undefined && (typeof supportingInfo !== "string" || supportingInfo.length > 2000))) {
        return res.status(400).json({ error: "Choose an eligible action and enter an explanation of up to 2,000 characters. Supporting information is optional." });
    }
    const action = await prisma.moderationAction.findFirst({
        where: { id: actionId, targetUserId: req.user!.userId, type: { in: appealableActions } },
        select: { id: true },
    });
    if (!action) return res.status(404).json({ error: "Appealable action not found." });

    try {
        const appeal = await prisma.appeal.create({
            data: { actionId: action.id, explanation: text, supportingInfo: supportingInfo?.trim() || null },
            select: decisionSelect,
        });
        return res.status(201).json({ appeal });
    } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
        return res.status(409).json({ error: "An appeal already exists for this moderation action." });
    }
};

export const listAdminAppeals: RequestHandler = async (req, res) => {
    const page = pageNumber(req.query.page);
    const status = req.query.status ?? "pending";
    if (!page || (status !== "pending" && status !== "decided" && status !== "all")) {
        res.status(400).json({ error: "Invalid appeal filter or page." }); return;
    }
    const where = { ...(status === "pending" ? { decision: null } : status === "decided" ? { decision: { not: null } } : {}) };
    const [appeals, total] = await Promise.all([
        prisma.appeal.findMany({
            where, orderBy: newestAppeals, skip: (page - 1) * pageSize, take: pageSize,
            select: {
                ...decisionSelect,
                action: { select: { type: true, targetUser: { select: { username: true } } } },
            },
        }),
        prisma.appeal.count({ where }),
    ]);
    res.json({ appeals, total, page, pageSize });
};

export const getAdminAppeal: RequestHandler<{ appealId: string }> = async (req, res) => {
    const appeal = await prisma.appeal.findUnique({
        where: { id: req.params.appealId },
        select: {
            ...decisionSelect, explanation: true, supportingInfo: true, decisionVersion: true,
            reviewer: { select: { username: true } },
            decisions: {
                orderBy: newestActions,
                select: { id: true, type: true, reason: true, createdAt: true, admin: { select: { username: true } } },
            },
            action: {
                select: {
                    ...actionSelect, targetUserId: true,
                    targetUser: { select: { username: true, ...accountStatusSelect } },
                    admin: { select: { username: true } },
                    report: {
                        select: {
                            id: true, type: true, reason: true, description: true, content: true,
                            analysisState: true, aiAnalysis: true, postMediaUrls: true,
                        },
                    },
                },
            },
        },
    });
    if (!appeal) { res.status(404).json({ error: "Appeal not found." }); return; }
    const history = await prisma.moderationAction.findMany({
        where: { targetUserId: appeal.action.targetUserId }, select: actionSelect, orderBy: newestActions, take: 20,
    });
    const { targetUser, ...action } = appeal.action;
    const suspension = accountSuspension(targetUser);
    const canChangeSuspension = Boolean(suspension) && isSuspensionAction(action.type) &&
        (!appeal.decision || appeal.decision === "UPHOLD" || appeal.decision === "REDUCE_PENALTY");
    const latestSuspensionAction = canChangeSuspension ? await prisma.moderationAction.findFirst({
        where: { targetUserId: action.targetUserId, ...suspensionHistoryFilter },
        orderBy: newestActions, select: { id: true, appealId: true, type: true },
    }) : null;
    res.json({
        ...appeal, action: { ...action, targetUser: { username: targetUser.username } }, history,
        suspension,
        canReview: !appeal.decision && action.adminId !== res.locals.adminId,
        canCorrect: Boolean(appeal.decision) && action.adminId !== res.locals.adminId,
        canReplaceSuspension: latestSuspensionAction?.id === action.id ||
            (latestSuspensionAction?.type === "APPEAL_REDUCED" && latestSuspensionAction.appealId === appeal.id),
    });
};

export const decideAppeal: RequestHandler<{ appealId: string }> = async (req, res) => {
    const { decision, reason, durationDays, confirmedEvidenceReview, expectedDecisionVersion } = req.body ?? {};
    const outcome = Object.values(AppealDecision).find((item) => item === decision);
    const text = typeof reason === "string" ? reason.trim() : "";
    const reviewerId = res.locals.adminId as string;
    if (!outcome || !text || text.length > 1000 || confirmedEvidenceReview !== true ||
        (durationDays !== undefined && (outcome !== "REDUCE_PENALTY" || !suspensionDays.includes(durationDays))) ||
        (expectedDecisionVersion !== undefined && (!Number.isSafeInteger(expectedDecisionVersion) || expectedDecisionVersion < 0))) {
        res.status(400).json({ error: "Confirm that you reviewed the evidence and provide a valid decision and reason." });
        return;
    }

    try {
        const result = await prisma.$transaction(async (tx) => {
            const appeal = await tx.appeal.findUnique({
                where: { id: req.params.appealId },
                select: { id: true, decision: true, decisionReason: true, decisionVersion: true, action: { select: { ...actionSelect, targetUserId: true } } },
            });
            if (!appeal) throw new ModerationError(404, "Appeal not found.");
            const correcting = expectedDecisionVersion !== undefined;
            if (correcting ? !appeal.decision || appeal.decisionVersion !== expectedDecisionVersion : appeal.decision) {
                throw new ModerationError(409, "The appeal decision changed. Review the current decision before saving.");
            }
            const action = appeal.action;
            const reasonOnly = correcting && appeal.decision === outcome && durationDays === undefined;
            const isSuspension = isSuspensionAction(action.type);
            const replaceWithWarning = outcome === "REPLACE_WITH_WARNING" && !reasonOnly;
            // The issuing administrator can voluntarily downgrade their own suspension.
            if (action.adminId === reviewerId && !(replaceWithWarning && isSuspension)) {
                throw new ModerationError(403, "A different administrator must review this appeal.");
            }
            if (reasonOnly && text === appeal.decisionReason) throw new ModerationError(400, "Enter a revised reason.");
            if (correcting && !reasonOnly && appeal.decision !== "UPHOLD" &&
                !(appeal.decision === "REDUCE_PENALTY" && isSuspension && (outcome === "RESTORE_ACCOUNT" || outcome === "REDUCE_PENALTY" || replaceWithWarning))) {
                throw new ModerationError(400, "A correction cannot reimpose a penalty. Record a new moderation action if a new penalty is warranted.");
            }
            if (!reasonOnly && (
                ((outcome === "RESTORE_ACCOUNT" || replaceWithWarning) && !isSuspension) ||
                (outcome === "RESTORE_POST" && action.type !== "HIDE_POST") ||
                (outcome === "REDUCE_PENALTY" && !(isSuspension ? durationDays !== undefined : warningActions.includes(action.type) && durationDays === undefined))
            )) throw new ModerationError(400, "This outcome is unavailable for the appealed action.");

            await lockModerationTarget(tx, action.targetUserId);
            const now = new Date();
            const updated = await tx.appeal.updateMany({
                where: { id: appeal.id, decision: appeal.decision, decisionVersion: appeal.decisionVersion },
                data: { decision: outcome, decisionReason: text, reviewerId, decidedAt: now, decisionVersion: { increment: 1 } },
            });
            if (!updated.count) throw new ModerationError(409, "The appeal decision changed. Review the current decision before saving.");

            const type: ModerationType = reasonOnly ? "APPEAL_CORRECTED"
                : outcome === "REPLACE_WITH_WARNING" ? "REPLACE_SUSPENSION_WITH_WARNING"
                    : outcome === "UPHOLD" ? "APPEAL_UPHELD" : outcome === "REDUCE_PENALTY" ? "APPEAL_REDUCED" : outcome;
            let previousStatus = appeal.decision ?? "APPEAL_PENDING";
            let newStatus: string = outcome;
            let notice = "Your appeal was reviewed and the original decision was upheld.";
            if (reasonOnly) {
                notice = "The reason for your appeal decision was corrected. The outcome remains the same.";
            } else if (outcome === "RESTORE_POST") {
                const latest = await tx.moderationAction.findFirst({
                    where: { postId: action.postId, targetUserId: action.targetUserId, type: { in: ["HIDE_POST", "RESTORE_POST"] } },
                    orderBy: newestActions, select: { id: true },
                });
                if (!action.postId || latest?.id !== action.id || !(await changePostVisibility(tx, action.postId, action.targetUserId, null)).count) {
                    throw new ModerationError(409, "This appeal no longer corresponds to the post’s current removal.");
                }
                previousStatus = "HIDDEN";
                newStatus = "VISIBLE";
                notice = "Your appeal was accepted and your post was restored.";
            } else if (isSuspension && outcome !== "UPHOLD") {
                const [target, latest] = await Promise.all([
                    tx.user.findUniqueOrThrow({ where: { id: action.targetUserId }, select: accountStatusSelect }),
                    tx.moderationAction.findFirst({
                        where: { targetUserId: action.targetUserId, ...suspensionHistoryFilter },
                        orderBy: newestActions, select: { id: true, appealId: true, type: true },
                    }),
                ]);
                const current = accountSuspension(target, now);
                const ownReduction = correcting && latest?.appealId === appeal.id && latest.type === "APPEAL_REDUCED";
                if (!current || (latest?.id !== action.id && !ownReduction)) {
                    throw new ModerationError(409, "This appeal no longer corresponds to the account’s current suspension.");
                }
                previousStatus = current.type;
                if (outcome === "RESTORE_ACCOUNT" || replaceWithWarning) {
                    await restoreAccount(tx, action.targetUserId);
                    newStatus = replaceWithWarning ? "WARNING" : "ACTIVE";
                    notice = replaceWithWarning
                        ? "Your suspension was revoked and your account access was restored. The suspension has been replaced with an official warning."
                        : "Your appeal was accepted and your account access was restored.";
                } else {
                    const start = current.endsAt ? current.startedAt : now;
                    const until = new Date(start.getTime() + durationDays * dayMs);
                    if (current.endsAt && until >= current.endsAt) throw new ModerationError(400, "Choose a shorter suspension.");
                    if (until <= now) {
                        await restoreAccount(tx, action.targetUserId);
                        newStatus = "ACTIVE";
                        notice = "Your appeal was accepted. Your shortened suspension has ended.";
                    } else {
                        await tx.user.update({
                            where: { id: action.targetUserId },
                            data: { suspendedAt: start, suspensionEndsAt: until },
                        });
                        newStatus = "TEMPORARY";
                        notice = "Your appeal was accepted and your suspension was shortened. The new expiry appears on your account status page.";
                    }
                }
            } else if (outcome === "REDUCE_PENALTY") {
                previousStatus = "WARNING";
                newStatus = "WITHDRAWN";
                notice = "Your appeal was accepted and the warning was withdrawn.";
            }

            await tx.moderationAction.create({
                data: {
                    type, reason: text, adminId: reviewerId, targetUserId: action.targetUserId,
                    postId: action.postId, reportId: action.reportId, appealId: appeal.id,
                    previousStatus, newStatus, createdAt: now,
                },
            });
            const notification = await createModerationNotice(tx, action.targetUserId, reviewerId,
                `${correcting && !reasonOnly ? "Your appeal decision was revised. " : ""}${notice} ${text}`);
            return { notification, decision: outcome, decidedAt: now, decisionVersion: appeal.decisionVersion + 1 };
        }, { isolationLevel: "ReadCommitted" });

        emitNotificationToUser(result.notification.userId, result.notification);
        res.json({ decision: result.decision, decidedAt: result.decidedAt, decisionVersion: result.decisionVersion });
    } catch (error) {
        if (!(error instanceof ModerationError)) throw error;
        res.status(error.status).json({ error: error.message });
    }
};

export const listModerationActivity: RequestHandler = async (req, res) => {
    const page = pageNumber(req.query.page);
    if (!page) { res.status(400).json({ error: "Invalid page." }); return; }
    const [actions, total] = await Promise.all([
        prisma.moderationAction.findMany({
            orderBy: newestActions, skip: (page - 1) * pageSize, take: pageSize,
            select: {
                ...actionSelect, targetUserId: true, appealId: true,
                admin: { select: { username: true } }, targetUser: { select: { username: true } },
            },
        }),
        prisma.moderationAction.count(),
    ]);
    res.json({ actions, total, page, pageSize });
};
