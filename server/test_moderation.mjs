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
const sockets = [];
const conversations = [];
const password = randomBytes(24).toString("hex");

async function addUser(prefix, data = {}) {
    const username = `${prefix}_${suffix}`;
    const user = await prisma.user.create({ data: { username, email: `${username}@example.test`, ...data } });
    users.push(user.id);
    return { ...user, token: generateAccessToken({ userId: user.id, username: user.username }) };
}

try {
    if (!httpServer.listening) await once(httpServer, "listening");
    const origin = `http://127.0.0.1:${httpServer.address().port}`;
    const request = (path, { token, body, method = "GET", cookie } = {}) => fetch(origin + "/api" + path, {
        method,
        headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(body ? { "Content-Type": "application/json" } : {}),
            ...(cookie ? { Cookie: cookie } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(8000),
    });
    const target = await addUser("target", { password: await bcrypt.hash(password, 10) });
    const peer = await addUser("peer");
    const admin = await addUser("admin", { role: "ADMIN" });
    const adminToken = generateAdminAccessToken(admin.id);
    const mod = (type, input, token = adminToken) => request("/admin/moderation", { token, method: "POST", body: { type, reason: "Test moderation reason", ...input } });
    const login = () => request("/auth/login", { method: "POST", body: { identifier: target.email, password } });
    const status = (token) => request("/auth/status", { token }).then((res) => res.json());
    const initialLogin = await login();
    assert.equal(initialLogin.status, 200);
    const oldCookie = initialLogin.headers.get("set-cookie").split(";")[0];
    const { accessToken: token } = await initialLogin.json();
    const post = await prisma.tweet.create({ data: { content: "Auditable post", authorId: target.id } });
    const group = await prisma.conversation.create({
        data: { participants: { create: [{ userId: target.id }, { userId: peer.id }] } },
    });
    conversations.push(group.id);
    function openSocket(socketToken) {
        const client = socketClient(origin, {
            autoConnect: false, forceNew: true, reconnection: false, transports: ["websocket"],
            auth: socketToken ? { token: socketToken } : {},
        });
        sockets.push(client);
        return client;
    }
    const event = (client, name) => once(client, name, { signal: AbortSignal.timeout(5000) });
    async function join(client) {
        const connected = event(client, "connect");
        client.connect();
        await connected;
        const joined = event(client, "joined_conversation");
        client.emit("join_conversation", group.id);
        await joined;
    }
    const report = (type, id) => prisma.report.create({
        data: { type, reason: "Other", targetId: id, targetUserId: target.id, targetUsername: target.username, reporterId: peer.id },
    });

    assert.equal((await mod("WARN", { userId: target.id }, peer.token)).status, 401);
    assert.equal((await mod("SUSPEND_TEMPORARY", { userId: admin.id, durationDays: 1 })).status, 403);
    const userReport = await report("USER", target.id);
    const decisions = await Promise.all([
        mod("DISMISS", { reportId: userReport.id }), mod("DISMISS", { reportId: userReport.id }),
    ]);
    assert.deepEqual(decisions.map(({ status }) => status).sort(), [201, 409]);
    assert.equal((await prisma.report.findUniqueOrThrow({ where: { id: userReport.id } })).status, "DISMISSED");
    assert.equal((await status(token)).notices.length, 0);
    await prisma.block.create({ data: { blockerId: target.id, blockedId: admin.id } });
    assert.equal((await mod("WARN", { userId: target.id })).status, 201);
    assert.match((await status(token)).notices[0].message, /Official warning/);
    const notifications = await request("/notifications", { token }).then((res) => res.json());
    assert.equal(notifications.notifications[0].type, "MODERATION");
    const postReport = await report("POST", post.id);
    assert.equal((await mod("HIDE_POST", { reportId: postReport.id })).status, 201);
    assert.equal((await prisma.report.findUniqueOrThrow({ where: { id: postReport.id } })).status, "RESOLVED");
    assert.equal((await request(`/posts/${post.id}`)).status, 404);
    const profilePosts = await request(`/posts/user/${target.username}`).then((res) => res.json());
    assert.ok(profilePosts.tweets.every(({ id }) => id !== post.id));
    assert.equal((await request(`/posts/${post.id}/like`, { token: peer.token, method: "POST" })).status, 404);
    assert.equal((await request(`/posts/${post.id}`, { token, method: "DELETE" })).status, 404);
    assert.ok((await prisma.tweet.findUniqueOrThrow({ where: { id: post.id } })).hiddenAt);
    assert.equal((await mod("RESTORE_POST", { postId: post.id })).status, 201);
    assert.equal((await request(`/posts/${post.id}`)).status, 200);
    assert.equal((await request(`/posts/${post.id}/like`, { token: peer.token, method: "POST" })).status, 200);
    console.log("Verified dismissal, warning notifications, one concurrent report decision, reversible post removal, and audit persistence.");

    const peerSocket = openSocket(peer.token);
    const memberSocket = openSocket(token);
    await Promise.all([join(peerSocket), join(memberSocket)]);
    await prisma.follow.createMany({ data: [{ followerId: target.id, followingId: peer.id }, { followerId: peer.id, followingId: target.id }] });
    const message = event(peerSocket, "message:new");
    assert.equal((await request(`/messages/conversations/${group.id}/messages`, {
        token, method: "POST", body: { content: "Healthy session before suspension" },
    })).status, 201);
    await message;
    const typing = event(peerSocket, "user_typing");
    memberSocket.emit("typing", { conversationId: group.id, isTyping: true });
    await typing;
    const restricted = event(memberSocket, "account:restricted");
    const disconnected = event(memberSocket, "disconnect");
    assert.equal((await mod("SUSPEND_TEMPORARY", { userId: target.id, durationDays: 7 })).status, 201);
    await Promise.all([restricted, disconnected]);
    assert.equal((await io.in(`user_${target.id}`).fetchSockets()).length, 0);
    assert.equal((await io.in(`conv_${group.id}`).fetchSockets()).length, 1);
    const temporary = await status(token);
    assert.equal(temporary.suspension.type, "TEMPORARY");
    assert.equal(new Date(temporary.suspension.endsAt) - new Date(temporary.suspension.startedAt), 7 * 86_400_000);
    assert.equal(temporary.suspension.reason, "Test moderation reason");
    const me = await request("/auth/me", { token }).then((res) => res.json());
    assert.deepEqual(Object.keys(me.user).sort(), ["id", "suspension", "username"]);
    for (const [path, method] of [
        ["/posts", "POST"], [`/posts/${post.id}/reply`, "POST"], [`/posts/${post.id}/like`, "POST"],
        [`/messages/conversations/${group.id}/messages`, "POST"], ["/notifications", "GET"], ["/posts/feed", "GET"], ["/auth/password", "POST"],
    ]) {
        const response = await request(path, { method, token });
        assert.equal(response.status, 403, path);
        assert.equal((await response.json()).code, "ACCOUNT_SUSPENDED", path);
    }
    const profile = await request(`/users/profile/${target.username}`, { token: peer.token });
    assert.equal(profile.status, 404);
    assert.deepEqual(await profile.json(), { error: "This account is unavailable." });
    const blockedHandshake = openSocket(token);
    const handshakeError = event(blockedHandshake, "connect_error");
    blockedHandshake.connect();
    await handshakeError;
    const guestSocket = openSocket();
    const guestConnected = event(guestSocket, "connect");
    guestSocket.connect();
    await guestConnected;
    const authError = event(guestSocket, "auth_error");
    guestSocket.emit("authenticate", token);
    await authError;
    console.log("Temporary suspension blocked REST actions, evicted an existing socket, and refused handshake and late authentication.");

    await prisma.user.update({ where: { id: target.id }, data: { suspensionEndsAt: new Date(Date.now() - 1000) } });
    assert.equal((await status(token)).suspension, null);
    assert.equal((await request("/notifications", { token })).status, 200);
    const liveSocket = openSocket(token);
    await join(liveSocket);
    await prisma.user.update({ where: { id: target.id }, data: { suspensionEndsAt: new Date(Date.now() + 60_000) } });
    const detected = event(liveSocket, "account:restricted");
    const disconnectedByHandler = event(liveSocket, "disconnect");
    liveSocket.emit("typing", { conversationId: group.id, isTyping: true });
    await Promise.all([detected, disconnectedByHandler]);
    assert.equal((await mod("RESTORE_ACCOUNT", { userId: target.id })).status, 201);
    assert.equal((await request("/notifications", { token })).status, 200);
    console.log("Temporary suspension expired automatically, and an existing socket detected a suspension on its next protected event.");

    assert.equal((await mod("SUSPEND_PERMANENT", { userId: target.id })).status, 400);
    assert.equal((await mod("SUSPEND_PERMANENT", { userId: target.id, confirmPermanent: true })).status, 201);
    assert.equal((await request("/auth/status", { token })).status, 401);
    assert.equal((await request("/auth/refresh", { method: "POST", cookie: oldCookie })).status, 403);
    const permanentLogin = await login();
    assert.equal(permanentLogin.status, 200);
    const { accessToken: limitedToken, suspension } = await permanentLogin.json();
    assert.equal(suspension.type, "PERMANENT");
    assert.equal(suspension.endsAt, null);
    assert.equal((await status(limitedToken)).suspension.type, "PERMANENT");
    assert.equal((await request("/messages/conversations", { token: limitedToken })).status, 403);
    const permanentSocket = openSocket(limitedToken);
    const permanentSocketError = event(permanentSocket, "connect_error");
    permanentSocket.connect();
    await permanentSocketError;
    assert.equal((await mod("RESTORE_ACCOUNT", { userId: target.id })).status, 201);
    assert.equal((await request("/notifications", { token: limitedToken })).status, 200);
    assert.equal((await request("/notifications", { token })).status, 401);
    assert.match((await status(limitedToken)).notices[0].message, /account was restored/);
    const audit = await prisma.moderationAction.findMany({ where: { targetUserId: target.id } });
    assert.equal(audit.length, 8);
    assert.ok(audit.every((entry) => entry.adminId === admin.id && entry.reason && entry.createdAt));
    console.log("Permanent suspension required confirmation, revoked old sessions, allowed account status sign-in, and preserved audit history after restoration.");
} finally {
    for (const socket of sockets) socket.disconnect();
    try {
        await prisma.conversation.deleteMany({ where: { id: { in: conversations } } });
        await prisma.moderationAction.deleteMany({ where: { targetUserId: { in: users } } });
        await prisma.report.deleteMany({ where: { targetUserId: { in: users } } });
        await prisma.user.deleteMany({ where: { id: { in: users } } });
    } finally {
        await io.close();
        await prisma.$disconnect();
    }
}
