import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";

dotenv.config({
    path: [
        fileURLToPath(new URL("../.env", import.meta.url)),
        fileURLToPath(new URL("../../.env", import.meta.url)),
    ],
    quiet: true,
});

async function provisionAdmin() {
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase() ?? "";
    const username = process.env.ADMIN_USERNAME?.trim() ?? "";
    const password = process.env.ADMIN_PASSWORD ?? "";
    const connectionString = process.env.DATABASE_URL;

    if (!connectionString) throw new Error("Set DATABASE_URL before provisioning.");
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error("Set ADMIN_EMAIL to a valid email address.");
    }
    if (!/^[a-zA-Z0-9_]{3,30}$/.test(username)) {
        throw new Error("Set ADMIN_USERNAME to 3–30 letters, numbers, or underscores.");
    }
    if (password.length < 16 || bcrypt.truncates(password)) {
        throw new Error("Set ADMIN_PASSWORD to at least 16 characters and at most 72 UTF-8 bytes.");
    }

    const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
    try {
        await prisma.user.create({
            data: { email, username, password: await bcrypt.hash(password, 12), role: "ADMIN" },
            select: { id: true },
        });
        console.log("Admin account created.");
    } catch (error) {
        if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
            throw new Error("That email or username already exists. Choose unused credentials.");
        }
        throw new Error("Admin provisioning failed. Check the database connection and applied migrations.");
    } finally {
        await prisma.$disconnect();
    }
}

provisionAdmin().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "Admin provisioning failed.");
    process.exitCode = 1;
});
