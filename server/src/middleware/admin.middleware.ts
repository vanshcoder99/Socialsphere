import type { RequestHandler } from "express";
import { prisma } from "../index.js";
import { verifyAdminAccessToken } from "../lib/jwt.js";

export const requireAdmin: RequestHandler = async (req, res, next) => {
    res.set("Cache-Control", "no-store");
    const token = req.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) {
        res.status(401).json({ error: "Admin sign-in required" });
        return;
    }

    let userId: string;
    try {
        userId = verifyAdminAccessToken(token);
    } catch {
        res.status(401).json({ error: "Invalid or expired admin session" });
        return;
    }

    const admin = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, role: true },
    });
    if (admin?.role !== "ADMIN") {
        res.status(403).json({ error: "Administrator access required" });
        return;
    }

    res.locals.adminId = admin.id;
    next();
};
