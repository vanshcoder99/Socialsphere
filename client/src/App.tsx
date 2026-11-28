import React from "react";
import { BrowserRouter, Navigate, Routes, Route, useLocation, useNavigate } from "react-router-dom";
import { Provider } from "react-redux";
import { store } from "./store/store";
import { AppStateBridge } from "./store/AppStateBridge";
import { Sidebar } from "./components/Sidebar";
import { RightSidebar } from "./components/RightSidebar";
import { SphereAiWidget } from "./components/SphereAiWidget";

// Pages
import { FeedPage } from "./pages/FeedPage";
import { ProfilePage } from "./pages/ProfilePage";
import { TweetDetailPage } from "./pages/TweetDetailPage";
import { ExplorePage } from "./pages/ExplorePage";
import { BookmarksPage } from "./pages/BookmarksPage";
import { NotificationsPage } from "./pages/NotificationsPage";
import { MessagesPage } from "./pages/MessagesPage";
import { AuthPage } from "./pages/AuthPage";
import { PlansPage } from "./pages/PlansPage";
import { BillingPage } from "./pages/BillingPage";
import { SettingsPage } from "./pages/SettingsPage";
import { HelpCenterPage } from "./pages/HelpCenterPage";
import { AdminArea } from "./pages/admin/AdminArea";
import { AccountStatusPage } from "./pages/AccountStatusPage";
import { useAuth } from "./features/auth/hooks";

function SocialArea() {
    const { user } = useAuth();
    const { pathname } = useLocation();
    const page = pathname === "/account/status" ? <AccountStatusPage />
        : user?.suspension ? <Navigate to="/account/status" replace /> : <MainLayout />;
    return <><AppStateBridge />{page}</>;
}

const MainLayout: React.FC = () => {
    const location = useLocation();
    const isMessagesPage = location.pathname.startsWith("/messages");
    const isFocusedPage = ["/plans", "/settings/billing", "/settings", "/help"].includes(location.pathname);
    const navigate = useNavigate();

    return (
        <div className={`${isMessagesPage ? "messages-app-layout" : "app-container"} flex w-full min-h-screen md:h-screen md:h-dvh max-w-none pb-16 md:overflow-hidden md:pb-0`}>
            {/* Left Navigational Rail */}
            <Sidebar onOpenPremiumModal={() => navigate("/plans")} />

            {/* Central Content */}
            <Routes>
                <Route path="/" element={<FeedPage />} />
                <Route path="/profile/:username" element={<ProfilePage onOpenPremiumModal={() => navigate("/plans")} />} />
                <Route path="/post/:id" element={<TweetDetailPage />} />
                <Route path="/tweet/:id" element={<TweetDetailPage />} />
                <Route path="/explore" element={<ExplorePage />} />
                <Route path="/bookmarks" element={<BookmarksPage />} />
                <Route path="/notifications" element={<NotificationsPage />} />
                <Route path="/messages" element={<MessagesPage />} />
                <Route path="/plans" element={<PlansPage />} />
                <Route path="/settings/billing" element={<BillingPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/help" element={<HelpCenterPage />} />
                <Route path="/auth" element={<AuthPage />} />
            </Routes>

            {/* Right Widget Column (Hidden on Messages view for maximum chat real-estate) */}
            {!isMessagesPage && !isFocusedPage && (
                <RightSidebar onOpenPremiumModal={() => navigate("/plans")} />
            )}

            {/* Floating Sphere AI Chatbot (Accessible on every page) */}
            <SphereAiWidget />
        </div>
    );
};

export function App() {
    return (
        <Provider store={store}>
            <BrowserRouter>
                <Routes>
                    <Route path="/admin/*" element={<AdminArea />} />
                    <Route path="*" element={<SocialArea />} />
                </Routes>
            </BrowserRouter>
        </Provider>
    );
}

export default App;
