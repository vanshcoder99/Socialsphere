import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import axios from "axios";
import { ArrowLeft, FileCheck, Flag, History, LayoutDashboard, LogOut, Scale, ShieldCheck, UserCheck, Users, UserX } from "lucide-react";
import { Link, NavLink, Navigate, Outlet, Route, Routes } from "react-router-dom";
import { adminApi } from "../../api/admin";
import { AdminReports } from "./AdminReports";
import { AdminUsers } from "./AdminUsers";
import { AdminAppeals } from "./AdminAppeals";
import { AdminActivity } from "./AdminActivity";

type AdminSession = {
    accessToken: string;
    expiresIn: number;
    username: string;
};

type Overview = {
    totalUsers: number;
    activeUsers: number;
    pendingReports: number;
    resolvedReports: number;
    suspendedUsers: number;
    pendingAppeals: number;
};

const inputClass = "w-full rounded-lg border border-[#303948] bg-[#0d1117] px-3 py-2.5 text-slate-100 outline-none focus-visible:border-accent-blue";

function AdminBrand() {
    return (
        <div className="flex items-center gap-3">
            <img src="/socialsphere-mark.svg" alt="" width={36} height={36} className="size-9 shrink-0" />
            <div>
                <div className="text-sm font-bold text-white">SocialSphere</div>
                <div className="text-xs text-slate-400">Administration</div>
            </div>
        </div>
    );
}

function AdminLogin({ onSignIn }: { onSignIn: (session: AdminSession) => void }) {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [submitting, setSubmitting] = useState(false);

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (submitting) return;
        setSubmitting(true);
        setError("");
        try {
            const { data } = await adminApi.post<AdminSession>("/auth/admin/login", { email, password });
            onSignIn(data);
        } catch (cause) {
            const status = axios.isAxiosError(cause) ? cause.response?.status : undefined;
            if (status === 401) setError("Invalid email or password.");
            else if (status === 429) setError("Too many sign-in attempts. Try again later.");
            else if (status === 400) setError("Enter a valid email and password.");
            else setError("Couldn’t reach admin sign-in. Try again.");
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <main className="flex min-h-dvh items-center justify-center px-5 py-10">
            <div className="w-full max-w-md">
                <div className="mb-6"><AdminBrand /></div>
                <div className="rounded-2xl border border-[#242b35] bg-[#13171f] p-6 shadow-xl sm:p-8">
                    <ShieldCheck aria-hidden="true" className="mb-4 size-7 text-accent-blue" />
                    <h1 className="mb-6 text-2xl font-bold text-white">Admin sign-in</h1>
                    <form className="space-y-4" onSubmit={handleSubmit} aria-busy={submitting}>
                        <div>
                            <label htmlFor="admin-email" className="mb-1.5 block text-sm font-medium">Email</label>
                            <input id="admin-email" className={inputClass} type="email" autoComplete="username"
                                value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} />
                        </div>
                        <div>
                            <label htmlFor="admin-password" className="mb-1.5 block text-sm font-medium">Password</label>
                            <input id="admin-password" className={inputClass} type="password" autoComplete="current-password"
                                value={password} onChange={(event) => setPassword(event.target.value)} required />
                        </div>
                        {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
                        <button type="submit" disabled={submitting}
                            className="w-full rounded-lg bg-accent-blue px-4 py-2.5 font-semibold text-black hover:bg-sky-400 disabled:opacity-60">
                            {submitting ? "Signing in…" : "Sign in"}
                        </button>
                    </form>
                </div>
                <Link to="/" className="mt-5 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white">
                    <ArrowLeft aria-hidden="true" className="size-4" /> Back to SocialSphere
                </Link>
            </div>
        </main>
    );
}

function AdminLayout({ session, onSignOut }: { session: AdminSession; onSignOut: () => void }) {
    const navigation = [
        { to: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard },
        { to: "/admin/reports", label: "Reports", icon: Flag },
        { to: "/admin/users", label: "Users", icon: Users },
        { to: "/admin/appeals", label: "Appeals", icon: Scale },
        { to: "/admin/activity", label: "Activity history", icon: History },
    ];

    return (
        <div className="min-h-dvh md:grid md:grid-cols-[14rem_minmax(0,1fr)]">
            <aside className="flex flex-wrap items-center justify-between gap-4 border-b border-[#242b35] bg-[#0d1117] p-4 md:flex-col md:items-stretch md:justify-start md:border-b-0 md:border-r md:p-5">
                <AdminBrand />
                <nav aria-label="Admin" className="order-last flex w-full flex-wrap gap-2 md:order-none md:mt-5 md:flex-col">
                    {navigation.map(({ to, label, icon: Icon }) => (
                        <NavLink key={to} to={to} className={({ isActive }) =>
                            `flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-semibold ${isActive ? "bg-[#172636] text-sky-300" : "text-slate-300 hover:bg-slate-800"}`}>
                            <Icon aria-hidden="true" className="size-4" /> {label}
                        </NavLink>
                    ))}
                </nav>
                <div className="flex items-center gap-3 md:mt-auto md:flex-col md:items-start md:border-t md:border-[#242b35] md:pt-4">
                    <span className="hidden max-w-full truncate text-sm text-slate-400 sm:block">@{session.username}</span>
                    <button type="button" onClick={onSignOut}
                        className="inline-flex items-center gap-2 text-sm font-medium text-slate-300 hover:text-white">
                        <LogOut aria-hidden="true" className="size-4" /> Sign out
                    </button>
                </div>
            </aside>
            <main className="mx-auto w-full min-w-0 max-w-6xl px-5 py-8 sm:px-8 md:py-12"><Outlet /></main>
        </div>
    );
}

function AdminDashboard({ session, onSignOut }: { session: AdminSession; onSignOut: () => void }) {
    const [overview, setOverview] = useState<Overview | null>(null);
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        adminApi.get<Overview>("/admin/overview", {
            headers: { Authorization: `Bearer ${session.accessToken}` },
            signal: controller.signal,
        }).then(({ data }) => {
            if (!controller.signal.aborted) setOverview(data);
        }).catch((cause: unknown) => {
            if (controller.signal.aborted) return;
            const status = axios.isAxiosError(cause) ? cause.response?.status : undefined;
            if (status === 401 || status === 403) onSignOut();
            else setFailed(true);
        });
        return () => controller.abort();
    }, [attempt, onSignOut, session.accessToken]);

    const metrics = [
        { label: "Total users", value: overview?.totalUsers, note: "Social accounts", icon: Users },
        { label: "Active users", value: overview?.activeUsers, note: "Accounts able to use SocialSphere", icon: UserCheck },
        { label: "Pending reports", value: overview?.pendingReports, note: "Awaiting review", icon: Flag },
        { label: "Resolved reports", value: overview?.resolvedReports, note: "Reviewed and resolved", icon: FileCheck },
        { label: "Suspended accounts", value: overview?.suspendedUsers, note: "Accounts under an active suspension", icon: UserX },
        { label: "Pending appeals", value: overview?.pendingAppeals, note: "Awaiting an appeal decision", icon: Scale },
    ];

    return (
        <>
                <h1 className="mb-7 text-3xl font-bold tracking-tight text-white">Dashboard overview</h1>
                {failed && (
                    <div role="alert" className="mb-5 flex flex-wrap items-center gap-3 rounded-lg border border-rose-900 bg-rose-950/40 p-3 text-sm text-rose-100">
                        <p>Couldn’t load the overview.</p>
                        <button type="button" className="font-semibold underline" onClick={() => {
                            setFailed(false);
                            setAttempt((value) => value + 1);
                        }}>Try again</button>
                    </div>
                )}
                {!failed && !overview && <p role="status" className="sr-only">Loading overview…</p>}
                <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {metrics.map(({ label, value, note, icon: Icon }) => (
                        <div key={label} className="rounded-xl border border-[#242b35] bg-[#13171f] p-5">
                            <Icon aria-hidden="true" className="mb-4 size-5 text-sky-300" />
                            <dt className="text-sm font-semibold text-slate-300">{label}</dt>
                            <dd className="mt-1 text-3xl font-bold tabular-nums text-white">{value?.toLocaleString() ?? "—"}</dd>
                            <dd className="mt-2 text-sm text-slate-400">{note}</dd>
                        </div>
                    ))}
                </dl>
        </>
    );
}

export function AdminArea() {
    const [session, setSession] = useState<AdminSession | null>(null);
    const onSignOut = useCallback(() => setSession(null), []);

    useEffect(() => {
        if (!session) return;
        const timeout = window.setTimeout(onSignOut, session.expiresIn * 1000);
        return () => window.clearTimeout(timeout);
    }, [onSignOut, session]);

    return (
        <div className="min-h-dvh bg-[#080a0f] text-slate-200 [color-scheme:dark]">
            <Routes>
                <Route path="login" element={session
                    ? <Navigate to="/admin/dashboard" replace />
                    : <AdminLogin onSignIn={setSession} />} />
                <Route element={session ? <AdminLayout session={session} onSignOut={onSignOut} /> : <Navigate to="/admin/login" replace />}>
                    {session && <Route path="dashboard" element={<AdminDashboard session={session} onSignOut={onSignOut} />} />}
                    {session && <Route path="reports" element={<AdminReports accessToken={session.accessToken} onSignOut={onSignOut} />} />}
                    {session && <Route path="users" element={<AdminUsers accessToken={session.accessToken} onSignOut={onSignOut} />} />}
                    {session && <Route path="appeals" element={<AdminAppeals accessToken={session.accessToken} onSignOut={onSignOut} />} />}
                    {session && <Route path="activity" element={<AdminActivity accessToken={session.accessToken} onSignOut={onSignOut} />} />}
                </Route>
                <Route path="*" element={<Navigate to={session ? "/admin/dashboard" : "/admin/login"} replace />} />
            </Routes>
        </div>
    );
}
