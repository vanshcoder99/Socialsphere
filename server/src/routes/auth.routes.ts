import { Router } from "express";
import { changePassword, getAccountStatus, getCurrentUser, googleAuth, loginUser, logoutUser, refreshAccessToken, registerUser } from "../controllers/auth.controller.js";
import { authenticateAccountOwner, authenticateToken } from "../middleware/auth.middleware.js";
import { loginAdmin } from "../controllers/admin.controller.js";
import { listOwnedAppeals, submitAppeal } from "../controllers/appeal.controller.js";


const authRouter = Router();

authRouter.post("/register",registerUser);
authRouter.post("/login",loginUser);
authRouter.post("/admin/login", loginAdmin);
authRouter.post("/logout",logoutUser);
authRouter.post("/refresh",refreshAccessToken);
authRouter.post("/google",googleAuth);

authRouter.get("/me", authenticateAccountOwner, getCurrentUser);
authRouter.get("/status", authenticateAccountOwner, getAccountStatus);
authRouter.get("/appeals", authenticateAccountOwner, listOwnedAppeals);
authRouter.post("/appeals", authenticateAccountOwner, submitAppeal);
authRouter.post("/password", authenticateToken, changePassword)

export default authRouter
