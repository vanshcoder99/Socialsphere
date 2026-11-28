import type { RequestHandler } from "express";
import { prisma } from "../index.js";
import { ReportStatus, ReportType } from "../generated/prisma/client.js";
import type { Prisma } from "../generated/prisma/client.js";

const PAGE_SIZE = 20;
const summarySelect = {
    id: true,
    type: true,
    status: true,
    reason: true,
    createdAt: true,
    targetUsername: true,
    analysisState: true,
    aiAnalysis: true,
    reporter: { select: { username: true } },
} satisfies Prisma.ReportSelect;
const newestFirst = [{ createdAt: "desc" }, { id: "desc" }] satisfies Prisma.ReportOrderByWithRelationInput[];

function analysisRisk(analysis: Prisma.JsonValue) {
    if (analysis && typeof analysis === "object" && !Array.isArray(analysis)) {
        const { riskLevel } = analysis;
        if (riskLevel === "LOW" || riskLevel === "MEDIUM" || riskLevel === "HIGH") return riskLevel;
    }
    return null;
}

export const listAdminReports: RequestHandler = async (req, res) => {
    const status = Object.values(ReportStatus).find((value) => value === req.query.status);
    const type = Object.values(ReportType).find((value) => value === req.query.type);
    const rawPage = req.query.page ?? "1";
    if (
        (req.query.status !== undefined && !status) || (req.query.type !== undefined && !type) ||
        typeof rawPage !== "string" || !/^[1-9][0-9]{0,5}$/.test(rawPage)
    ) {
        res.status(400).json({ error: "Invalid report filter or page." });
        return;
    }

    const page = Number(rawPage);
    const where = { ...(status ? { status } : {}), ...(type ? { type } : {}) };
    const [reports, total] = await Promise.all([
        prisma.report.findMany({ where, select: summarySelect, orderBy: newestFirst, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
        prisma.report.count({ where }),
    ]);
    res.json({
        reports: reports.map(({ aiAnalysis, ...summary }) => ({
            ...summary, aiRisk: summary.analysisState === "READY" ? analysisRisk(aiAnalysis) : null,
        })),
        total, page, pageSize: PAGE_SIZE,
    });
};

export const getAdminReport: RequestHandler<{ reportId: string }> = async (req, res) => {
    const report = await prisma.report.findUnique({
        where: { id: req.params.reportId },
        select: {
            ...summarySelect, targetId: true, targetUserId: true, description: true, content: true, postMediaUrls: true,
        },
    });
    if (!report) {
        res.status(404).json({ error: "Report not found." });
        return;
    }

    const [relatedReports, currentPost, moderationHistory] = await Promise.all([
        prisma.report.findMany({
            where: { targetUserId: report.targetUserId, id: { not: report.id } },
            select: { id: true, type: true, status: true, reason: true, createdAt: true },
            orderBy: newestFirst,
            take: 5,
        }),
        report.type === "POST" ? prisma.tweet.findUnique({ where: { id: report.targetId }, select: { hiddenAt: true } }) : null,
        prisma.moderationAction.findMany({
            where: { targetUserId: report.targetUserId },
            select: { id: true, type: true, reason: true, createdAt: true },
            orderBy: { createdAt: "desc" }, take: 10,
        }),
    ]);
    res.json({
        ...report,
        aiRisk: report.analysisState === "READY" ? analysisRisk(report.aiAnalysis) : null,
        relatedReports, postDeleted: report.type === "POST" && !currentPost,
        postHidden: Boolean(currentPost?.hiddenAt), moderationHistory,
    });
};

export const startReportReview: RequestHandler<{ reportId: string }> = async (req, res) => {
    const reportId = req.params.reportId;
    const started = await prisma.$transaction(async (tx) => {
        const updated = await tx.report.updateMany({ where: { id: reportId, status: "PENDING" }, data: { status: "UNDER_REVIEW" } });
        if (!updated.count) return false;
        const report = await tx.report.findUniqueOrThrow({
            where: { id: reportId }, select: { type: true, targetId: true, targetUserId: true },
        });
        await tx.moderationAction.create({
            data: {
                type: "REPORT_REVIEW_STARTED", reason: "Report opened for review.", adminId: res.locals.adminId,
                targetUserId: report.targetUserId, postId: report.type === "POST" ? report.targetId : null,
                reportId, previousStatus: "PENDING", newStatus: "UNDER_REVIEW",
            },
        });
        return true;
    });
    if (!started) {
        const existing = await prisma.report.findUnique({ where: { id: reportId }, select: { id: true } });
        if (!existing) {
            res.status(404).json({ error: "Report not found." });
            return;
        }
        res.status(409).json({ error: "This report is no longer pending. Reopen it to see its current status." });
        return;
    }
    res.json({ status: "UNDER_REVIEW" });
};
