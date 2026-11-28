import { Router } from "express";
import { getAdminOverview } from "../controllers/admin.controller.js";
import { getAdminReport, listAdminReports, startReportReview } from "../controllers/admin-reports.controller.js";
import { requireAdmin } from "../middleware/admin.middleware.js";
import { getModerationUser, listModerationUsers, performModeration } from "../controllers/moderation.controller.js";
import { decideAppeal, getAdminAppeal, listAdminAppeals, listModerationActivity } from "../controllers/appeal.controller.js";

const adminRouter = Router();

adminRouter.use(requireAdmin);
adminRouter.get("/overview", getAdminOverview);
adminRouter.get("/reports", listAdminReports);
adminRouter.get("/reports/:reportId", getAdminReport);
adminRouter.patch("/reports/:reportId/review", startReportReview);
adminRouter.get("/users", listModerationUsers);
adminRouter.get("/users/:userId", getModerationUser);
adminRouter.post("/moderation", performModeration);
adminRouter.get("/appeals", listAdminAppeals);
adminRouter.get("/appeals/:appealId", getAdminAppeal);
adminRouter.patch("/appeals/:appealId/decision", decideAppeal);
adminRouter.get("/activity", listModerationActivity);

export default adminRouter;
