import { useEffect, useState } from "react";
import { isAxiosError } from "axios";
import { adminApi } from "../../api/admin";
import { Pagination } from "../../components/Pagination";
import { actionLabels } from "../../lib/moderation-labels";
import type { ModerationHistoryItem } from "../../lib/moderation-labels";

type Activity = ModerationHistoryItem & {
    admin: { username: string };
    targetUser: { username: string };
    postId: string | null;
    previousStatus: string | null;
    newStatus: string | null;
};
type Page = { actions: Activity[]; total: number; pageSize: number };
const displayStatus = (value: string) => value.toLowerCase().replaceAll("_", " ");

export function AdminActivity({ accessToken, onSignOut }: { accessToken: string; onSignOut: () => void }) {
    const [page, setPage] = useState(1);
    const [revision, setRevision] = useState(0);
    const [result, setResult] = useState<Page | null>(null);
    const [error, setError] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        adminApi.get<Page>("/admin/activity", {
            signal: controller.signal, params: { page }, headers: { Authorization: `Bearer ${accessToken}` },
        }).then(({ data }) => {
            if (!controller.signal.aborted) setResult(data);
        }).catch((cause: unknown) => {
            if (controller.signal.aborted) return;
            if (isAxiosError(cause) && [401, 403].includes(cause.response?.status ?? 0)) onSignOut();
            else setError(true);
        });
        return () => controller.abort();
    }, [accessToken, onSignOut, page, revision]);

    return (
        <>
            <h1 className="mb-5 text-3xl font-bold text-white">Activity history</h1>
            {error && <p role="alert" className="text-sm text-rose-300">Couldn’t load moderation activity. <button type="button" className="underline" onClick={() => {
                setError(false);
                setRevision((value) => value + 1);
            }}>Retry</button></p>}
            {!error && !result && <p role="status" className="text-sm text-slate-400">Loading activity…</p>}
            {result && (
                <>
                    {result.actions.length ? (
                        <div className="overflow-x-auto rounded-xl border border-[#303948] bg-[#13171f]" tabIndex={0} role="region" aria-label="Moderation activity table">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-[#1e2430]">
                                    <tr>{["Date", "Administrator", "Action", "Target", "Reason", "Status change"].map((label) => (
                                        <th key={label} scope="col" className="whitespace-nowrap px-3 py-2">{label}</th>
                                    ))}</tr>
                                </thead>
                                <tbody className="divide-y divide-[#303948]">
                                    {result.actions.map((item) => (
                                        <tr key={item.id} className="align-top">
                                            <td className="whitespace-nowrap px-3 py-3">{new Date(item.createdAt).toLocaleString()}</td>
                                            <td className="px-3 py-3">@{item.admin.username}</td>
                                            <td className="min-w-32 px-3 py-3">{actionLabels[item.type]}</td>
                                            <td className="px-3 py-3">
                                                <p>@{item.targetUser.username}</p>
                                                {item.postId && <p className="mt-1 break-all font-mono text-xs text-slate-400">{item.postId}</p>}
                                            </td>
                                            <td className="min-w-40 whitespace-pre-wrap break-words px-3 py-3">{item.reason}</td>
                                            <td className="min-w-28 px-3 py-3 text-slate-300">{item.previousStatus && item.newStatus
                                                ? `${displayStatus(item.previousStatus)} → ${displayStatus(item.newStatus)}` : "—"}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : <p className="text-sm text-slate-400">No moderation activity on this page.</p>}
                    <Pagination currentPage={page} totalPages={Math.ceil(result.total / result.pageSize)} ariaLabel="Moderation activity pages"
                        onPageChange={(next) => { if (page !== next) { setResult(null); setPage(next); } }} />
                </>
            )}
        </>
    );
}
