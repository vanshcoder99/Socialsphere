import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../features/auth/hooks";
import { refreshAuthUser } from "../features/auth/authSlice";
import { useAppDispatch } from "../store/hooks";
import type { AccountSuspension } from "../types";
import { AccountAppeals } from "../components/AccountAppeals";

type AccountStatus = {
    suspension: AccountSuspension | null;
    notices: { id: string; message: string | null; createdAt: string }[];
};

export function AccountStatusPage() {
    const { user, loading, logout } = useAuth();
    const dispatch = useAppDispatch();
    const [data, setData] = useState<AccountStatus | null>(null);
    const [error, setError] = useState(false);
    const [revision, setRevision] = useState(0);
    const userId = user?.id;
    const suspensionStartedAt = user?.suspension?.startedAt;

    useEffect(() => {
        if (!userId) return;
        const controller = new AbortController();
        api.get<AccountStatus>("/auth/status", { signal: controller.signal }).then((response) => {
            if (!controller.signal.aborted) setData(response.data);
        }).catch(() => {
            if (!controller.signal.aborted) setError(true);
        });
        return () => controller.abort();
    }, [userId, revision, suspensionStartedAt]);

    const suspension = user?.suspension ?? data?.suspension;
    return (
        <main className="mx-auto min-h-dvh w-full max-w-2xl px-5 py-12 text-text-primary">
            <h1 className="mb-6 text-3xl font-bold">Account status</h1>
            {loading ? <p role="status">Checking your session…</p> : !user ? (
                <div className="rounded-xl border border-border-dark bg-surface-card p-5">
                    <p className="mb-4">Sign in to view your account status and notices.</p>
                    <Link className="font-semibold text-accent-blue" to="/auth?redirect=%2Faccount%2Fstatus">Sign in</Link>
                </div>
            ) : (
                <>
                    {suspension ? (
                        <section className="rounded-xl border border-border-dark bg-surface-card p-5">
                            <h2 className="mb-4 text-xl font-semibold">Your SocialSphere account has been suspended.</h2>
                            <dl className="space-y-3 break-words text-sm">
                                <div><dt className="font-semibold">Type</dt><dd>{suspension.type === "PERMANENT" ? "Permanent" : "Temporary"}</dd></div>
                                <div><dt className="font-semibold">Reason</dt><dd className="whitespace-pre-wrap">{suspension.reason}</dd></div>
                                <div><dt className="font-semibold">Started</dt><dd>{new Date(suspension.startedAt).toLocaleString()}</dd></div>
                                {suspension.endsAt && <div><dt className="font-semibold">Expires</dt><dd>{new Date(suspension.endsAt).toLocaleString()}</dd></div>}
                            </dl>
                        </section>
                    ) : data && <p className="mb-4">Your account is active.</p>}
                    {error && <p role="alert" className="mt-4 text-sm text-red-400">Couldn’t load account status. Try refreshing.</p>}
                    {!error && !data && <p role="status" className="mt-4 text-sm">Loading account notices…</p>}
                    <AccountAppeals key={user.id} revision={revision} />
                    {data && (
                        <section className="mt-6">
                            <h2 className="mb-3 text-lg font-semibold">Account notices</h2>
                            {data.notices.length ? (
                                <ul className="space-y-3">
                                    {data.notices.map((notice) => (
                                        <li key={notice.id} className="rounded-lg border border-border-dark p-4">
                                            <p className="whitespace-pre-wrap break-words text-sm">{notice.message}</p>
                                            <time dateTime={notice.createdAt} className="text-xs text-text-secondary">{new Date(notice.createdAt).toLocaleString()}</time>
                                        </li>
                                    ))}
                                </ul>
                            ) : <p className="text-sm text-text-secondary">No account notices.</p>}
                        </section>
                    )}
                    <div className="mt-6 flex flex-wrap gap-5 text-sm font-semibold">
                        <button type="button" onClick={() => {
                            setError(false);
                            setRevision((value) => value + 1);
                            void dispatch(refreshAuthUser());
                        }} className="text-accent-blue">Refresh status</button>
                        {!suspension && data && <Link to="/" className="text-accent-blue">Return to SocialSphere</Link>}
                        <button type="button" onClick={() => { setData(null); void logout().catch(() => undefined); }}>Sign out</button>
                    </div>
                </>
            )}
        </main>
    );
}
