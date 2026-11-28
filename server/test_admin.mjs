import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";

const databaseUrl = process.env.ADMIN_TEST_DATABASE_URL;
assert.ok(databaseUrl, "Set ADMIN_TEST_DATABASE_URL to a migrated, disposable local PostgreSQL database.");
assert.ok(
    ["localhost", "127.0.0.1", "[::1]"].includes(new URL(databaseUrl).hostname),
    "The admin integration test requires a local database.",
);

process.env.DATABASE_URL = databaseUrl;
process.env.JWT_ACCESS_SECRET = randomBytes(48).toString("hex");
process.env.JWT_REFRESH_SECRET = randomBytes(48).toString("hex");
process.env.NODE_ENV = "test";
process.env.PORT = "0";

const { httpServer, io, prisma } = await import("./dist/index.js");
const suffix = randomBytes(6).toString("hex");
const userEmail = `user_${suffix}@example.test`;
const userPassword = randomBytes(24).toString("hex");
const adminEmail = `admin_${suffix}@example.test`;
const adminUsername = `admin_${suffix}`;
const adminPassword = randomBytes(24).toString("hex");

function provision(email) {
    return spawnSync(process.execPath, ["--import", "tsx", "scripts/provision-admin.ts"], {
        encoding: "utf8",
        env: {
            ...process.env,
            ADMIN_EMAIL: email,
            ADMIN_USERNAME: adminUsername,
            ADMIN_PASSWORD: adminPassword,
        },
    });
}

try {
    if (!httpServer.listening) await once(httpServer, "listening");
    const base = `http://127.0.0.1:${httpServer.address().port}/api`;
    const request = (path, { token, body, headers } = {}) => fetch(base + path, {
        method: body ? "POST" : "GET",
        headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(body ? { "Content-Type": "application/json" } : {}),
            ...headers,
        },
        body: body ? JSON.stringify(body) : undefined,
    });

    const before = await prisma.user.count({ where: { role: "USER" } });
    const activeBefore = await prisma.user.count({ where: {
        role: "USER", OR: [{ suspendedAt: null }, { suspensionEndsAt: { lte: new Date() } }],
    } });
    const pendingReports = await prisma.report.count({ where: { status: "PENDING" } });
    const resolvedReports = await prisma.report.count({ where: { status: "RESOLVED" } });
    const pendingAppeals = await prisma.appeal.count({ where: { decision: null } });
    const registration = await request("/auth/register", {
        body: { name: "Stage 1 test", email: userEmail, username: `user_${suffix}`, password: userPassword, role: "ADMIN" },
    });
    assert.equal(registration.status, 201);
    const { user } = await registration.json();
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).role, "USER");
    const registrationCookie = registration.headers.get("set-cookie")?.split(";")[0];
    assert.ok(registrationCookie);
    assert.equal((await request("/auth/logout", { body: {}, headers: { Cookie: registrationCookie } })).status, 200);
    const socialLogin = await request("/auth/login", { body: { identifier: userEmail, password: userPassword } });
    assert.equal(socialLogin.status, 200);
    const { accessToken: socialToken } = await socialLogin.json();
    assert.equal((await request("/auth/me", { token: socialToken })).status, 200);
    assert.equal((await request("/admin/overview")).status, 401);
    assert.equal((await request("/admin/overview", { token: socialToken })).status, 401);
    assert.equal((await request("/admin/other", { token: socialToken })).status, 401);
    console.log("Public registration cannot grant admin privileges. A normal social session cannot access the admin router.");

    const conflictingAccount = provision(userEmail);
    assert.equal(conflictingAccount.status, 1);
    assert.match(conflictingAccount.stderr, /already exists/);
    const bootstrap = provision(adminEmail);
    assert.equal(bootstrap.status, 0);
    assert.match(bootstrap.stdout, /Admin account created/);
    assert.ok(!(bootstrap.stdout + bootstrap.stderr).includes(adminPassword));
    const adminRow = await prisma.user.findUniqueOrThrow({ where: { email: adminEmail } });
    assert.equal(adminRow.role, "ADMIN");
    assert.match(adminRow.password, /^\$2b\$12\$/);
    assert.equal(provision(adminEmail).status, 1);
    const publicSearch = await request(`/users/search?q=${adminUsername}`);
    assert.equal(publicSearch.status, 200);
    assert.deepEqual(await publicSearch.json(), { users: [] });
    const publicSuggestions = await request("/users/suggested?limit=10");
    assert.equal(publicSuggestions.status, 200);
    assert.ok(!(await publicSuggestions.json()).users.some(({ id }) => id === adminRow.id));
    assert.equal((await request(`/users/profile/${adminUsername}`)).status, 404);
    assert.equal((await request(`/posts/user/${adminUsername}`)).status, 404);
    assert.equal((await request(`/users/follow/${adminRow.id}`, { token: socialToken, body: {} })).status, 404);
    assert.equal((await request(`/users/${adminRow.id}/report`, { token: socialToken, body: { reason: "Other" } })).status, 404);
    console.log("Dedicated administrator accounts are excluded from public discovery and social actions.");

    const adminLogin = "/auth/admin/login";
    assert.equal((await request(adminLogin, { body: { email: userEmail, password: userPassword } })).status, 401);
    assert.equal((await request(adminLogin, { body: { email: adminEmail, password: userPassword } })).status, 401);
    assert.equal((await request("/auth/login", { body: { identifier: adminEmail, password: adminPassword } })).status, 401);
    const signIn = await request(adminLogin, { body: { email: adminEmail.toUpperCase(), password: adminPassword } });
    assert.equal(signIn.status, 200);
    assert.equal(signIn.headers.get("cache-control"), "no-store");
    assert.equal(signIn.headers.get("set-cookie"), null);
    const { accessToken: adminToken, expiresIn, username } = await signIn.json();
    assert.equal(expiresIn, 900);
    assert.equal(username, adminUsername);
    assert.equal((await request("/auth/me", { token: adminToken })).status, 403);

    const overview = await request("/admin/overview", { token: adminToken });
    assert.equal(overview.status, 200);
    assert.equal(overview.headers.get("cache-control"), "no-store");
    assert.deepEqual(await overview.json(), {
        totalUsers: before + 1, activeUsers: activeBefore + 1, pendingReports, resolvedReports, pendingAppeals,
        suspendedUsers: before - activeBefore,
    });
    console.log("A provisioned admin can sign in and retrieve live account totals with an admin-only session.");

    await prisma.user.update({ where: { id: adminRow.id }, data: { role: "USER" } });
    assert.equal((await request("/admin/overview", { token: adminToken })).status, 403);
    console.log("The server denies an already-issued admin session as soon as the database role changes.");

    let throttled = false;
    for (let attempt = 0; attempt <= 10; attempt++) {
        const response = await request(adminLogin, { body: { email: userEmail, password: userPassword } });
        if (response.status === 429) {
            assert.ok(Number(response.headers.get("retry-after")) > 0);
            throttled = true;
            break;
        }
        assert.equal(response.status, 401);
    }
    assert.ok(throttled);
    console.log("Repeated admin login attempts are rate-limited.");
} finally {
    try {
        await prisma.user.deleteMany({ where: { email: { in: [userEmail, adminEmail] } } });
    } finally {
        await io.close();
        await prisma.$disconnect();
    }
}
