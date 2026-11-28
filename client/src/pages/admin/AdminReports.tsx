import { useEffect, useId, useRef, useState } from "react";
import { isAxiosError } from "axios";
import { adminApi } from "../../api/admin";
import { attachmentUrl } from "../../lib/report-evidence";
import { Pagination } from "../../components/Pagination";
import { ModerationForm, ModerationHistory } from "./ModerationForm";
import type { ModerationAction, ModerationHistoryItem } from "../../lib/moderation-labels";

const statuses = {
    PENDING: "Pending",
    UNDER_REVIEW: "Under review",
    RESOLVED: "Resolved",
    DISMISSED: "Dismissed",
} as const;
type ReportStatus = keyof typeof statuses;
type ReportType = "USER" | "POST";
export type AnalysisState = "QUEUED" | "PROCESSING" | "READY" | "UNAVAILABLE";
type RiskLevel = "LOW" | "MEDIUM" | "HIGH";
export type ReportAnalysis = {
    summary: string;
    potentialViolations: string[];
    evidence: { source: "REPORTED_CONTENT" | "REPORTER_EXPLANATION"; quote: string }[];
    credibility: "CREDIBLE" | "INCONCLUSIVE" | "POTENTIALLY_ABUSIVE";
    reportingPattern: string;
    riskLevel: RiskLevel;
    suggestedAction: string;
    limitations: string[];
};
type ReportSummary = {
    id: string;
    type: ReportType;
    status: ReportStatus;
    reason: string;
    createdAt: string;
};
type ReportRow = ReportSummary & {
    targetUsername: string;
    reporter: { username: string };
    analysisState: AnalysisState;
    aiRisk: RiskLevel | null;
};
type ReportDetail = ReportRow & {
    targetId: string;
    description: string | null;
    content: string | null;
    postDeleted: boolean;
    postHidden: boolean;
    postMediaUrls: string[];
    relatedReports: ReportSummary[];
    aiAnalysis: ReportAnalysis | null;
    moderationHistory: ModerationHistoryItem[];
};
type ReportPage = { reports: ReportRow[]; total: number; page: number; pageSize: number };
type AdminAccess = { accessToken: string; onSignOut: () => void };

const filterStyle = "mt-1.5 block rounded-lg border border-[#303948] bg-[#13171f] px-3 py-2 text-slate-100";
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const reportTypeLabel = (type: ReportType) => type === "USER" ? "User" : "Post";
const authHeaders = (token: string) => ({ Authorization: `Bearer ${token}` });
const riskLabels = { LOW: "Low", MEDIUM: "Medium", HIGH: "High" };
const credibilityLabels = { CREDIBLE: "Credible", INCONCLUSIVE: "Inconclusive", POTENTIALLY_ABUSIVE: "Potentially abusive" };
const analysisLabels = { QUEUED: "Queued", PROCESSING: "Analyzing", READY: "Ready", UNAVAILABLE: "Unavailable" };

function isAuthFailure(cause: unknown) {
    return isAxiosError(cause) && (cause.response?.status === 401 || cause.response?.status === 403);
}

export function AnalysisPanel({ report, onRefresh }: { report: Pick<ReportDetail, "analysisState" | "aiAnalysis">; onRefresh: () => void }) {
    const analysis = report.analysisState === "READY" ? report.aiAnalysis : null;
    return (
        <section className="rounded-lg border border-[#303948] bg-[#0d1117] p-4 text-sm break-words">
            <h3 className="mb-2 font-semibold text-white">AI analysis</h3>
            {analysis ? (
                <>
                    <p className="mb-4 text-slate-400">Use this assessment to guide human review. Verify the original evidence before making a decision.</p>
                    <dl className="space-y-3">
                        <div><dt className="font-semibold">Risk level</dt><dd>{riskLabels[analysis.riskLevel]}</dd></div>
                        <div><dt className="font-semibold">Credibility</dt><dd>{credibilityLabels[analysis.credibility]}</dd></div>
                        <div><dt className="font-semibold">Complaint summary</dt><dd>{analysis.summary}</dd></div>
                        <div>
                            <dt className="font-semibold">Potential violations</dt>
                            <dd>{analysis.potentialViolations.length ? analysis.potentialViolations.join(", ") : "None identified."}</dd>
                        </div>
                        <div>
                            <dt className="font-semibold">Evidence excerpts</dt>
                            <dd>{analysis.evidence.length ? (
                                <ul className="space-y-2">
                                    {analysis.evidence.map(({ source, quote }, index) => (
                                        <li key={index}><span className="text-slate-400">{source === "REPORTED_CONTENT" ? "Reported content" : "Reporter explanation"}</span> · <q className="whitespace-pre-wrap">{quote}</q></li>
                                    ))}
                                </ul>
                            ) : "No excerpts identified."}</dd>
                        </div>
                        <div><dt className="font-semibold">Reporting patterns</dt><dd>{analysis.reportingPattern}</dd></div>
                        <div><dt className="font-semibold">Suggested action</dt><dd>{analysis.suggestedAction}</dd></div>
                        <div>
                            <dt className="font-semibold">Limitations</dt>
                            <dd><ul className="list-disc pl-5">{analysis.limitations.map((item, index) => <li key={index}>{item}</li>)}</ul></dd>
                        </div>
                    </dl>
                </>
            ) : report.analysisState === "QUEUED" || report.analysisState === "PROCESSING" ? (
                <div className="flex flex-wrap items-center gap-3 text-slate-300">
                    <p>{analysisLabels[report.analysisState]}. You can review the evidence now.</p>
                    <button type="button" onClick={onRefresh} className="font-semibold text-sky-300 underline">Refresh analysis</button>
                </div>
            ) : <p className="text-slate-300">AI analysis unavailable. Continue with manual review.</p>}
        </section>
    );
}

function ReportDetails({ id, accessToken, onSignOut, onClose, onReview }: AdminAccess & {
    id: string;
    onClose: () => void;
    onReview: () => void;
}) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const titleId = useId();
    const [report, setReport] = useState<ReportDetail | null>(null);
    const [loadError, setLoadError] = useState("");
    const [reviewError, setReviewError] = useState("");
    const [saving, setSaving] = useState(false);
    const [revision, setRevision] = useState(0);
    const endpoint = `/admin/reports/${encodeURIComponent(id)}`;

    useEffect(() => {
        const dialog = dialogRef.current;
        dialog?.showModal();
        return () => dialog?.close();
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        adminApi.get<ReportDetail>(endpoint, {
            headers: authHeaders(accessToken), signal: controller.signal,
        }).then(({ data }) => {
            if (!controller.signal.aborted) setReport(data);
        }).catch((cause: unknown) => {
            if (controller.signal.aborted) return;
            if (isAuthFailure(cause)) onSignOut();
            else setLoadError("Couldn’t load this report. Close the panel and try again.");
        });
        return () => controller.abort();
    }, [accessToken, endpoint, onSignOut, revision]);

    function refreshDetail() {
        setLoadError("");
        setRevision((value) => value + 1);
    }

    function onModerated() {
        refreshDetail();
        onReview();
    }

    async function startReview() {
        setSaving(true);
        setReviewError("");
        try {
            await adminApi.patch(`${endpoint}/review`, null, { headers: authHeaders(accessToken) });
            setReport((previous) => previous && { ...previous, status: "UNDER_REVIEW" });
            onReview();
        } catch (cause) {
            if (isAuthFailure(cause)) onSignOut();
            else if (isAxiosError(cause) && cause.response?.status === 409) {
                setReviewError("This report’s status has changed. Reopen it to see the current status.");
                onReview();
            } else setReviewError("Couldn’t start review. Try again.");
        } finally {
            setSaving(false);
        }
    }

    return (
        <dialog ref={dialogRef} aria-labelledby={titleId}
            className="m-0 ml-auto h-dvh max-h-none w-full max-w-xl overflow-y-auto border-l border-[#303948] bg-[#13171f] p-5 text-slate-200 backdrop:bg-black/70 sm:p-8"
            onCancel={(event) => {
                event.preventDefault();
                if (!saving) onClose();
            }}>
            <div className="mb-6 flex items-center justify-between gap-4">
                <h2 id={titleId} className="text-xl font-bold text-white">Report details</h2>
                <button type="button" onClick={onClose} disabled={saving}
                    className="rounded-lg border border-[#303948] px-3 py-2 text-sm hover:bg-slate-800 disabled:opacity-50">Close</button>
            </div>
            {loadError && <p role="alert" className="text-sm text-rose-300">{loadError}</p>}
            {!report && !loadError && <p role="status" className="text-sm text-slate-400">Loading report…</p>}
            {report && (
                <div className="space-y-6">
                    <dl className="grid grid-cols-2 gap-4 break-words text-sm">
                        <div><dt className="text-slate-400">Report ID</dt><dd className="font-mono">{report.id}</dd></div>
                        <div><dt className="text-slate-400">Status</dt><dd aria-live="polite">{statuses[report.status]}</dd></div>
                        <div><dt className="text-slate-400">Target</dt><dd>{reportTypeLabel(report.type)} · @{report.targetUsername}</dd></div>
                        <div><dt className="text-slate-400">Target ID</dt><dd className="font-mono">{report.targetId}</dd></div>
                        <div><dt className="text-slate-400">Reported by</dt><dd>@{report.reporter.username}</dd></div>
                        <div><dt className="text-slate-400">Reason</dt><dd>{report.reason}</dd></div>
                        <div><dt className="text-slate-400">Submitted</dt><dd>{dateTime.format(new Date(report.createdAt))}</dd></div>
                    </dl>
                    <section>
                        <h3 className="mb-2 font-semibold text-white">Reporter’s explanation</h3>
                        <p className="whitespace-pre-wrap break-words text-sm">{report.description || "No explanation provided."}</p>
                    </section>
                    <section className="rounded-lg border border-[#303948] bg-[#0d1117] p-4">
                        <h3 className="mb-2 font-semibold text-white">{report.type === "POST" ? "Post at time of report" : "Profile bio at time of report"}</h3>
                        {report.postDeleted && <p className="mb-2 text-sm text-amber-200">The original post was deleted.</p>}
                        {report.postHidden && <p className="mb-2 text-sm text-amber-200">The post is hidden from public view.</p>}
                        <p className="whitespace-pre-wrap break-words text-sm">{report.content || (report.type === "POST" ? "This post had no text." : "This profile had no bio.")}</p>
                        {report.postMediaUrls.length > 0 && (
                            <ul className="mt-3 space-y-1 text-sm">
                                {report.postMediaUrls.map((url, index) => {
                                    const href = attachmentUrl(url);
                                    return <li key={`${index}-${url}`}>{href
                                        ? <a href={href} target="_blank" rel="noreferrer" className="text-sky-300 underline">Open attachment {index + 1} (new tab)</a>
                                        : <span className="text-slate-400">Attachment {index + 1} unavailable</span>}</li>;
                                })}
                            </ul>
                        )}
                    </section>
                    <section>
                        <h3 className="mb-2 font-semibold text-white">Recent reports about this account</h3>
                        {report.relatedReports.length ? (
                            <ul className="divide-y divide-[#303948] text-sm">
                                {report.relatedReports.map((related) => (
                                    <li key={related.id} className="flex flex-wrap justify-between gap-1 py-2">
                                        <span>{reportTypeLabel(related.type)} · {related.reason}</span>
                                        <span className="text-slate-400">{statuses[related.status]} · {dateTime.format(new Date(related.createdAt))}</span>
                                    </li>
                                ))}
                            </ul>
                        ) : <p className="text-sm text-slate-400">No related reports.</p>}
                    </section>
                    <AnalysisPanel report={report} onRefresh={refreshDetail} />
                    <ModerationHistory entries={report.moderationHistory} />
                    {reviewError && <p role="alert" className="text-sm text-rose-300">{reviewError}</p>}
                    {report.status === "PENDING" && (
                        <button type="button" onClick={startReview} disabled={saving}
                            className="rounded-lg bg-accent-blue px-4 py-2.5 text-sm font-semibold text-black disabled:opacity-50">
                            {saving ? "Starting review…" : "Mark under review"}
                        </button>
                    )}
                    {(report.status === "PENDING" || report.status === "UNDER_REVIEW") && (
                        <ModerationForm accessToken={accessToken} target={{ reportId: report.id }}
                            actions={[
                                "DISMISS", "WARN", "SUSPEND_TEMPORARY", "SUSPEND_PERMANENT",
                                ...(report.type === "POST" && !report.postDeleted && !report.postHidden ? ["HIDE_POST" as ModerationAction] : []),
                            ]} onSaved={onModerated} onSignOut={onSignOut} />
                    )}
                    {report.postHidden && (
                        <ModerationForm accessToken={accessToken} target={{ postId: report.targetId }}
                            actions={["RESTORE_POST"]} onSaved={onModerated} onSignOut={onSignOut} />
                    )}
                </div>
            )}
        </dialog>
    );
}

export function AdminReports({ accessToken, onSignOut }: AdminAccess) {
    const [status, setStatus] = useState("");
    const [type, setType] = useState("");
    const [page, setPage] = useState(1);
    const [revision, setRevision] = useState(0);
    const [result, setResult] = useState<ReportPage | null>(null);
    const [error, setError] = useState("");
    const [selected, setSelected] = useState<string | null>(null);

    useEffect(() => {
        const controller = new AbortController();
        adminApi.get<ReportPage>("/admin/reports", {
            headers: authHeaders(accessToken), signal: controller.signal,
            params: { page, ...(status && { status }), ...(type && { type }) },
        }).then(({ data }) => {
            if (!controller.signal.aborted) setResult(data);
        }).catch((cause: unknown) => {
            if (controller.signal.aborted) return;
            if (isAuthFailure(cause)) onSignOut();
            else setError("Couldn’t load reports.");
        });
        return () => controller.abort();
    }, [accessToken, onSignOut, page, revision, status, type]);

    function changePage(next: number) {
        if (next === page) return;
        setResult(null);
        setError("");
        setPage(next);
    }

    function reload() {
        setResult(null);
        setError("");
        setPage(1);
        setRevision((previous) => previous + 1);
    }

    return (
        <>
            <div className="mb-6 flex items-center justify-between gap-3">
                <h1 className="text-3xl font-bold tracking-tight text-white">Reports</h1>
                <button type="button" onClick={() => {
                    setError("");
                    setRevision((value) => value + 1);
                }} className="rounded-lg border border-[#303948] px-3 py-2 text-sm font-semibold text-sky-300 hover:bg-slate-800">Refresh queue</button>
            </div>
            <div className="mb-5 flex flex-wrap gap-4">
                <label className="text-sm font-medium">
                    Status
                    <select className={filterStyle} value={status} onChange={(event) => { setStatus(event.target.value); reload(); }}>
                        <option value="">All statuses</option>
                        {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                </label>
                <label className="text-sm font-medium">
                    Report type
                    <select className={filterStyle} value={type} onChange={(event) => { setType(event.target.value); reload(); }}>
                        <option value="">All report types</option>
                        <option value="USER">User reports</option>
                        <option value="POST">Post reports</option>
                    </select>
                </label>
            </div>
            {error && (
                <div role="alert" className="flex items-center gap-3 rounded-lg border border-rose-900 p-4 text-sm text-rose-200">
                    <p>{error}</p><button type="button" onClick={reload} className="font-semibold underline">Try again</button>
                </div>
            )}
            {!error && !result && <p role="status" className="text-sm text-slate-400">Loading reports…</p>}
            {result && (
                <>
                    <p role="status" className="mb-3 text-sm text-slate-400">{result.total.toLocaleString()} {result.total === 1 ? "report" : "reports"}</p>
                    {result.reports.length ? (
                        <div className="overflow-x-auto rounded-xl border border-[#242b35] bg-[#13171f]" tabIndex={0} role="region" aria-label="Reports table">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-[#1e2430] text-slate-300">
                                    <tr>
                                        {["Report ID", "Target", "Reason", "Reported by", "Submitted", "AI risk", "Status", "Action"].map((heading) => (
                                            <th key={heading} scope="col" className="whitespace-nowrap px-4 py-3 font-semibold">{heading}</th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#242b35]">
                                    {result.reports.map((row) => (
                                        <tr key={row.id}>
                                            <td className="px-4 py-3 font-mono text-xs text-slate-400">{row.id}</td>
                                            <td className="px-4 py-3"><span className="block text-xs text-slate-400">{reportTypeLabel(row.type)}</span>@{row.targetUsername}</td>
                                            <td className="min-w-32 px-4 py-3">{row.reason}</td>
                                            <td className="px-4 py-3">@{row.reporter.username}</td>
                                            <td className="whitespace-nowrap px-4 py-3 text-slate-300">{dateTime.format(new Date(row.createdAt))}</td>
                                            <td className="whitespace-nowrap px-4 py-3 text-slate-300">{row.aiRisk ? riskLabels[row.aiRisk] : analysisLabels[row.analysisState]}</td>
                                            <td className="whitespace-nowrap px-4 py-3">{statuses[row.status]}</td>
                                            <td className="px-4 py-3">
                                                <button type="button" onClick={() => setSelected(row.id)}
                                                    aria-label={`Review report ${row.id}`}
                                                    className="rounded-lg border border-[#303948] px-3 py-1.5 font-semibold text-sky-300 hover:bg-slate-800">Review</button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : <p className="rounded-xl border border-[#242b35] p-5 text-sm text-slate-400">No reports match these filters.</p>}
                    <Pagination currentPage={result.page} totalPages={Math.ceil(result.total / result.pageSize)}
                        onPageChange={changePage} ariaLabel="Report queue pagination" />
                </>
            )}
            {selected && <ReportDetails key={selected} id={selected} accessToken={accessToken} onSignOut={onSignOut}
                onClose={() => setSelected(null)} onReview={reload} />}
        </>
    );
}
