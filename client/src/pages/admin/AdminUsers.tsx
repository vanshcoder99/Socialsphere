import { useEffect, useState } from "react";
import { isAxiosError } from "axios";
import { useSearchParams } from "react-router-dom";
import { adminApi } from "../../api/admin";
import { Pagination } from "../../components/Pagination";
import type { AccountSuspension } from "../../types";
import { ModerationForm, ModerationHistory } from "./ModerationForm";
import type { ModerationAction, ModerationHistoryItem } from "../../lib/moderation-labels";
import { AdminDetailDialog } from "./AdminDetailDialog";

type Member = {
    id: string;
    username: string;
    email: string;
    createdAt: string;
    reportCount: number;
    warningCount: number;
    suspension: AccountSuspension | null;
};
type UsersPage = { users: Member[]; total: number; pageSize: number };
type MemberDetail = Member & { actions: ModerationHistoryItem[] };

export function AdminUsers({ accessToken, onSignOut }: { accessToken: string; onSignOut: () => void }) {
    const [search, setSearch] = useState("");
    const [query, setQuery] = useState("");
    const [page, setPage] = useState(1);
    const [result, setResult] = useState<UsersPage | null>(null);
    const [params, setParams] = useSearchParams();
    const selected = params.get("user");
    const [detail, setDetail] = useState<MemberDetail | null>(null);
    const [error, setError] = useState("");
    const [detailError, setDetailError] = useState("");
    const [revision, setRevision] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        adminApi.get<UsersPage>("/admin/users", {
            params: { q: query, page }, signal: controller.signal, headers: { Authorization: `Bearer ${accessToken}` },
        }).then(({ data }) => {
            if (!controller.signal.aborted) setResult(data);
        }).catch((cause: unknown) => {
            if (controller.signal.aborted) return;
            if (isAxiosError(cause) && [401, 403].includes(cause.response?.status ?? 0)) onSignOut();
            else setError("Couldn’t load users.");
        });
        return () => controller.abort();
    }, [accessToken, onSignOut, page, query, revision]);

    useEffect(() => {
        if (!selected) return;
        const controller = new AbortController();
        adminApi.get<MemberDetail>(`/admin/users/${encodeURIComponent(selected)}`, {
            signal: controller.signal, headers: { Authorization: `Bearer ${accessToken}` },
        }).then(({ data }) => {
            if (!controller.signal.aborted) setDetail(data);
        }).catch((cause: unknown) => {
            if (controller.signal.aborted) return;
            if (isAxiosError(cause) && [401, 403].includes(cause.response?.status ?? 0)) onSignOut();
            else setDetailError("Couldn’t load account details.");
        });
        return () => controller.abort();
    }, [accessToken, onSignOut, selected, revision]);

    const actions: ModerationAction[] = ["WARN"];
    if (!detail?.suspension) actions.push("SUSPEND_TEMPORARY", "SUSPEND_PERMANENT");
    else {
        actions.push("RESTORE_ACCOUNT");
        if (detail.suspension.type === "TEMPORARY") actions.push("SUSPEND_PERMANENT");
    }

    function reload() {
        setError("");
        setDetailError("");
        setRevision((value) => value + 1);
    }

    function selectUser(id: string | null) {
        setDetail(null);
        setDetailError("");
        const next = new URLSearchParams(params);
        if (id) next.set("user", id);
        else next.delete("user");
        setParams(next, { replace: true });
    }

    return (
        <>
            <h1 className="mb-5 text-3xl font-bold text-white">Users</h1>
            <form className="mb-5 flex flex-wrap items-end gap-3" onSubmit={(event) => {
                event.preventDefault();
                setPage(1);
                setQuery(search.trim());
                reload();
            }}>
                <label className="text-sm font-medium">Username or email
                    <input className="mt-1 block rounded-lg border border-[#303948] bg-[#13171f] px-3 py-2"
                        value={search} maxLength={100} onChange={(event) => setSearch(event.target.value)} />
                </label>
                <button type="submit" className="rounded-lg border border-[#303948] px-3 py-2 text-sm font-semibold text-sky-300">Search</button>
            </form>
            {error && <p role="alert" className="mb-3 text-rose-300">{error} <button type="button" onClick={reload} className="underline">Retry</button></p>}
            {!result && !error && <p role="status">Loading users…</p>}
            {result && (
                <>
                    {result.users.length ? (
                        <div className="overflow-x-auto rounded-xl border border-[#303948]" tabIndex={0} role="region" aria-label="Users table">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-[#1e2430]">
                                    <tr>{["Username", "Email", "Joined", "Status", "Reports", "Warnings", "Account"].map((label) => (
                                        <th key={label} scope="col" className="px-3 py-2">{label}</th>
                                    ))}</tr>
                                </thead>
                                <tbody className="divide-y divide-[#303948]">
                                    {result.users.map((item) => (
                                        <tr key={item.id}>
                                            <td className="px-3 py-3">@{item.username}</td><td className="px-3 py-3">{item.email}</td>
                                            <td className="px-3 py-3">{new Date(item.createdAt).toLocaleDateString()}</td>
                                            <td className="px-3 py-3">{item.suspension ? `${item.suspension.type === "TEMPORARY" ? "Temporary" : "Permanent"} suspension` : "Active"}</td>
                                            <td className="px-3 py-3">{item.reportCount}</td><td className="px-3 py-3">{item.warningCount}</td>
                                            <td className="px-3 py-3"><button type="button" aria-haspopup="dialog"
                                                aria-label={`Manage @${item.username}`} className="cursor-pointer rounded-md border border-[#303948] px-3 py-1.5 font-semibold text-sky-300 hover:bg-slate-800"
                                                onClick={() => selectUser(item.id)}>Manage</button></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : <p>No users match your search.</p>}
                    <Pagination currentPage={page} totalPages={Math.ceil(result.total / result.pageSize)} onPageChange={setPage} ariaLabel="Admin user pages" />
                </>
            )}
            {selected && <AdminDetailDialog title={detail ? `Manage @${detail.username}` : "Account details"} onClose={() => selectUser(null)}>
                {detailError && <p role="alert" className="text-rose-300">{detailError} <button type="button" onClick={reload} className="underline">Retry</button></p>}
                {!detail && !detailError && <p role="status">Loading account…</p>}
                {detail && <>
                    {detail.suspension && <p className="whitespace-pre-wrap break-words text-sm text-amber-200">
                        {detail.suspension.reason} {detail.suspension.endsAt && `Expires ${new Date(detail.suspension.endsAt).toLocaleString()}.`}
                    </p>}
                    <ModerationForm key={detail.id} accessToken={accessToken} target={{ userId: detail.id }}
                        actions={actions} onSaved={reload} onSignOut={onSignOut} />
                    <ModerationHistory entries={detail.actions} />
                </>}
            </AdminDetailDialog>}
        </>
    );
}
