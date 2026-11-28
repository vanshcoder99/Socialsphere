import type { RequestHandler } from "express";
import { prisma } from "../index.js";
import type { ModerationType, Prisma } from "../generated/prisma/client.js";
import { accountStatusSelect, accountSuspension } from "../lib/account-status.js";
import { disconnectRestrictedUser, emitNotificationToUser } from "../socket.js";
import {
    actionSelect, changePostVisibility, createModerationNotice, dayMs, isModerationId,
    lockModerationTarget, ModerationError, newestActions, restoreAccount, suspensionDays, warningActions,
} from "../lib/moderation.js";

const directActions: ModerationType[] = [
    "DISMISS", "WARN", "HIDE_POST", "RESTORE_POST", "SUSPEND_TEMPORARY", "SUSPEND_PERMANENT", "RESTORE_ACCOUNT",
];

const userSelect = {
    id: true, username: true, email: true, createdAt: true, ...accountStatusSelect,
    _count: { select: { receivedReports: true, moderationActions: {
        where: { type: { in: warningActions }, NOT: { appeal: { is: { decision: "REDUCE_PENALTY" } } } },
    } } },
} satisfies Prisma.UserSelect;

export const listModerationUsers: RequestHandler = async (req, res) => {
    const search = req.query.q ?? "";
    const page = req.query.page ?? "1";
    if (typeof search !== "string" || search.length > 100 || typeof page !== "string" || !/^[1-9][0-9]{0,4}$/.test(page)) {
        res.status(400).json({ error: "Invalid user search." });
        return;
    }
    const term = search.trim();
    const where: Prisma.UserWhereInput = {
        role: "USER",
        ...(term ? { OR: [{ username: { contains: term, mode: "insensitive" } }, { email: { contains: term, mode: "insensitive" } }] } : {}),
    };
    const pageSize = 20;
    const [users, total] = await Promise.all([
        prisma.user.findMany({ where, select: userSelect, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (Number(page) - 1) * pageSize, take: pageSize }),
        prisma.user.count({ where }),
    ]);
    res.json({ users: users.map(formatUser), total, pageSize });
};

function formatUser(user: Prisma.UserGetPayload<{ select: typeof userSelect }>) {
    return {
        id: user.id, username: user.username, email: user.email, createdAt: user.createdAt,
        reportCount: user._count.receivedReports, warningCount: user._count.moderationActions,
        suspension: accountSuspension(user),
    };
}

export const getModerationUser: RequestHandler<{ userId: string }> = async (req, res) => {
    const user = await prisma.user.findUnique({
        where: { id: req.params.userId, role: "USER" },
        select: { ...userSelect, moderationActions: { select: actionSelect, orderBy: newestActions, take: 20 } },
    });
    if (!user) { res.status(404).json({ error: "User not found." }); return; }
    res.json({ ...formatUser(user), actions: user.moderationActions });
};

export const performModeration: RequestHandler = async (req, res) => {
    const adminId = res.locals.adminId as string;
    const { type, reason, reportId, userId, postId, durationDays, confirmPermanent } = req.body ?? {};
    const action = directActions.find((value) => value === type);
    const explanation = typeof reason === "string" ? reason.trim() : "";
    if (
        !action || !explanation || explanation.length > 1000 ||
        [reportId, userId, postId].filter(isModerationId).length !== 1 ||
        [reportId, userId, postId].some((id) => id !== undefined && !isModerationId(id)) ||
        ((action === "DISMISS" || action === "HIDE_POST") && !reportId) ||
        (action === "RESTORE_POST" ? !postId : Boolean(postId)) ||
        (action === "RESTORE_ACCOUNT" && !userId) ||
        (action === "SUSPEND_TEMPORARY" ? !suspensionDays.includes(durationDays) : durationDays !== undefined) ||
        (action === "SUSPEND_PERMANENT" && confirmPermanent !== true)
    ) {
        res.status(400).json({ error: "Provide a valid action, target, and reason. Permanent suspension requires confirmation." });
        return;
    }

    try {
        const result = await prisma.$transaction(async (tx) => {
            if (reportId) await tx.$queryRaw`SELECT "id" FROM "Report" WHERE "id" = ${reportId} FOR NO KEY UPDATE`;
            const report = reportId ? await tx.report.findUnique({
                where: { id: reportId }, select: { id: true, type: true, targetId: true, targetUserId: true, status: true },
            }) : null;
            if (reportId && !report) throw new ModerationError(404, "Report not found.");
            if (report && report.status !== "PENDING" && report.status !== "UNDER_REVIEW") {
                throw new ModerationError(409, "This report already has a decision.");
            }
            if (action === "HIDE_POST" && report?.type !== "POST") throw new ModerationError(400, "Select a post report.");

            const actionPostId = postId ?? (report?.type === "POST" ? report.targetId : undefined);
            const post = actionPostId && (action === "HIDE_POST" || action === "RESTORE_POST") ? await tx.tweet.findUnique({
                where: { id: actionPostId }, select: { authorId: true },
            }) : null;
            if ((action === "HIDE_POST" || action === "RESTORE_POST") && !post) throw new ModerationError(404, "The original post is unavailable.");
            const targetUserId: string = report?.targetUserId ?? post?.authorId ?? userId;
            if (targetUserId === adminId) throw new ModerationError(403, "You cannot moderate your own account.");
            await lockModerationTarget(tx, targetUserId);
            const target = await tx.user.findUniqueOrThrow({
                where: { id: targetUserId }, select: { role: true, ...accountStatusSelect },
            });
            if (target.role === "ADMIN" && action !== "DISMISS") throw new ModerationError(403, "Administrator accounts cannot be moderated here.");
            if (report) {
                const update = await tx.report.updateMany({
                    where: { id: report.id, status: { in: ["PENDING", "UNDER_REVIEW"] } },
                    data: { status: action === "DISMISS" ? "DISMISSED" : "RESOLVED" },
                });
                if (!update.count) throw new ModerationError(409, "This report already has a decision.");
            }

            const now = new Date();
            const current = accountSuspension(target, now);
            let previousStatus: string | null = null;
            let newStatus: string | null = null;
            let notice: string | null = null;
            switch (action) {
                case "DISMISS":
                    previousStatus = report!.status;
                    newStatus = "DISMISSED";
                    break;
                case "WARN": {
                    const duplicate = !report && await tx.moderationAction.findFirst({
                        where: { type: action, adminId, targetUserId, reason: explanation, createdAt: { gte: new Date(now.getTime() - 30_000) } },
                        select: { id: true },
                    });
                    if (duplicate) throw new ModerationError(409, "This warning was just issued.");
                    notice = "Official warning";
                    break;
                }
                case "HIDE_POST":
                case "RESTORE_POST": {
                    const hide = action === "HIDE_POST";
                    const update = await changePostVisibility(tx, actionPostId, targetUserId, hide ? now : null);
                    if (!update.count) throw new ModerationError(409, hide ? "The post is already hidden or unavailable." : "The post is already visible or unavailable.");
                    previousStatus = hide ? "VISIBLE" : "HIDDEN";
                    newStatus = hide ? "HIDDEN" : "VISIBLE";
                    notice = hide ? "A post was removed from public view" : "A post was restored";
                    break;
                }
                case "SUSPEND_TEMPORARY":
                case "SUSPEND_PERMANENT": {
                    const permanent = action === "SUSPEND_PERMANENT";
                    if (current && (!permanent || current.type === "PERMANENT")) throw new ModerationError(409, "The account already has an active suspension.");
                    const endsAt = permanent ? null : new Date(now.getTime() + durationDays * dayMs);
                    await tx.user.update({
                        where: { id: targetUserId },
                        data: {
                            suspendedAt: now, suspensionEndsAt: endsAt, suspensionReason: explanation,
                            ...(permanent ? { sessionVersion: { increment: 1 } } : {}),
                        },
                    });
                    if (permanent) await tx.refreshToken.deleteMany({ where: { userId: targetUserId } });
                    previousStatus = current?.type ?? "ACTIVE";
                    newStatus = permanent ? "PERMANENT" : "TEMPORARY";
                    notice = permanent ? "Your account was permanently suspended" : `Your account was suspended for ${durationDays} ${durationDays === 1 ? "day" : "days"}`;
                    break;
                }
                case "RESTORE_ACCOUNT":
                    if (!current) throw new ModerationError(409, "The account has no active suspension.");
                    await restoreAccount(tx, targetUserId);
                    previousStatus = current.type;
                    newStatus = "ACTIVE";
                    notice = "Your account was restored";
                    break;
            }
            const entry = await tx.moderationAction.create({
                data: {
                    type: action, reason: explanation, adminId, targetUserId, postId: actionPostId ?? null,
                    reportId: report?.id ?? null, previousStatus, newStatus, createdAt: now,
                },
                select: actionSelect,
            });
            const notification = notice ? await createModerationNotice(tx, targetUserId, adminId, `${notice}. ${explanation}`) : null;
            return { targetUserId, entry, notification };
        }, { isolationLevel: "ReadCommitted" });

        if (action === "SUSPEND_TEMPORARY" || action === "SUSPEND_PERMANENT") disconnectRestrictedUser(result.targetUserId);
        else if (result.notification) emitNotificationToUser(result.targetUserId, result.notification);
        res.status(201).json({ action: result.entry });
    } catch (error) {
        if (!(error instanceof ModerationError)) throw error;
        res.status(error.status).json({ error: error.message });
    }
};
