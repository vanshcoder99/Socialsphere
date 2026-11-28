import { prisma } from "../index.js";
import type { TokenPayload } from "./jwt.js";

export const accountStatusSelect = {
    suspendedAt: true,
    suspensionEndsAt: true,
    suspensionReason: true,
} as const;

export const activeAccountWhere = (now = new Date()) => ({
    OR: [{ suspendedAt: null }, { suspensionEndsAt: { lte: now } }],
});

export function accountSuspension(account: {
    suspendedAt: Date | null;
    suspensionEndsAt: Date | null;
    suspensionReason: string | null;
}, now = new Date()) {
    if (!account.suspendedAt || (account.suspensionEndsAt && account.suspensionEndsAt <= now)) return null;
    return {
        type: account.suspensionEndsAt ? "TEMPORARY" : "PERMANENT",
        reason: account.suspensionReason,
        startedAt: account.suspendedAt,
        endsAt: account.suspensionEndsAt,
    };
}

export async function getSocialSession(payload: TokenPayload) {
    const user = await prisma.user.findUnique({
        where: { id: payload.userId },
        select: { ...accountStatusSelect, role: true, sessionVersion: true },
    });
    if (!user || user.role !== "USER" || (payload.sessionVersion ?? 0) !== user.sessionVersion) return null;
    return { suspension: accountSuspension(user) };
}
