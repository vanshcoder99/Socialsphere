import { prisma } from "../index.js";
import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/auth.middleware.js";
import type { Prisma, ReportType } from "../generated/prisma/client.js";
import { getUserContentAccess, moderationVisibleTweetWhere } from "../lib/privacy.js";

const REPORT_LIMIT = 5;
const REPORT_WINDOW_MS = 60 * 60 * 1000;
const DESCRIPTION_LIMIT = 1000;
const reasons = {
    USER: ["Spam", "Harassment or bullying", "Hate or abusive content", "Impersonation", "Suspicious or malicious activity", "Other"],
    POST: ["Spam or misleading content", "Harassment", "Hate or abuse", "Impersonation or scam", "Inappropriate content", "Other"],
};

async function getReportTarget(tx: Prisma.TransactionClient, type: ReportType, targetId: string, reporterId: string) {
    if (type === "USER") {
        const user = await tx.user.findUnique({
            where: { id: targetId, role: "USER" },
            select: { id: true, username: true, bio: true },
        });
        if (!user) return null;
        return { targetUserId: user.id, targetUsername: user.username, content: user.bio, postMediaUrls: [] };
    }

    const post = await tx.tweet.findUnique({
        where: { id: targetId, ...moderationVisibleTweetWhere() },
        select: {
            content: true, mediaUrl: true, authorId: true,
            author: { select: { username: true } },
            media: { select: { url: true }, orderBy: { order: "asc" }, take: 4 },
        },
    });
    if (!post || !(await getUserContentAccess(reporterId, post.authorId, tx)).allowed) return null;
    return {
        targetUserId: post.authorId,
        targetUsername: post.author.username,
        content: post.content,
        postMediaUrls: post.media.length ? post.media.map(({ url }) => url) : post.mediaUrl ? [post.mediaUrl] : [],
    };
}

export const submitReport = (type: ReportType) => async (req: AuthenticatedRequest, res: Response) => {
    const reporterId = req.user?.userId;
    const targetId = req.params.targetId;
    const { reason, description } = req.body ?? {};
    if (!reporterId) return res.status(401).json({ error: "Sign in to submit a report." });
    if (
        typeof targetId !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(targetId) ||
        typeof reason !== "string" || !reasons[type].includes(reason) ||
        (description !== undefined && (typeof description !== "string" || description.length > DESCRIPTION_LIMIT))
    ) {
        return res.status(400).json({ error: "Select a valid reason and keep the explanation within 1,000 characters." });
    }

    const result = await prisma.$transaction(async (tx) => {
        // Serialize submissions by this reporter, including requests routed to another server instance.
        const reporter = await tx.$queryRaw<Array<{ id: string }>>`
            SELECT "id" FROM "User"
            WHERE "id" = ${reporterId} AND "role" = 'USER'
            FOR NO KEY UPDATE
        `;
        if (!reporter.length) return { status: 403, error: "This account cannot submit reports." };

        const target = await getReportTarget(tx, type, targetId, reporterId);
        if (!target) return { status: 404, error: "Report target is unavailable." };
        if (target.targetUserId === reporterId) return { status: 400, error: "You cannot report yourself or your own posts." };

        const existing = await tx.report.findFirst({
            where: { reporterId, type, targetId, status: { in: ["PENDING", "UNDER_REVIEW"] } },
            select: { id: true },
        });
        if (existing) return { status: 409, error: "You already have an open report for this target." };

        const now = Date.now();
        const recent = await tx.report.findMany({
            where: { reporterId, createdAt: { gt: new Date(now - REPORT_WINDOW_MS) } },
            orderBy: { createdAt: "desc" },
            select: { createdAt: true },
            take: REPORT_LIMIT,
        });
        const oldest = recent[REPORT_LIMIT - 1];
        if (oldest) {
            return {
                status: 429,
                error: "You can submit up to five reports per hour. Try again later.",
                retryAfter: Math.max(1, Math.ceil((oldest.createdAt.getTime() + REPORT_WINDOW_MS - now) / 1000)),
            };
        }

        await tx.report.create({
            data: {
                ...target, type, reporterId, targetId, reason,
                description: description?.trim() || null,
                createdAt: new Date(now),
            },
            select: { id: true },
        });
        return { status: 201 };
    }, { isolationLevel: "ReadCommitted" });

    if (result.retryAfter) res.set("Retry-After", String(result.retryAfter));
    return res.status(result.status).json(result.error ? { error: result.error } : { message: "Report submitted." });
};
