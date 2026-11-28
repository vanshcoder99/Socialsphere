import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';

const ADMIN_AUDIENCE = "socialsphere-admin";
export const ADMIN_SESSION_SECONDS = 15 * 60;

const getAccessSecret = (): string => {
    const secret = process.env.JWT_ACCESS_SECRET;
    if (!secret) throw new Error("JWT_ACCESS_SECRET is not defined in environment variables");
    return secret;
};

const getRefreshSecret = (): string => {
    const secret = process.env.JWT_REFRESH_SECRET;
    if (!secret) throw new Error("JWT_REFRESH_SECRET is not defined in environment variables");
    return secret;
};

export interface TokenPayload {
    userId: string;
    username: string;
    sessionVersion?: number;
}

export const generateAccessToken = (payload: TokenPayload): string => {
    return jwt.sign(payload, getAccessSecret(), { expiresIn: "50m" });
};

export const generateRefreshToken = (payload: TokenPayload): string => {
    return jwt.sign(payload, getRefreshSecret(), { expiresIn: "7d", jwtid: randomUUID() });
};

export const verifyAccessToken = (token: string): TokenPayload => {
    const payload = jwt.verify(token, getAccessSecret(), { algorithms: ["HS256"] });
    if (typeof payload === "string" || payload.aud !== undefined || typeof payload.userId !== "string" || typeof payload.username !== "string") {
        throw new Error("Invalid social access token");
    }
    return payload as TokenPayload;
};

export const generateAdminAccessToken = (userId: string): string => {
    return jwt.sign({}, getAccessSecret(), {
        subject: userId,
        audience: ADMIN_AUDIENCE,
        expiresIn: ADMIN_SESSION_SECONDS,
    });
};

export const verifyAdminAccessToken = (token: string): string => {
    const payload = jwt.verify(token, getAccessSecret(), {
        algorithms: ["HS256"],
        audience: ADMIN_AUDIENCE,
    });
    if (typeof payload === "string" || !payload.sub) throw new Error("Invalid admin access token");
    return payload.sub;
};

export const verifyRefreshToken = (token: string): TokenPayload => {
    return jwt.verify(token, getRefreshSecret()) as TokenPayload;
};
