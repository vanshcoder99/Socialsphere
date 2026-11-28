import type { ModerationType, Prisma } from "../generated/prisma/client.js";

export const dayMs = 86_400_000;
export const suspensionDays = [1, 7, 30];
export const warningActions: ModerationType[] = ["WARN", "REPLACE_SUSPENSION_WITH_WARNING"];
export const appealableActions: ModerationType[] = [...warningActions, "HIDE_POST", "SUSPEND_TEMPORARY", "SUSPEND_PERMANENT"];
export const newestActions = [{ createdAt: "desc" }, { id: "desc" }] satisfies Prisma.ModerationActionOrderByWithRelationInput[];

export const actionSelect = {
    id: true, type: true, reason: true, createdAt: true, adminId: true, postId: true, reportId: true,
    previousStatus: true, newStatus: true,
} satisfies Prisma.ModerationActionSelect;

export const isModerationId = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(value);

export class ModerationError extends Error {
    constructor(readonly status: number, message: string) { super(message); }
}

export async function lockModerationTarget(tx: Prisma.TransactionClient, userId: string) {
    const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "User" WHERE "id" = ${userId} FOR NO KEY UPDATE
    `;
    if (!locked.length) throw new ModerationError(404, "User not found.");
}

export function restoreAccount(tx: Prisma.TransactionClient, userId: string) {
    return tx.user.update({
        where: { id: userId },
        data: { suspendedAt: null, suspensionEndsAt: null, suspensionReason: null },
    });
}

export function changePostVisibility(tx: Prisma.TransactionClient, postId: string, authorId: string, hiddenAt: Date | null) {
    return tx.tweet.updateMany({
        where: { id: postId, authorId, hiddenAt: hiddenAt ? null : { not: null } },
        data: { hiddenAt },
    });
}

export function createModerationNotice(tx: Prisma.TransactionClient, userId: string, adminId: string, message: string) {
    return tx.notification.create({
        data: { userId, sourceUserId: adminId, type: "MODERATION", message },
    });
}
