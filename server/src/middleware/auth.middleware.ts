import type { Request, Response, NextFunction } from "express";
import { verifyAccessToken, type TokenPayload } from "../lib/jwt.js";
import { accountSuspension, getSocialSession } from "../lib/account-status.js";


export interface AuthenticatedRequest extends Request {
    user?: TokenPayload;
    suspension?: ReturnType<typeof accountSuspension>;
}

function authenticate({ optional = false, allowSuspended = false } = {}) {
    return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
        const token = req.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
        if (!token) {
            if (optional) return next();
            return res.status(401).json({ error: "Access Token required" });
        }

        let decoded: TokenPayload;
        try {
            decoded = verifyAccessToken(token);
        } catch {
            if (optional) return next();
            return res.status(403).json({ error: "Invalid or expired access token" });
        }
        const session = await getSocialSession(decoded);
        if (!session) return res.status(401).json({ error: "Session revoked. Sign in again." });
        if (session.suspension && !allowSuspended) {
            return res.status(403).json({ error: "Account suspended.", code: "ACCOUNT_SUSPENDED" });
        }
        req.user = decoded;
        req.suspension = session.suspension;
        return next();
    };
}

export const authenticateToken = authenticate();
export const optionalAuthenticateToken = authenticate({ optional: true });
export const authenticateAccountOwner = authenticate({ allowSuspended: true });
