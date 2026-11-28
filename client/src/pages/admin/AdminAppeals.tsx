import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { isAxiosError } from "axios";
import { Link } from "react-router-dom";
import { adminApi } from "../../api/admin";
import { Pagination } from "../../components/Pagination";
import { actionLabels, decisionLabels, isWarningAction } from "../../lib/moderation-labels";
import type { AppealDecision, AppealStatus, ModerationHistoryItem } from "../../lib/moderation-labels";
import { attachmentUrl } from "../../lib/report-evidence";
import type { AccountSuspension } from "../../types";
import { ModerationHistory } from "./ModerationForm";
import { AnalysisPanel } from "./AdminReports";
import type { AnalysisState, ReportAnalysis } from "./AdminReports";
import { AdminDetailDialog } from "./AdminDetailDialog";

type AdminAccess = { accessToken: string; onSignOut: () => void };
type AppealRow = AppealStatus & { action: Pick<ModerationHistoryItem, "type"> & { targetUser: { username: string } } };
type AppealDetail = AppealRow & {
    explanation: string;
    supportingInfo: string | null;
    canReview: boolean;
    canCorrect: boolean;
    canReplaceSuspension: boolean;
    decisionVersion: number;
    decisions: (ModerationHistoryItem & { admin: { username: string } })[];
    suspension: AccountSuspension | null;
    reviewer: { username: string } | null;
    history: ModerationHistoryItem[];
    action: ModerationHistoryItem & AppealRow["action"] & {
        admin: { username: string };
        targetUserId: string;
        report: {
            id: string; type: "USER" | "POST"; reason: string; description: string | null; content: string | null;
            analysisState: AnalysisState; aiAnalysis: ReportAnalysis | null; postMediaUrls: string[];
        } | null;
    };
};
type AppealPage = { appeals: AppealRow[]; total: number; page: number; pageSize: number };
const fieldClass = "mt-1 block w-full rounded-lg border border-[#303948] bg-[#0d1117] px-3 py-2 text-slate-100";
const headers = (token: string) => ({ Authorization: `Bearer ${token}` });

function AppealReview({ id, accessToken, onSignOut, onSaved }: AdminAccess & { id: string; onSaved: () => void }) {
    const [appeal, setAppeal] = useState<AppealDetail | null>(null);
    const [revision, setRevision] = useState(0);
    const [loadError, setLoadError] = useState("");
    const [error, setError] = useState("");
    const [decision, setDecision] = useState<AppealDecision | "REASON_ONLY" | "">("");
    const [correcting, setCorrecting] = useState(false);
    const [duration, setDuration] = useState(1);
    const [reason, setReason] = useState("");
    const [confirmed, setConfirmed] = useState(false);
    const [saving, setSaving] = useState(false);
    const decisionField = useRef<HTMLSelectElement>(null);
    const endpoint = `/admin/appeals/${encodeURIComponent(id)}`;

    useEffect(() => {
        const controller = new AbortController();
        adminApi.get<AppealDetail>(endpoint, { signal: controller.signal, headers: headers(accessToken) }).then(({ data }) => {
            if (!controller.signal.aborted) setAppeal(data);
        }).catch((cause: unknown) => {
            if (controller.signal.aborted) return;
            if (isAxiosError(cause) && [401, 403].includes(cause.response?.status ?? 0)) onSignOut();
            else setLoadError("Couldn’t load this appeal.");
        });
        return () => controller.abort();
    }, [accessToken, endpoint, onSignOut, revision]);

    useEffect(() => {
        if (correcting) decisionField.current?.focus();
    }, [correcting]);

    function refresh() {
        setLoadError("");
        setRevision((value) => value + 1);
    }

    const action = appeal?.action;
    const suspensionAction = action?.type === "SUSPEND_TEMPORARY" || action?.type === "SUSPEND_PERMANENT";
    const independentReview = appeal?.canReview || appeal?.canCorrect;
    const choices: AppealDecision[] = [];
    if (appeal && action && independentReview) {
        if (!appeal.decision) choices.push("UPHOLD");
        if (!appeal.decision || appeal.decision === "UPHOLD") {
            if (action.type === "HIDE_POST") choices.push("RESTORE_POST");
            if (isWarningAction(action.type)) choices.push("REDUCE_PENALTY");
        }
        if (appeal.canReplaceSuspension) choices.push("REDUCE_PENALTY", "RESTORE_ACCOUNT");
    }
    if (appeal?.canReplaceSuspension) choices.push("REPLACE_WITH_WARNING");
    const showForm = appeal && (appeal.decision ? correcting && (appeal.canCorrect || appeal.canReplaceSuspension) : choices.length > 0);

    function openCorrection() {
        setDecision(appeal?.canCorrect ? "REASON_ONLY" : "REPLACE_WITH_WARNING");
        setReason(appeal?.canCorrect ? appeal.decisionReason ?? "" : "");
        setConfirmed(false);
        setError("");
        setCorrecting(true);
    }

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const outcome = decision === "REASON_ONLY" ? appeal?.decision : decision;
        if (!outcome || !confirmed || !reason.trim() || saving) return;
        setSaving(true);
        setError("");
        try {
            const { data } = await adminApi.patch<Pick<AppealStatus, "decision" | "decidedAt"> & { decisionVersion: number }>(`${endpoint}/decision`, {
                decision: outcome, reason, confirmedEvidenceReview: confirmed,
                ...(correcting ? { expectedDecisionVersion: appeal?.decisionVersion } : {}),
                ...(decision === "REDUCE_PENALTY" && suspensionAction ? { durationDays: duration } : {}),
            }, { headers: headers(accessToken) });
            setAppeal((previous) => previous && {
                ...previous, ...data, canReview: false, canCorrect: Boolean(independentReview),
                canReplaceSuspension: previous.canReplaceSuspension && (outcome === "UPHOLD" || outcome === "REDUCE_PENALTY"),
                decisionReason: reason.trim(),
            });
            setCorrecting(false);
            refresh();
            onSaved();
        } catch (cause) {
            const response = isAxiosError<{ error?: string }>(cause) ? cause.response : undefined;
            if (response?.status === 401) onSignOut();
            else {
                setError(response && response.status < 500 ? response.data.error || "Couldn’t save the decision." : "Couldn’t save the decision.");
                if (response?.status === 409) {
                    setConfirmed(false);
                    refresh();
                }
            }
        } finally {
            setSaving(false);
        }
    }

    return (
        <>
            {loadError && <p role="alert" className="text-sm text-rose-300">{loadError} <button type="button" onClick={refresh} className="underline">Retry</button></p>}
            {!appeal && !loadError && <p role="status" className="text-sm text-slate-400">Loading appeal…</p>}
            {appeal && action && (
                <div className="space-y-5 break-words text-sm">
                    <div>
                        <p className="font-semibold">{actionLabels[action.type]} · @{action.targetUser.username}</p>
                        <p className="text-slate-400">Original decision by @{action.admin.username} · {new Date(action.createdAt).toLocaleString()}</p>
                        <p className="mt-2 whitespace-pre-wrap">{action.reason}</p>
                        <Link to={`/admin/users?user=${encodeURIComponent(action.targetUserId)}`}
                            className="mt-2 inline-block font-semibold text-sky-300 underline">Manage account</Link>
                    </div>
                    {!independentReview && (
                        <p className="rounded-lg border border-amber-900 bg-amber-950/30 p-3 text-amber-200">
                            {appeal.canReplaceSuspension
                                ? "You can replace the suspension you issued with a warning. Other decisions require a different administrator."
                                : `A different administrator must ${appeal.decision ? "correct" : "decide"} this appeal.`}
                        </p>
                    )}
                    {appeal.decision && (
                        <section className="rounded-lg border border-[#303948] p-4">
                            <h3 className="font-semibold">{decisionLabels[appeal.decision]}</h3>
                            <p className="mt-2 whitespace-pre-wrap">{appeal.decisionReason}</p>
                            {appeal.reviewer && <p className="mt-2 text-slate-400">Reviewed by @{appeal.reviewer.username}</p>}
                            {(appeal.canCorrect || appeal.canReplaceSuspension) && !correcting && (
                                <button type="button" onClick={openCorrection} className="mt-3 font-semibold text-sky-300 underline">Correct decision</button>
                            )}
                        </section>
                    )}
                    <section>
                        <h3 className="mb-1 font-semibold">Appeal explanation</h3>
                        <p className="whitespace-pre-wrap">{appeal.explanation}</p>
                        {appeal.supportingInfo && <><h3 className="mb-1 mt-3 font-semibold">Supporting information</h3><p className="whitespace-pre-wrap">{appeal.supportingInfo}</p></>}
                        {!appeal.decision && showForm && (
                            <button type="button" onClick={() => decisionField.current?.focus()}
                                className="mt-3 font-semibold text-sky-300 underline">Go to decision</button>
                        )}
                    </section>
                    <section className="rounded-lg border border-[#303948] p-4">
                        <h3 className="mb-2 font-semibold">Original report</h3>
                        {action.report ? (
                            <>
                                <p className="font-semibold">{action.report.reason}</p>
                                {action.report.description && <p className="my-2 whitespace-pre-wrap">{action.report.description}</p>}
                                <p className="my-2 whitespace-pre-wrap text-slate-400">{action.report.content || "No text captured."}</p>
                                {action.report.postMediaUrls.length > 0 && <ul className="mb-3">
                                    {action.report.postMediaUrls.map((url, index) => {
                                        const href = attachmentUrl(url);
                                        return <li key={index}>{href
                                            ? <a href={href} target="_blank" rel="noreferrer" className="text-sky-300 underline">Open attachment {index + 1} (new tab)</a>
                                            : "Attachment unavailable"}</li>;
                                    })}
                                </ul>}
                                <AnalysisPanel report={action.report} onRefresh={refresh} />
                            </>
                        ) : <p className="text-slate-400">This action did not originate from a report.</p>}
                    </section>
                    {showForm && (
                        <form onSubmit={submit} aria-busy={saving} className="space-y-3 rounded-lg border border-[#303948] p-4">
                            {correcting && <p className="text-slate-300">Corrections stay in the audit history. Use a new moderation action if a new penalty is warranted.</p>}
                            <label className="block font-semibold">Decision
                                <select ref={decisionField} required value={decision} className={`${fieldClass} scroll-mt-20`} disabled={saving}
                                    onChange={(event) => setDecision(event.target.value as AppealDecision | "REASON_ONLY" | "")}>
                                    <option value="">Choose a decision</option>
                                    {correcting && appeal.canCorrect && <option value="REASON_ONLY">Keep outcome and correct the reason</option>}
                                    {choices.map((item) => <option key={item} value={item}>{item === "UPHOLD" ? "Uphold decision"
                                        : item === "REDUCE_PENALTY" ? isWarningAction(action.type) ? "Withdraw warning" : "Reduce suspension"
                                        : item === "REPLACE_WITH_WARNING" ? "Revoke suspension and issue warning"
                                        : item === "RESTORE_ACCOUNT" ? "Restore account" : "Restore post"}</option>)}
                                </select>
                            </label>
                            {decision === "REDUCE_PENALTY" && suspensionAction && (
                                <label className="block font-semibold">New suspension duration
                                    <select value={duration} className={fieldClass} disabled={saving} onChange={(event) => setDuration(Number(event.target.value))}>
                                        <option value={1}>1 day</option><option value={7}>7 days</option><option value={30}>30 days</option>
                                    </select>
                                </label>
                            )}
                            <label className="block font-semibold">Reason shared with the appellant
                                <textarea required rows={3} maxLength={1000} value={reason} className={fieldClass} disabled={saving} onChange={(event) => setReason(event.target.value)} />
                            </label>
                            {decision === "REPLACE_WITH_WARNING" && (
                                <p className="text-slate-300">This immediately restores account access and uses the reason above as the warning.</p>
                            )}
                            <label className="flex items-start gap-2">
                                <input type="checkbox" required checked={confirmed} disabled={saving} onChange={(event) => setConfirmed(event.target.checked)} />
                                {independentReview ? "I reviewed the original evidence and the appellant’s explanation independently."
                                    : "I reviewed the appeal and confirm replacing the suspension with a warning."}
                            </label>
                            {error && <p role="alert" className="text-rose-300">{error}</p>}
                            <button type="submit" disabled={saving || !decision || !reason.trim() || !confirmed ||
                                (decision === "REASON_ONLY" && reason.trim() === appeal.decisionReason)}
                                className="rounded-lg bg-accent-blue px-4 py-2 font-semibold text-black disabled:opacity-50">{saving ? "Saving…" : correcting ? "Save correction" : "Record decision"}</button>
                            {correcting && <button type="button" disabled={saving} onClick={() => setCorrecting(false)} className="ml-3 font-semibold text-slate-300">Cancel correction</button>}
                        </form>
                    )}
                    {appeal.decisions.length > 1 && <section>
                        <h3 className="mb-2 font-semibold">Appeal decision history</h3>
                        <ul className="space-y-2">
                            {appeal.decisions.map((entry) => <li key={entry.id} className="rounded-lg border border-[#303948] p-3">
                                <p className="font-semibold">{actionLabels[entry.type]} · @{entry.admin.username}</p>
                                <p className="whitespace-pre-wrap">{entry.reason}</p>
                                <time dateTime={entry.createdAt} className="text-xs text-slate-400">{new Date(entry.createdAt).toLocaleString()}</time>
                            </li>)}
                        </ul>
                    </section>}
                    <ModerationHistory entries={appeal.history} />
                </div>
            )}
        </>
    );
}

export function AdminAppeals({ accessToken, onSignOut }: AdminAccess) {
    const [result, setResult] = useState<AppealPage | null>(null);
    const [status, setStatus] = useState("pending");
    const [page, setPage] = useState(1);
    const [revision, setRevision] = useState(0);
    const [selected, setSelected] = useState<string | null>(null);
    const [error, setError] = useState("");

    useEffect(() => {
        const controller = new AbortController();
        adminApi.get<AppealPage>("/admin/appeals", { params: { page, status }, signal: controller.signal, headers: headers(accessToken) }).then(({ data }) => {
            if (!controller.signal.aborted) setResult(data);
        }).catch((cause: unknown) => {
            if (controller.signal.aborted) return;
            if (isAxiosError(cause) && [401, 403].includes(cause.response?.status ?? 0)) onSignOut();
            else setError("Couldn’t load appeals.");
        });
        return () => controller.abort();
    }, [accessToken, onSignOut, page, revision, status]);

    function reload() {
        setPage(1);
        setResult(null);
        setError("");
        setRevision((value) => value + 1);
    }

    return (
        <>
            <h1 className="mb-5 text-3xl font-bold text-white">Appeals</h1>
            <label className="mb-4 block max-w-48 text-sm font-semibold">Status
                <select value={status} className={fieldClass} onChange={(event) => { setStatus(event.target.value); reload(); }}>
                    <option value="pending">Pending</option><option value="decided">Decided</option><option value="all">All appeals</option>
                </select>
            </label>
            {error && <p role="alert" className="text-sm text-rose-300">{error} <button type="button" onClick={reload} className="underline">Retry</button></p>}
            {!error && !result && <p role="status" className="text-sm text-slate-400">Loading appeals…</p>}
            {result && (
                <>
                    {result.appeals.length ? <ul className="divide-y divide-[#303948] rounded-xl border border-[#303948] bg-[#13171f]">
                        {result.appeals.map((appeal) => (
                            <li key={appeal.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                                <div><p className="font-semibold">@{appeal.action.targetUser.username} · {actionLabels[appeal.action.type]}</p>
                                    <p className="text-slate-400">{appeal.decision ? decisionLabels[appeal.decision] : "Pending"} · {new Date(appeal.createdAt).toLocaleString()}</p></div>
                                <button type="button" className="font-semibold text-sky-300 underline" onClick={() => setSelected(appeal.id)}>Review appeal</button>
                            </li>
                        ))}
                    </ul> : <p className="text-sm text-slate-400">No appeals match this filter.</p>}
                    <Pagination currentPage={page} totalPages={Math.ceil(result.total / result.pageSize)} ariaLabel="Admin appeal pages"
                        onPageChange={(next) => { if (page !== next) { setResult(null); setPage(next); } }} />
                </>
            )}
            {selected && <AdminDetailDialog title="Appeal review" onClose={() => setSelected(null)}>
                <AppealReview key={selected} id={selected} accessToken={accessToken} onSignOut={onSignOut} onSaved={reload} />
            </AdminDetailDialog>}
        </>
    );
}
