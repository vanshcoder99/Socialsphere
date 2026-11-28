import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import bcrypt from "bcryptjs";
import { io as socketClient } from "socket.io-client";

const databaseUrl = process.env.ADMIN_TEST_DATABASE_URL;
assert.ok(databaseUrl, "Set ADMIN_TEST_DATABASE_URL to a migrated, disposable local PostgreSQL database.");
assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(new URL(databaseUrl).hostname), "Use a local test database.");
process.env.DATABASE_URL = databaseUrl;
process.env.JWT_ACCESS_SECRET = randomBytes(48).toString("hex");
process.env.JWT_REFRESH_SECRET = randomBytes(48).toString("hex");
process.env.OPENROUTER_API_KEY = "";
process.env.NODE_ENV = "test";
process.env.PORT = "0";

const { httpServer, io, prisma } = await import("./dist/index.js");
const { generateAccessToken, generateAdminAccessToken } = await import("./dist/lib/jwt.js");
const suffix = randomBytes(5).toString("hex");
const users = [];
let socket;

async function member(prefix, data = {}) {
    const username = `${prefix}_${suffix}`;
    const user = await prisma.user.create({ data: { username, email: `${username}@example.test`, ...data } });
    users.push(user.id);
    return {
        ...user,
        token: user.role === "ADMIN" ? generateAdminAccessToken(user.id) : generateAccessToken({ userId: user.id, username }),
    };
}

try {
    if (!httpServer.listening) await once(httpServer, "listening");
    const origin = `http://127.0.0.1:${httpServer.address().port}`;
    const request = (path, { token, method = "GET", body } = {}) => fetch(origin + "/api" + path, {
        method,
        headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(8000),
    });
    const password = randomBytes(24).toString("hex");
    const suspended = await member("suspended", { password: await bcrypt.hash(password, 10) });
    const author = await member("appeal_author");
    const other = await member("other");
    const moderator = await member("moderator", { role: "ADMIN" });
    const reviewer = await member("reviewer", { role: "ADMIN" });
    const reviewAuth = { token: reviewer.token };
    async function moderate(type, target) {
        const response = await request("/admin/moderation", {
            token: moderator.token, method: "POST", body: { type, reason: "Original moderation reason", ...target },
        });
        assert.equal(response.status, 201);
        return (await response.json()).action;
    }
    function submit(action, token, extras = {}) {
        return request("/auth/appeals", {
            token, method: "POST", body: { actionId: action.id, explanation: "Please reconsider the original evidence.", supportingInfo: "Additional context.", ...extras },
        });
    }
    function decide(appeal, decision, token = reviewer.token, extras = {}) {
        return request(`/admin/appeals/${appeal.id}/decision`, {
            token, method: "PATCH", body: { decision, reason: "Independently reviewed the evidence.", confirmedEvidenceReview: true, ...extras },
        });
    }
    async function savedAppeal(action, token) {
        const response = await submit(action, token);
        assert.equal(response.status, 201);
        return (await response.json()).appeal;
    }
    async function status(token) {
        const res = await request("/auth/status", { token });
        assert.equal(res.status, 200);
        return res.json();
    }

    const permanent = await moderate("SUSPEND_PERMANENT", { userId: suspended.id, confirmPermanent: true });
    assert.equal((await submit(permanent, suspended.token)).status, 401);
    const login = await request("/auth/login", { method: "POST", body: { identifier: suspended.email, password } });
    assert.equal(login.status, 200);
    const { accessToken: limited, suspension } = await login.json();
    assert.equal(suspension.type, "PERMANENT");
    assert.equal((await submit(permanent)).status, 401);
    assert.equal((await submit(permanent, other.token, { userId: suspended.id })).status, 404);
    assert.deepEqual((await (await request("/auth/appeals", { token: other.token })).json()).actions, []);
    assert.deepEqual((await (await request("/auth/appeals", { token: limited })).json()).actions.map(({ id }) => id), [permanent.id]);
    assert.equal((await request("/admin/appeals", { token: author.token })).status, 401);
    assert.equal((await request("/admin/activity", { token: author.token })).status, 401);
    console.log("Appeal submission and listings are scoped to the authenticated owner, including a fresh limited suspension session.");

    const submissions = await Promise.all([submit(permanent, limited), submit(permanent, limited)]);
    assert.deepEqual(submissions.map(({ status }) => status).sort(), [201, 409]);
    const { appeal: accountAppeal } = await submissions.find(({ status }) => status === 201).json();
    assert.equal((await decide(accountAppeal, "RESTORE_ACCOUNT", moderator.token)).status, 403);
    assert.equal((await decide(accountAppeal, "RESTORE_ACCOUNT", reviewer.token, { confirmedEvidenceReview: false })).status, 400);
    assert.equal((await decide(accountAppeal, "RESTORE_POST")).status, 400);
    assert.equal((await request("/messages/conversations", { token: limited })).status, 403);
    const queued = await request("/admin/appeals?status=pending", reviewAuth).then((res) => res.json());
    assert.ok(queued.appeals.some(({ id }) => id === accountAppeal.id));
    const dashboard = await request("/admin/overview", reviewAuth).then((res) => res.json());
    assert.equal(dashboard.pendingAppeals, queued.total);

    const decisions = await Promise.all([decide(accountAppeal, "RESTORE_ACCOUNT"), decide(accountAppeal, "RESTORE_ACCOUNT")]);
    assert.deepEqual(decisions.map(({ status }) => status).sort(), [200, 409]);
    assert.equal((await status(limited)).suspension, null);
    assert.match((await status(limited)).notices[0].message, /account access was restored/);
    assert.equal((await request("/messages/conversations", { token: limited })).status, 200);
    assert.equal((await request("/messages/conversations", { token: suspended.token })).status, 401);
    assert.equal((await submit(permanent, limited)).status, 409);
    console.log("One appeal and one decision were stored despite concurrent requests. Independent review restored permanent account access.");

    const post = await prisma.tweet.create({ data: { authorId: author.id, content: "Original post evidence" } });
    const report = await prisma.report.create({
        data: {
            type: "POST", reason: "Harassment", targetId: post.id, targetUserId: author.id, reporterId: other.id,
            targetUsername: author.username, content: post.content, analysisState: "READY", aiAnalysis: { summary: "Fixture analysis for review" },
        },
    });
    assert.equal((await request(`/admin/reports/${report.id}/review`, { method: "PATCH", token: moderator.token })).status, 200);
    const removal = await moderate("HIDE_POST", { reportId: report.id });
    assert.equal((await request(`/posts/${post.id}`)).status, 404);
    const postAppeal = await savedAppeal(removal, author.token);
    const detail = await request(`/admin/appeals/${postAppeal.id}`, reviewAuth).then((res) => res.json());
    assert.equal(detail.canReview, true);
    assert.equal(detail.action.report.content, post.content);
    assert.equal(detail.action.report.aiAnalysis.summary, "Fixture analysis for review");
    assert.ok(detail.history.some(({ type }) => type === "REPORT_REVIEW_STARTED"));
    assert.equal(detail.supportingInfo, "Additional context.");

    assert.equal((await decide(postAppeal, "UPHOLD")).status, 200);
    assert.equal((await request(`/posts/${post.id}`)).status, 404);
    const upheldPost = await request(`/admin/appeals/${postAppeal.id}`, reviewAuth).then((res) => res.json());
    const correction = { expectedDecisionVersion: upheldPost.decisionVersion, reason: "New evidence supports restoring this post." };
    assert.equal(upheldPost.canCorrect, true);
    assert.equal((await decide(postAppeal, "RESTORE_POST", moderator.token, correction)).status, 403);

    socket = socketClient(origin, { autoConnect: false, reconnection: false, auth: { token: author.token }, transports: ["websocket"] });
    const connected = once(socket, "connect", { signal: AbortSignal.timeout(5000) });
    socket.connect();
    await connected;
    const notified = once(socket, "notification:new", { signal: AbortSignal.timeout(5000) });
    assert.equal((await decide(postAppeal, "RESTORE_POST", reviewer.token, correction)).status, 200);
    const [notice] = await notified;
    assert.match(notice.message, /post was restored/);
    assert.equal((await request(`/posts/${post.id}`)).status, 200);
    assert.equal((await prisma.tweet.findUniqueOrThrow({ where: { id: post.id } })).hiddenAt, null);
    assert.equal((await decide(postAppeal, "RESTORE_POST", reviewer.token, correction)).status, 409);
    const revisedPost = await request(`/admin/appeals/${postAppeal.id}`, reviewAuth).then((res) => res.json());
    assert.deepEqual(revisedPost.decisions.map(({ type }) => type), ["RESTORE_POST", "APPEAL_UPHELD"]);
    assert.equal((await decide(postAppeal, "UPHOLD", reviewer.token, { expectedDecisionVersion: revisedPost.decisionVersion })).status, 400);
    console.log("Correcting an upheld appeal restored the post, notified the owner, and kept the original decision.");

    const earlier = await moderate("SUSPEND_TEMPORARY", { userId: author.id, durationDays: 7 });
    const stale = await savedAppeal(earlier, author.token);
    await moderate("RESTORE_ACCOUNT", { userId: author.id });
    const later = await moderate("SUSPEND_TEMPORARY", { userId: author.id, durationDays: 30 });
    assert.equal((await decide(stale, "RESTORE_ACCOUNT")).status, 409);
    const staleDetail = await request(`/admin/appeals/${stale.id}`, { token: moderator.token }).then((res) => res.json());
    assert.equal(staleDetail.canReplaceSuspension, false);
    assert.equal((await decide(stale, "REPLACE_WITH_WARNING", moderator.token)).status, 409);
    assert.equal((await status(author.token)).suspension.type, "TEMPORARY");
    assert.equal((await prisma.appeal.findUniqueOrThrow({ where: { id: stale.id } })).decision, null);
    assert.equal((await decide(stale, "UPHOLD")).status, 200);
    const currentAppeal = await savedAppeal(later, author.token);
    assert.equal((await decide(currentAppeal, "REDUCE_PENALTY", reviewer.token, { durationDays: 30 })).status, 400);
    assert.equal((await decide(currentAppeal, "REDUCE_PENALTY", reviewer.token, { durationDays: 1 })).status, 200);
    const shortened = (await status(author.token)).suspension;
    assert.equal(new Date(shortened.endsAt) - new Date(shortened.startedAt), 86_400_000);

    const warning = await moderate("WARN", { userId: author.id });
    const beforeWithdrawal = await request(`/admin/users/${author.id}`, reviewAuth).then((res) => res.json());
    assert.equal(beforeWithdrawal.warningCount, 1);
    const warningAppeal = await savedAppeal(warning, author.token);
    assert.equal((await decide(warningAppeal, "REDUCE_PENALTY")).status, 200);
    const managed = await request(`/admin/users/${author.id}`, reviewAuth).then((res) => res.json());
    assert.equal(managed.warningCount, 0);
    const ownerFinal = await request("/auth/appeals", { token: author.token }).then((res) => res.json());
    assert.equal(ownerFinal.actions.find(({ id }) => id === removal.id).appeal.decision, "RESTORE_POST");
    assert.equal(ownerFinal.actions.find(({ id }) => id === removal.id).appeal.decisionReason, correction.reason);
    const decided = await request("/admin/appeals?status=decided", reviewAuth).then((res) => res.json());
    assert.ok(decided.appeals.some(({ id }) => id === postAppeal.id));
    const history = await request("/admin/activity", reviewAuth).then((res) => res.json());
    const postRestoration = history.actions.find(({ appealId }) => appealId === postAppeal.id);
    assert.deepEqual(
        [postRestoration.adminId, postRestoration.targetUserId, postRestoration.postId, postRestoration.previousStatus, postRestoration.newStatus],
        [reviewer.id, author.id, post.id, "HIDDEN", "VISIBLE"],
    );
    assert.ok(history.actions.some(({ appealId, type }) => appealId === stale.id && type === "APPEAL_UPHELD"));
    const nextPage = await request("/admin/activity?page=2", reviewAuth).then((res) => res.json());
    assert.equal(nextPage.page, 2);
    assert.equal(nextPage.total, history.total);
    assert.equal((await request(`/admin/activity/${postRestoration.id}`, { ...reviewAuth, method: "DELETE" })).status, 404);
    const shortenedAppeal = await request(`/admin/appeals/${currentAppeal.id}`, reviewAuth).then((res) => res.json());
    const furtherCorrection = { expectedDecisionVersion: shortenedAppeal.decisionVersion, reason: "Further evidence supports ending the suspension." };
    const revisions = await Promise.all([
        decide(currentAppeal, "RESTORE_ACCOUNT", reviewer.token, furtherCorrection),
        decide(currentAppeal, "RESTORE_ACCOUNT", reviewer.token, furtherCorrection),
    ]);
    assert.deepEqual(revisions.map(({ status }) => status).sort(), [200, 409]);
    assert.equal((await status(author.token)).suspension, null);
    const corrected = await request(`/admin/appeals/${currentAppeal.id}`, reviewAuth).then((res) => res.json());
    assert.equal((await decide(currentAppeal, "RESTORE_ACCOUNT", reviewer.token, {
        expectedDecisionVersion: corrected.decisionVersion, reason: "Clarified the appeal decision after restoration.",
    })).status, 200);
    assert.equal(await prisma.moderationAction.count({ where: { appealId: currentAppeal.id, type: "APPEAL_CORRECTED" } }), 1);
    console.log("Verified stale appeal protection, uphold and reduction decisions, warning withdrawal, final owner status, and read-only audit history.");

    const newSuspension = await moderate("SUSPEND_TEMPORARY", { userId: author.id, durationDays: 7 });
    const downgradeAppeal = await savedAppeal(newSuspension, author.token);
    const moderatorAuth = { token: moderator.token };
    const downgradeDetail = await request(`/admin/appeals/${downgradeAppeal.id}`, moderatorAuth).then((res) => res.json());
    assert.equal(downgradeDetail.canReplaceSuspension, true);
    assert.equal(downgradeDetail.canReview, false);
    assert.equal((await decide(downgradeAppeal, "UPHOLD", moderator.token)).status, 403);
    assert.equal((await request("/messages/conversations", { token: author.token })).status, 403);
    const warningReason = "The appeal supports restoring access. Avoid repeating the reported behavior.";
    const downgrades = await Promise.all([
        decide(downgradeAppeal, "REPLACE_WITH_WARNING", moderator.token, { reason: warningReason }),
        decide(downgradeAppeal, "REPLACE_WITH_WARNING", moderator.token, { reason: warningReason }),
    ]);
    assert.deepEqual(downgrades.map(({ status }) => status).sort(), [200, 409]);
    const restoredAccount = await status(author.token);
    assert.equal(restoredAccount.suspension, null);
    assert.match(restoredAccount.notices[0].message, /suspension was revoked.*official warning/);
    assert.ok(restoredAccount.notices[0].message.includes(warningReason));
    assert.equal((await request("/messages/conversations", { token: author.token })).status, 200);
    const replacements = await prisma.moderationAction.findMany({
        where: { appealId: downgradeAppeal.id, type: "REPLACE_SUSPENSION_WITH_WARNING" },
    });
    assert.equal(replacements.length, 1);
    const [replacement] = replacements;
    assert.deepEqual([replacement.adminId, replacement.previousStatus, replacement.newStatus, replacement.reason],
        [moderator.id, "TEMPORARY", "WARNING", warningReason]);
    const managedAfterDowngrade = await request(`/admin/users/${author.id}`, reviewAuth).then((res) => res.json());
    assert.equal(managedAfterDowngrade.warningCount, 1);
    const ownedActions = await request("/auth/appeals", { token: author.token }).then((res) => res.json());
    assert.equal(ownedActions.actions.find(({ id }) => id === newSuspension.id).appeal.decision, "REPLACE_WITH_WARNING");
    assert.equal(ownedActions.actions.find(({ id }) => id === replacement.id).appeal, null);
    assert.equal((await submit(replacement, other.token)).status, 404);
    const replacementAppeal = await savedAppeal(replacement, author.token);
    assert.equal((await submit(replacement, author.token)).status, 409);
    assert.equal((await decide(replacementAppeal, "REDUCE_PENALTY", moderator.token)).status, 403);
    assert.equal((await decide(replacementAppeal, "REPLACE_WITH_WARNING")).status, 400);
    assert.equal((await decide(replacementAppeal, "REDUCE_PENALTY")).status, 200);
    const managedAfterWithdrawal = await request(`/admin/users/${author.id}`, reviewAuth).then((res) => res.json());
    assert.equal(managedAfterWithdrawal.warningCount, 0);
    console.log("The issuing administrator replaced a pending suspension with one appealable warning and restored account access.");

    const upheldSuspension = await moderate("SUSPEND_TEMPORARY", { userId: other.id, durationDays: 7 });
    const upheldAppeal = await savedAppeal(upheldSuspension, other.token);
    assert.equal((await decide(upheldAppeal, "UPHOLD")).status, 200);
    const upheldDetail = await request(`/admin/appeals/${upheldAppeal.id}`, moderatorAuth).then((res) => res.json());
    assert.equal(upheldDetail.canReplaceSuspension, true);
    assert.equal(upheldDetail.canCorrect, false);
    assert.equal((await decide(upheldAppeal, "REPLACE_WITH_WARNING", moderator.token, {
        expectedDecisionVersion: upheldDetail.decisionVersion, reason: warningReason,
    })).status, 200);
    assert.equal((await status(other.token)).suspension, null);
    const revisedSuspension = await request(`/admin/appeals/${upheldAppeal.id}`, moderatorAuth).then((res) => res.json());
    assert.equal(revisedSuspension.canReplaceSuspension, false);
    assert.deepEqual(revisedSuspension.decisions.map(({ type }) => type), ["REPLACE_SUSPENSION_WITH_WARNING", "APPEAL_UPHELD"]);
    console.log("A correction replaced an upheld suspension with a warning and preserved both decisions in the audit history.");
} finally {
    socket?.disconnect();
    try {
        const warningAppeals = await prisma.appeal.findMany({
            where: { action: { targetUserId: { in: users }, type: "REPLACE_SUSPENSION_WITH_WARNING" } },
            select: { id: true },
        });
        const warningAppealIds = warningAppeals.map(({ id }) => id);
        await prisma.moderationAction.deleteMany({ where: { appealId: { in: warningAppealIds } } });
        await prisma.appeal.deleteMany({ where: { id: { in: warningAppealIds } } });
        await prisma.moderationAction.deleteMany({ where: { targetUserId: { in: users }, appealId: { not: null } } });
        await prisma.appeal.deleteMany({ where: { action: { targetUserId: { in: users } } } });
        await prisma.moderationAction.deleteMany({ where: { targetUserId: { in: users } } });
        await prisma.report.deleteMany({ where: { targetUserId: { in: users } } });
        await prisma.user.deleteMany({ where: { id: { in: users } } });
    } finally {
        await io.close();
        await prisma.$disconnect();
    }
}
