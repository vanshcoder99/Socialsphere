import { prisma } from "../index.js";
import { accountStatusSelect, accountSuspension, activeAccountWhere } from "./account-status.js";

export const moderationVisibleTweetWhere = () => ({
    hiddenAt: null,
    author: { role: "USER" as const, ...activeAccountWhere() },
});

export const visibleTweetWhere = (viewerId?: string) => ({
    ...moderationVisibleTweetWhere(),
    OR: [
        ...(viewerId ? [{ authorId: viewerId }] : []),
        { author: { isPrivate: false } },
        ...(viewerId ? [{ author: { followers: { some: { followerId: viewerId } } } }] : []),
    ],
});

export const privateTweetNotificationWhere = (viewerId: string) => ({
    OR: [
        { tweetId: null },
        { tweet: visibleTweetWhere(viewerId) },
    ],
});

export const getUserContentAccess = async (
    viewerId: string | undefined,
    ownerId: string,
    db: Pick<typeof prisma, "user" | "block" | "follow"> = prisma,
) => {
    const owner = await db.user.findUnique({
        where: { id: ownerId, role: "USER" },
        select: { isPrivate: true, ...accountStatusSelect },
    });
    if (!owner || accountSuspension(owner)) return { allowed: false, notFound: true, isPrivate: false, isFollowing: false, blocked: false };
    if (!viewerId || viewerId === ownerId) {
        return { allowed: !owner.isPrivate || viewerId === ownerId, notFound: false, isPrivate: owner.isPrivate, isFollowing: viewerId === ownerId, blocked: false };
    }

    const [block, follow] = await Promise.all([
        db.block.findFirst({
            where: { OR: [{ blockerId: viewerId, blockedId: ownerId }, { blockerId: ownerId, blockedId: viewerId }] },
            select: { id: true },
        }),
        db.follow.findUnique({
            where: { followerId_followingId: { followerId: viewerId, followingId: ownerId } },
            select: { id: true },
        }),
    ]);
    const isFollowing = !!follow;
    return {
        allowed: !block && (!owner.isPrivate || isFollowing),
        notFound: false,
        isPrivate: owner.isPrivate,
        isFollowing,
        blocked: !!block,
    };
};

