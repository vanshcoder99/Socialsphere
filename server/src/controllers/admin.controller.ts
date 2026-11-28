import bcrypt from "bcryptjs";
import type { RequestHandler } from "express";
import { prisma } from "../index.js";
import { ADMIN_SESSION_SECONDS, generateAdminAccessToken } from "../lib/jwt.js";
import { activeAccountWhere } from "../lib/account-status.js";

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_ATTEMPT_LIMIT = 10;
const loginAttempts = new Map<string, { count: number; resetsAt: number }>();
// Match the provisioning cost even when the email does not belong to an admin.
const DUMMY_HASH = "$2b$12$Wx88jHNSODYTO1M2vOcIj.AY.5b5yfyL03/SwMyMzeK/4ulcyaozO";

setInterval(() => {
    const now = Date.now();
    for (const [ip, entry] of loginAttempts) {
        if (entry.resetsAt <= now) loginAttempts.delete(ip);
    }
}, LOGIN_WINDOW_MS).unref();

export const loginAdmin: RequestHandler = async (req, res) => {
    res.set("Cache-Control", "no-store");
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = req.body?.password;
    if (
        email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        typeof password !== "string" || password.length === 0 || bcrypt.truncates(password)
    ) {
        res.status(400).json({ error: "Enter a valid email and password" });
        return;
    }

    const ip = req.ip ?? req.socket.remoteAddress ?? "unknown";
    const now = Date.now();
    let attempts = loginAttempts.get(ip);
    if (!attempts || attempts.resetsAt <= now) {
        attempts = { count: 0, resetsAt: now + LOGIN_WINDOW_MS };
        loginAttempts.set(ip, attempts);
    }
    if (attempts.count >= LOGIN_ATTEMPT_LIMIT) {
        res.set("Retry-After", String(Math.ceil((attempts.resetsAt - now) / 1000)));
        res.status(429).json({ error: "Too many sign-in attempts. Try again later." });
        return;
    }
    attempts.count += 1;

    const admin = await prisma.user.findUnique({
        where: { email, role: "ADMIN", provider: "LOCAL" },
        select: { id: true, username: true, password: true },
    });
    const matches = await bcrypt.compare(password, admin?.password ?? DUMMY_HASH);
    if (!admin?.password || !matches) {
        res.status(401).json({ error: "Invalid email or password" });
        return;
    }

    res.json({
        accessToken: generateAdminAccessToken(admin.id),
        expiresIn: ADMIN_SESSION_SECONDS,
        username: admin.username,
    });
};

export const getAdminOverview: RequestHandler = async (_req, res) => {
    const [totalUsers, activeUsers, pendingReports, resolvedReports, pendingAppeals] = await prisma.$transaction([
        prisma.user.count({ where: { role: "USER" } }),
        prisma.user.count({ where: { role: "USER", ...activeAccountWhere() } }),
        prisma.report.count({ where: { status: "PENDING" } }),
        prisma.report.count({ where: { status: "RESOLVED" } }),
        prisma.appeal.count({ where: { decision: null } }),
    ], { isolationLevel: "RepeatableRead" });
    res.json({ totalUsers, activeUsers, pendingReports, resolvedReports, pendingAppeals, suspendedUsers: totalUsers - activeUsers });
};
