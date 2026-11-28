import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { isAxiosError } from "axios";
import { api } from "../api/client";

const reasons = {
    user: ["Spam", "Harassment or bullying", "Hate or abusive content", "Impersonation", "Suspicious or malicious activity", "Other"],
    post: ["Spam or misleading content", "Harassment", "Hate or abuse", "Impersonation or scam", "Inappropriate content", "Other"],
};
const descriptionLimit = 1000;

interface Props {
    type: keyof typeof reasons;
    targetId: string;
    username: string;
    onClose: () => void;
}

export function ReportModal({ type, targetId, username, onClose }: Props) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const titleId = useId();
    const [reason, setReason] = useState("");
    const [description, setDescription] = useState("");
    const [error, setError] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);

    useEffect(() => {
        const dialog = dialogRef.current;
        dialog?.showModal();
        return () => dialog?.close();
    }, []);

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (submitting || !reason) return;
        setSubmitting(true);
        setError("");
        const resource = type === "user" ? "users" : "posts";
        try {
            await api.post(`/${resource}/${encodeURIComponent(targetId)}/report`, { reason, description });
            setSubmitted(true);
        } catch (cause) {
            const response = isAxiosError<{ error?: string }>(cause) ? cause.response : undefined;
            setError(response && response.status < 500 && response.data.error
                ? response.data.error
                : "Couldn’t submit your report. Please try again.");
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <dialog ref={dialogRef} aria-labelledby={titleId}
            className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-border-dark bg-surface-card p-6 text-text-primary shadow-2xl backdrop:bg-black/70"
            onClick={(event) => event.stopPropagation()}
            onCancel={(event) => {
                event.preventDefault();
                if (!submitting) onClose();
            }}>
            <h2 id={titleId} className="text-xl font-bold">{submitted ? "Report submitted" : type === "user" ? "Report user" : "Report post"}</h2>
            {submitted ? (
                <>
                    <p role="status" className="mt-3 text-sm text-text-secondary">Thanks for letting us know. Your report is in the review queue.</p>
                    <button type="button" onClick={onClose} className="mt-5 rounded-lg bg-accent-blue px-4 py-2 text-sm font-bold text-black">Done</button>
                </>
            ) : (
                <form onSubmit={submit} className="mt-3 space-y-4" aria-busy={submitting}>
                    <p className="break-words text-sm text-text-secondary">
                        {type === "user" ? `Reporting @${username}` : `Reporting a post by @${username}`}. Your identity stays private from the reported account.
                    </p>
                    <label className="block text-sm font-medium">
                        Reason
                        <select value={reason} onChange={(event) => setReason(event.target.value)} required disabled={submitting}
                            className="mt-1.5 block w-full rounded-lg border border-border-dark bg-surface-input px-3 py-2">
                            <option value="">Choose a reason</option>
                            {reasons[type].map((item) => <option key={item}>{item}</option>)}
                        </select>
                    </label>
                    <label className="block text-sm font-medium">
                        Explanation (optional)
                        <textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={4}
                            maxLength={descriptionLimit} disabled={submitting}
                            className="mt-1.5 block w-full rounded-lg border border-border-dark bg-surface-input px-3 py-2" />
                    </label>
                    {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
                    <div className="flex flex-wrap justify-end gap-3">
                        <button type="button" onClick={onClose} disabled={submitting}
                            className="rounded-lg px-4 py-2 text-sm font-semibold hover:bg-surface-hover">Cancel</button>
                        <button type="submit" disabled={!reason || submitting}
                            className="rounded-lg bg-accent-blue px-4 py-2 text-sm font-bold text-black disabled:opacity-50">
                            {submitting ? "Submitting…" : "Submit report"}
                        </button>
                    </div>
                </form>
            )}
        </dialog>
    );
}
