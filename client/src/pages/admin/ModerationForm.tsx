import { useState } from "react";
import type { FormEvent } from "react";
import { isAxiosError } from "axios";
import { adminApi } from "../../api/admin";
import { actionLabels } from "../../lib/moderation-labels";
import type { ModerationAction, ModerationHistoryItem } from "../../lib/moderation-labels";

const actionOptions: Partial<Record<ModerationAction, string>> = {
    DISMISS: "Dismiss report",
    WARN: "Issue warning",
    HIDE_POST: "Remove post from public view",
    RESTORE_POST: "Restore post",
    SUSPEND_TEMPORARY: "Suspend temporarily",
    SUSPEND_PERMANENT: "Suspend permanently",
    RESTORE_ACCOUNT: "Restore account",
};

export function ModerationHistory({ entries }: { entries: ModerationHistoryItem[] }) {
    return (
        <section>
            <h3 className="mb-2 font-semibold text-white">Moderation history</h3>
            {entries.length ? <ul className="space-y-3 text-sm">
                {entries.map((entry) => (
                    <li key={entry.id} className="rounded-lg border border-[#303948] p-3">
                        <p className="font-semibold">{actionLabels[entry.type]}</p>
                        <p className="whitespace-pre-wrap break-words">{entry.reason}</p>
                        <time dateTime={entry.createdAt} className="text-xs text-slate-400">{new Date(entry.createdAt).toLocaleString()}</time>
                    </li>
                ))}
            </ul> : <p className="text-sm text-slate-400">No moderation actions.</p>}
        </section>
    );
}

export function ModerationForm({ accessToken, target, actions, onSaved, onSignOut }: {
    accessToken: string;
    target: { reportId: string } | { userId: string } | { postId: string };
    actions: ModerationAction[];
    onSaved: () => void;
    onSignOut: () => void;
}) {
    const [type, setType] = useState<ModerationAction | "">("");
    const [reason, setReason] = useState("");
    const [duration, setDuration] = useState(1);
    const [confirmed, setConfirmed] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [saved, setSaved] = useState(false);
    const inputClass = "mt-1 block w-full rounded-lg border border-[#303948] bg-[#0d1117] px-3 py-2 text-slate-100";

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (saving || !type || !reason.trim() || (type === "SUSPEND_PERMANENT" && !confirmed)) return;
        setSaving(true);
        setSaved(false);
        setError("");
        try {
            await adminApi.post("/admin/moderation", {
                ...target, type, reason,
                ...(type === "SUSPEND_TEMPORARY" ? { durationDays: duration } : {}),
                ...(type === "SUSPEND_PERMANENT" ? { confirmPermanent: confirmed } : {}),
            }, { headers: { Authorization: `Bearer ${accessToken}` } });
            setReason("");
            setType("");
            setConfirmed(false);
            setSaved(true);
            onSaved();
        } catch (cause) {
            const response = isAxiosError<{ error?: string }>(cause) ? cause.response : undefined;
            if (response?.status === 401) onSignOut();
            else setError(response && response.status < 500 ? response.data.error || "Couldn’t save this action." : "Couldn’t save this action.");
        } finally {
            setSaving(false);
        }
    }

    return (
        <form onSubmit={submit} className="space-y-3 rounded-lg border border-[#303948] p-4 text-sm" aria-busy={saving}>
            <label className="block font-semibold">Moderation action
                <select value={type} onChange={(event) => { setType(event.target.value as ModerationAction | ""); setConfirmed(false); setSaved(false); }}
                    className={inputClass} required disabled={saving}>
                    <option value="">Choose an action</option>
                    {actions.map((action) => <option key={action} value={action}>{actionOptions[action]}</option>)}
                </select>
            </label>
            {type === "SUSPEND_TEMPORARY" && (
                <label className="block font-semibold">Duration
                    <select value={duration} onChange={(event) => setDuration(Number(event.target.value))} className={inputClass} disabled={saving}>
                        <option value={1}>1 day</option><option value={7}>7 days</option><option value={30}>30 days</option>
                    </select>
                </label>
            )}
            <label className="block font-semibold">Reason
                <textarea className={inputClass} rows={3} value={reason} onChange={(event) => setReason(event.target.value)}
                    maxLength={1000} required disabled={saving} />
            </label>
            {type && type !== "DISMISS" && <p className="text-xs text-slate-400">The account owner will see this reason. Keep reporter details private.</p>}
            {type === "SUSPEND_PERMANENT" && (
                <label className="flex items-start gap-2 text-amber-200">
                    <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} required disabled={saving} />
                    I confirm permanent suspension and revocation of the account’s current sessions.
                </label>
            )}
            {saved && <p role="status" className="text-emerald-300">Moderation action recorded.</p>}
            {error && <p role="alert" className="text-rose-300">{error}</p>}
            <button type="submit" disabled={saving || !type || !reason.trim() || (type === "SUSPEND_PERMANENT" && !confirmed)}
                className="rounded-lg bg-accent-blue px-4 py-2 font-semibold text-black disabled:opacity-50">
                {saving ? "Saving…" : "Save action"}
            </button>
        </form>
    );
}
