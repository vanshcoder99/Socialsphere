import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import bcrypt from "bcryptjs";

const databaseUrl = process.env.ADMIN_TEST_DATABASE_URL;
assert.ok(databaseUrl, "Set ADMIN_TEST_DATABASE_URL to a migrated, disposable local PostgreSQL database.");
assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(new URL(databaseUrl).hostname), "Use a local test database.");

process.env.DATABASE_URL = databaseUrl;
process.env.JWT_ACCESS_SECRET = randomBytes(48).toString("hex");
process.env.JWT_REFRESH_SECRET = randomBytes(48).toString("hex");
process.env.NODE_ENV = "test";
process.env.PORT = "0";
process.env.OPENROUTER_API_KEY = "";

const { httpServer, io, prisma } = await import("./dist/index.js");
const { generateAccessToken } = await import("./dist/lib/jwt.js");
const suffix = randomBytes(5).toString("hex");
const members = [];

async function createMember(name, fields = {}) {
    const username = `${name}_${suffix}`;
    const member = await prisma.user.create({
        data: { email: `${username}@example.test`, username, ...fields },
        select: { id: true, username: true, email: true },
    });
    members.push(member.id);
    return { ...member, token: generateAccessToken({ userId: member.id, username: member.username }) };
}

try {
    if (!httpServer.listening) await once(httpServer, "listening");
    const base = `http://127.0.0.1:${httpServer.address().port}/api`;
    const request = (path, { token, body, method = "GET" } = {}) => fetch(base + path, {
        method,
        headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
    });
    const reporter = await createMember("reporter");
    const author = await createMember("author", { bio: "Profile bio at submission" });
    const secondReporter = await createMember("second");
    const privateUser = await createMember("private", { isPrivate: true });
    const password = randomBytes(24).toString("hex");
    const admin = await createMember("admin", { role: "ADMIN", password: await bcrypt.hash(password, 12) });
    const login = await request("/auth/admin/login", { method: "POST", body: { email: admin.email, password } });
    assert.equal(login.status, 200);
    const { accessToken: adminToken } = await login.json();
    const post = await prisma.tweet.create({ data: { authorId: author.id, content: "Original post text" } });
    const ownPost = await prisma.tweet.create({ data: { authorId: reporter.id, content: "Own post" } });
    const privatePost = await prisma.tweet.create({ data: { authorId: privateUser.id, content: "Private post" } });
    const reportUser = (target, token, body = { reason: "Spam" }) =>
        request(`/users/${target.id}/report`, { token, body, method: "POST" });
    const reportPost = (target, token, body = { reason: "Harassment" }) =>
        request(`/posts/${target.id}/report`, { token, body, method: "POST" });
    const forAuthor = { token: author.token };
    const profileBefore = await (await request(`/users/profile/${author.username}`, forAuthor)).json();
    const postBefore = await (await request(`/posts/${post.id}`, forAuthor)).json();
    const noticesBefore = await (await request("/notifications", forAuthor)).json();

    assert.equal((await reportUser(author)).status, 401);
    assert.equal((await reportUser(reporter, reporter.token)).status, 400);
    assert.equal((await reportPost(ownPost, reporter.token)).status, 400);
    assert.equal((await reportUser(author, reporter.token, { reason: "Harassment" })).status, 400);
    assert.equal((await reportUser(author, reporter.token, { reason: "Spam", description: "a".repeat(1001) })).status, 400);
    assert.equal((await reportUser({ id: "missing" }, reporter.token)).status, 404);
    assert.equal((await reportPost(privatePost, reporter.token)).status, 404);
    await prisma.follow.create({ data: { followerId: secondReporter.id, followingId: privateUser.id } });
    assert.equal((await reportPost(privatePost, secondReporter.token)).status, 201);
    await prisma.block.create({ data: { blockerId: author.id, blockedId: privateUser.id } });
    assert.equal((await reportPost(post, privateUser.token)).status, 404);
    await prisma.block.deleteMany({ where: { blockerId: author.id, blockedId: privateUser.id } });

    const duplicates = await Promise.all([
        reportUser(author, reporter.token, { reason: "Spam", reporterId: author.id }),
        reportUser(author, reporter.token, { reason: "Spam", reporterId: author.id }),
    ]);
    assert.deepEqual(duplicates.map(({ status }) => status).sort(), [201, 409]);
    const submitted = duplicates.find(({ status }) => status === 201);
    assert.deepEqual(await submitted.json(), { message: "Report submitted." });
    assert.equal((await reportUser(author, secondReporter.token)).status, 201);
    const postResponse = await reportPost(post, reporter.token, { reason: "Harassment", description: " Repeated harassment. " });
    assert.equal(postResponse.status, 201);
    const savedPost = await prisma.report.findFirstOrThrow({ where: { type: "POST", targetId: post.id } });
    assert.equal(savedPost.reporterId, reporter.id);
    assert.equal(savedPost.targetUserId, author.id);
    const savedUser = await prisma.report.findFirstOrThrow({ where: { type: "USER", reporterId: reporter.id, targetId: author.id } });
    assert.equal(savedUser.content, "Profile bio at submission");
    await assert.rejects(prisma.report.create({
        data: {
            type: "USER", reason: "Spam", reporterId: reporter.id, targetId: author.id,
            targetUserId: author.id, targetUsername: author.username,
        },
    }), { code: "P2002" });
    console.log("Validated inputs, self-report checks, private and blocked post access, and concurrent duplicate prevention.");

    const reportUrl = `/admin/reports/${savedPost.id}`;
    assert.equal((await request("/admin/reports")).status, 401);
    assert.equal((await request("/admin/reports", forAuthor)).status, 401);
    assert.equal((await request(reportUrl, forAuthor)).status, 401);
    assert.equal((await request(`${reportUrl}/review`, { ...forAuthor, method: "PATCH" })).status, 401);
    const postAfter = await request(`/posts/${post.id}`, forAuthor);
    assert.equal(postAfter.status, 200);
    const postAfterPayload = await postAfter.json();
    // Reading post detail increments views and changes updatedAt.
    for (const payload of [postBefore, postAfterPayload]) {
        for (const item of [payload.post, payload.tweet]) {
            delete item.views;
            delete item.updatedAt;
        }
    }
    assert.deepEqual(postAfterPayload, postBefore);
    assert.deepEqual(await (await request(`/users/profile/${author.username}`, forAuthor)).json(), profileBefore);
    assert.deepEqual(await (await request("/notifications", forAuthor)).json(), noticesBefore);
    const adminAccess = { token: adminToken };
    const queueResponse = await request("/admin/reports?status=PENDING&type=POST", adminAccess);
    assert.equal(queueResponse.status, 200);
    assert.equal(queueResponse.headers.get("cache-control"), "no-store");
    const queue = await queueResponse.json();
    assert.deepEqual(queue.reports.find(({ id }) => id === savedPost.id).reporter, { username: reporter.username });
    assert.ok(queue.reports.every((row) => row.type === "POST" && row.status === "PENDING"));
    assert.equal((await request("/admin/reports?type=OTHER", adminAccess)).status, 400);
    assert.equal((await request("/admin/reports?page=0", adminAccess)).status, 400);
    const detail = await (await request(reportUrl, adminAccess)).json();
    assert.equal(detail.description, "Repeated harassment.");
    assert.equal(detail.content, "Original post text");
    assert.equal(detail.postDeleted, false);
    assert.ok(detail.relatedReports.some(({ id }) => id === savedUser.id));
    const reviewOptions = { ...adminAccess, method: "PATCH" };
    const reviews = await Promise.all([
        request(`${reportUrl}/review`, reviewOptions),
        request(`${reportUrl}/review`, reviewOptions),
    ]);
    assert.deepEqual(reviews.map(({ status }) => status).sort(), [200, 409]);
    assert.equal((await reportPost(post, reporter.token)).status, 409);
    const reviewing = await (await request("/admin/reports?status=UNDER_REVIEW", adminAccess)).json();
    assert.ok(reviewing.reports.some(({ id }) => id === savedPost.id));
    const overview = await (await request("/admin/overview", adminAccess)).json();
    assert.equal(overview.pendingReports, await prisma.report.count({ where: { status: "PENDING" } }));
    assert.equal(overview.resolvedReports, await prisma.report.count({ where: { status: "RESOLVED" } }));
    assert.equal((await request(`/posts/${post.id}`, { ...forAuthor, method: "DELETE" })).status, 200);
    const archived = await (await request(reportUrl, adminAccess)).json();
    assert.equal(archived.postDeleted, true);
    assert.equal(archived.content, "Original post text");
    console.log("Verified admin-only identity access, privacy on public profile and notices, filtering, review, and evidence retention.");

    const extraPosts = await Promise.all(Array.from({ length: 6 }, (_, index) =>
        prisma.tweet.create({ data: { authorId: author.id, content: `Rate limit post ${index}` } }),
    ));
    const burst = await Promise.all(extraPosts.map((target) => reportPost(target, reporter.token)));
    assert.deepEqual(burst.map(({ status }) => status).sort(), [201, 201, 201, 429, 429, 429]);
    assert.ok(burst.filter(({ status }) => status === 429).every((response) => Number(response.headers.get("retry-after")) > 0));
    assert.equal(await prisma.report.count({ where: { reporterId: reporter.id } }), 5);
    assert.equal((await reportPost(extraPosts[0], secondReporter.token)).status, 201);
    await prisma.report.updateMany({
        where: { reporterId: reporter.id },
        data: { createdAt: new Date(Date.now() - 61 * 60 * 1000) },
    });
    await prisma.report.update({ where: { id: savedUser.id }, data: { status: "DISMISSED" } });
    assert.equal((await reportUser(author, reporter.token)).status, 201);
    console.log("Five reports per hour enforced across both report types and concurrent submissions; window recovery verified.");
} finally {
    try {
        await prisma.moderationAction.deleteMany({ where: { targetUserId: { in: members } } });
        await prisma.report.deleteMany({ where: { reporterId: { in: members } } });
        await prisma.user.deleteMany({ where: { id: { in: members } } });
    } finally {
        await io.close();
        await prisma.$disconnect();
    }
}
