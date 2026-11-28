import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { isAxiosError } from "axios";
import { api } from "../api/client";
import { actionLabels, decisionLabels, isWarningAction } from "../lib/moderation-labels";
import type { AppealStatus, ModerationHistoryItem } from "../lib/moderation-labels";
import { Pagination } from "./Pagination";

type Action = ModerationHistoryItem & { postId: string | null; appeal: AppealStatus | null };
type Page = { actions: Action[]; total: number; pageSize: number };

export function AccountAppeals({ revision }: { revision: number }) {
    const [result, setResult] = useState<Page | null>(null);
    const [page, setPage] = useState(1);
    const [reload, setReload] = useState(0);
    const [selected, setSelected] = useState<string | null>(null);
    const [explanation, setExplanation] = useState("");
    const [supportingInfo, setSupportingInfo] = useState("");
    const [sending, setSending] = useState(false);
    const [error, setError] = useState("");
    const [submitError, setSubmitError] = useState("");
    const [confirmation, setConfirmation] = useState("");
    const fieldClass = "mt-1 block w-full rounded-lg border border-border-dark bg-surface-input px-3 py-2";

    useEffect(() => {
        const controller = new AbortController();
        api.get<Page>("/auth/appeals", { params: { page }, signal: controller.signal }).then(({ data }) => {
            if (!controller.signal.aborted) setResult(data);
        }).catch(() => {
            if (!controller.signal.aborted) setError("Couldn’t load appeals.");
        });
        return () => controller.abort();
    }, [page, reload, revision]);

    function selectAction(actionId: string | null) {
        setSelected(actionId);
        setExplanation("");
        setSupportingInfo("");
        setSubmitError("");
    }

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!selected || sending || !explanation.trim()) return;
        setSending(true);
        setSubmitError("");
        try {
            const { data } = await api.post<{ appeal: AppealStatus }>("/auth/appeals", { actionId: selected, explanation, supportingInfo });
            setResult((previous) => previous && {
                ...previous, actions: previous.actions.map((item) => item.id === selected ? { ...item, appeal: data.appeal } : item),
            });
            setConfirmation("Your appeal was submitted and is awaiting review.");
            selectAction(null);
        } catch (cause) {
            const response = isAxiosError<{ error?: string }>(cause) ? cause.response : undefined;
            if (response?.status === 409) {
                selectAction(null);
                setReload((value) => value + 1);
            }
            setSubmitError(response && response.status < 500 ? response.data.error || "Couldn’t submit this appeal." : "Couldn’t submit this appeal.");
        } finally {
            setSending(false);
        }
    }

    return (
        <section className="mt-6" aria-labelledby="account-appeals">
            <h2 id="account-appeals" className="mb-3 text-lg font-semibold">Appeals</h2>
            {confirmation && <p role="status" className="mb-3 text-sm text-emerald-400">{confirmation}</p>}
            {submitError && <p role="alert" className="mb-3 text-sm text-red-400">{submitError}</p>}
            {error && <p role="alert" className="text-sm text-red-400">{error} <button type="button" className="font-semibold underline" onClick={() => {
                setError("");
                setReload((value) => value + 1);
            }}>Retry</button></p>}
            {!error && !result && <p role="status" className="text-sm">Loading appeals…</p>}
            {result && (
                <>
                    {result.actions.length ? (
                        <ul className="space-y-3">
                            {result.actions.map((item) => (
                                <li key={item.id} className="rounded-lg border border-border-dark bg-surface-card p-4 text-sm">
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                        <h3 className="font-semibold">{actionLabels[item.type]}</h3>
                                        <time dateTime={item.createdAt} className="text-text-secondary">{new Date(item.createdAt).toLocaleString()}</time>
                                    </div>
                                    <p className="mt-2 whitespace-pre-wrap break-words">{item.reason}</p>
                                    {item.postId && item.type === "HIDE_POST" && <p className="mt-1 break-all text-xs text-text-secondary">Post ID {item.postId}</p>}
                                    {item.appeal ? (
                                        <div className="mt-3 border-t border-border-dark pt-3">
                                            <p className="font-semibold">{item.appeal.decision
                                                ? isWarningAction(item.type) && item.appeal.decision === "REDUCE_PENALTY" ? "Warning withdrawn" : decisionLabels[item.appeal.decision]
                                                : "Appeal pending review"}</p>
                                            {item.appeal.decisionReason && <p className="mt-1 whitespace-pre-wrap break-words">{item.appeal.decisionReason}</p>}
                                        </div>
                                    ) : selected === item.id ? (
                                        <form className="mt-4 space-y-3" onSubmit={submit} aria-busy={sending}>
                                            <label className="block font-semibold">Why should this decision be reconsidered?
                                                <textarea className={fieldClass} required maxLength={2000} rows={3} value={explanation}
                                                    onChange={(event) => setExplanation(event.target.value)} disabled={sending} />
                                            </label>
                                            <label className="block font-semibold">Supporting information (optional)
                                                <textarea className={fieldClass} maxLength={2000} rows={2} value={supportingInfo}
                                                    onChange={(event) => setSupportingInfo(event.target.value)} disabled={sending} />
                                            </label>
                                            <div className="flex flex-wrap gap-4">
                                                <button type="submit" className="rounded-lg bg-accent-blue px-3 py-2 font-semibold text-black disabled:opacity-50"
                                                    disabled={sending || !explanation.trim()}>{sending ? "Submitting…" : "Submit appeal"}</button>
                                                <button type="button" className="font-semibold" disabled={sending} onClick={() => selectAction(null)}>Cancel</button>
                                            </div>
                                        </form>
                                    ) : <button type="button" className="mt-3 font-semibold text-accent-blue" disabled={sending} onClick={() => {
                                        setConfirmation("");
                                        selectAction(item.id);
                                    }}>{isWarningAction(item.type) ? "Appeal this warning" : "Appeal this action"}</button>}
                                </li>
                            ))}
                        </ul>
                    ) : <p className="text-sm text-text-secondary">No moderation actions to appeal.</p>}
                    <Pagination currentPage={page} totalPages={Math.ceil(result.total / result.pageSize)} ariaLabel="Account appeal pages"
                        disabled={sending} onPageChange={(next) => {
                            if (next === page) return;
                            setResult(null);
                            setError("");
                            selectAction(null);
                            setPage(next);
                        }} />
                </>
            )}
        </section>
    );
}
