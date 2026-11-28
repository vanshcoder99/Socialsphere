# 🌐 SocialSphere

<div align="center">

![SocialSphere Banner](https://img.shields.io/badge/SocialSphere-Obsidian%20Dark-1d9bf0?style=for-the-badge&logoColor=white)

**A modern, production-grade social communication and network platform built with React 19, Express 5, TypeScript, Prisma 7, and Neon PostgreSQL.**

[![React 19](https://img.shields.io/badge/React-19-61dafb?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178c6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-38bdf8?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Express 5](https://img.shields.io/badge/Express-5.x-000000?style=flat-square&logo=express&logoColor=white)](https://expressjs.com/)
[![Prisma 7](https://img.shields.io/badge/Prisma-7.x-2d3748?style=flat-square&logo=prisma&logoColor=white)](https://www.prisma.io/)
[![Neon PostgreSQL](https://img.shields.io/badge/Neon-PostgreSQL-00e599?style=flat-square&logo=postgresql&logoColor=white)](https://neon.tech/)
[![Socket.IO](https://img.shields.io/badge/Socket.IO-4.x-010101?style=flat-square&logo=socketdotio&logoColor=white)](https://socket.io/)
[![Razorpay](https://img.shields.io/badge/Razorpay-Payments-0c2340?style=flat-square&logo=razorpay&logoColor=3395ff)](https://razorpay.com/)
[![OpenRouter](https://img.shields.io/badge/OpenRouter-AI%20Suggest-6366f1?style=flat-square&logo=openai&logoColor=white)](https://openrouter.ai/)

</div>

---

## 📖 Table of Contents

- [Overview](#-overview)
- [Key Features](#-key-features)
  - [Rich Post Composer](#1-rich-post-composer)
  - [AI Post Assistant](#2-ai-post-assistant-openrouter-llm)
  - [Sphere AI Chatbot](#3-sphere-ai-chatbot-openrouter-llm)
  - [Monetization & Plans](#4-monetization--plans-razorpay)
  - [Real-Time Messaging & Notifications](#5-real-time-messaging--notifications)
  - [Privacy & Social Graph](#6-privacy--social-graph)
  - [Authentication & Security](#7-authentication--security)
  - [Admin Dashboard & Community Moderation](#8-admin-dashboard--community-moderation-system)
- [Design System](#-design-system)
- [Tech Stack](#-tech-stack)
- [Project Architecture](#-project-architecture)
- [Getting Started](#-getting-started)
  - [Prerequisites](#prerequisites)
  - [Backend Setup](#1-backend-setup)
  - [Frontend Setup](#2-frontend-setup)
- [Admin Dashboard & Moderation Guide](#-admin-dashboard--moderation-guide)
  - [Admin Account Provisioning](#1-admin-account-provisioning)
  - [Admin Portal Features](#2-admin-portal-features)
  - [User Account Status & Appeals Portal](#3-user-account-status--appeals-portal)
  - [AI-Powered Report Analysis](#4-ai-powered-report-analysis)
  - [API Endpoints Reference](#5-api-endpoints-reference)
- [Environment Variables](#-environment-variables)
- [Deployment on Render](#-deployment-on-render)
- [Testing](#-testing)
- [License](#-license)

---

## 🌟 Overview

**SocialSphere** is a full-featured, responsive next-generation social communication platform. It combines real-time communication, rich media handling, tiered subscription billing, and real LLM AI suggestions into a cohesive Obsidian Dark aesthetic.

Engineered with modern architecture principles:
- **No TanStack Query / External Cache Bloat**: Fast, reliable React state management with Axios interceptors, silent token refresh, and manual state synchronization.
- **Pure Tailwind CSS**: Clean utility-first styling with zero legacy CSS dependencies.
- **Type Safety**: End-to-end TypeScript from Neon PostgreSQL schema to React 19 UI components.

---

## ✨ Key Features

### 1. Rich Post Composer
- **Multi-Media Grid Layouts**: Adaptive 1-image (full width), 2-image (2 columns), 3-image (1 + 2 stacked), and 4-image ($2 \times 2$ grid) displays with standard aspect ratios.
- **Emoji Picker**: Integrated popover picker (`emoji-picker-react`) with cursor-position insertion, search, and category navigation.
- **GIPHY Integration**: Search and embed trending GIFs directly into posts with lightweight previews and provider attribution.
- **Cloudinary Uploads**: High-speed image and video processing with server-side signature validation and format verification.
- **Threads & Engagements**: In-line replies, nested thread tree views, reposts, quote posts, likes, and bookmarks.

### 2. AI Post Assistant (OpenRouter LLM)
Powered by server-side OpenRouter API integration:
- **Improve Post**: Rewrites drafts for engagement and clarity while preserving tone.
- **Grammar & Spell Check**: Fixes punctuation and syntax instantly.
- **Tone Variations**: Switch between Professional, Casual, Friendly, Humorous, Engaging, and Viral styles.
- **Smart Expansion**: Expands bullet points or thoughts into detailed, well-structured posts.
- **Hashtag Recommendation**: Generates trending, context-aware hashtags.
- **Credit-Gated Quotas**: Enforces plan-based AI credit limits with monthly auto-resets.

### 3. Sphere AI Chatbot (OpenRouter LLM)
- **Universal Floating Assistant**: Available on every page through an animated, glowing floating Sphere AI logo button that expands into a sleek AI assistant window.
- **Dedicated Messages Workspace Integration**: Pinned official conversation inside the `/messages` page with live prompt chips, Markdown rendering, and copy actions.
- **Project-Specific Knowledge**: Answers platform questions, brainstorms viral post ideas, explains subscription plans & character quotas, and offers growth strategies.
- **Persistent Synchronization**: Real-time cross-tab and cross-page state synchronization so your chat is always preserved.

### 4. Monetization & Plans (Razorpay)
- **Tiered Plans**:
  - **Free (₹0/mo)**: 20 AI credits, 280 characters/post, basic suggestions.
  - **Plus (₹199/mo)**: 300 AI credits, 2,000 characters/post, verified blue badge, advanced AI tones.
  - **Pro (₹499/mo)**: 1,000 AI credits, 10,000 characters/post, verified badge, full AI suite & expansion.
- **Dual-Mode Razorpay Integration**:
  - Automatically handles standard **Checkout Orders (`/v1/orders`)** for test/standard accounts (UPI, Cards, Netbanking, Wallets).
  - Supports **Recurring Subscriptions (`/v1/subscriptions`)** when mandate plans are configured.
  - HMAC-SHA256 signature verification, webhook reconciliation, and automated entitlement updates.
- **Billing Dashboard**: Track current cycle dates, credit consumption gauges, and detailed transaction receipts.

### 5. Real-Time Messaging & Notifications
- **Direct Messaging (DMs)**: 1-on-1 private messaging powered by **Socket.IO** with live typing indicators and instant unread count sync.
- **Access Control**: Strict mutual-follow permission checks prevent unsolicited DMs.
- **Instant Alerts**: Real-time notification badges for likes, reposts, replies, mentions, and follow requests.

### 6. Privacy & Social Graph
- **Public vs. Private Profiles**: Toggle account privacy to require manual review for incoming follow requests.
- **Follow Request Workflow**: Pending requests panel to accept or decline followers.
- **Blocking & Protection**: Instant transactional cleanup when blocking users (removes follow links, hides posts and conversations).

### 7. Authentication & Security
- **Dual Auth Providers**: Email/Password (salted bcrypt hashes) and Google Sign-In (Firebase Admin).
- **JWT Architecture**: Short-lived access tokens with HTTP-only, secure refresh token rotation cookies.
- **Reverse Proxy Ready**: Configured with `trust proxy` and cross-site CORS for seamless production deployment behind cloud proxies.

### 8. Admin Dashboard & Community Moderation System
SocialSphere includes an enterprise-grade administration and community safety suite:
- **Dedicated Administration Area (`/admin/*`)**: Isolated administrative portal featuring branded dark-themed login, session duration controls, and automatic 15-minute token expiry.
- **Role-Based Access Control (RBAC)**: Enforced via `UserRole` (`USER`, `ADMIN`), dedicated admin JWTs (`verifyAdminAccessToken`), and rate-limited brute-force protection.
- **In-App Account & Post Reporting**: Users can report accounts and posts with structured violation categories and custom explanations. Snapshot preservation ensures reported post content and media URLs remain auditable even if deleted by authors.
- **Automated AI Report Analysis (OpenRouter)**: Real-time asynchronous worker queues new reports for AI review, assessing credibility (`CREDIBLE`, `INCONCLUSIVE`, `POTENTIALLY_ABUSIVE`), extracting verbatim quotes/evidence, evaluating user reporting patterns, and assigning risk tiers (`LOW`, `MEDIUM`, `HIGH`) to accelerate human review.
- **Multi-Tiered Enforcement Actions**: Administrators can dismiss reports, issue official account warnings, hide or restore individual posts, impose temporary suspensions (1, 7, or 30 days) with automatic session and socket revocation, execute permanent suspensions, or restore accounts.
- **User Appeals & Transparency (`/account/status`)**: Suspended or warned users are automatically routed to a dedicated Account Status center where they can inspect active penalties, review official moderation notices, and submit structured appeals.
- **Dual-Admin Appeal Review & Corrections**: Independent administrator workflow for upholding, reducing, or replacing suspensions with warnings, accompanied by a complete immutable audit log (`APPEAL_CORRECTED`).

---

## 🎨 Design System

SocialSphere uses an **Obsidian Dark** color identity:

| Element | Color Hex | Tailwind Class |
|---|---|---|
| **Background** | `#000000` | `bg-black` |
| **Primary Surface** | `#13171f` | `bg-surface-primary` |
| **Secondary Surface** | `#1e2430` | `bg-surface-secondary` |
| **Surface Hover** | `#283040` | `bg-surface-hover` |
| **Primary Accent (Brand Blue)** | `#1d9bf0` | `text-accent-blue` / `bg-accent-blue` |
| **Premium Accent (Violet)** | `#c084fc` | `text-premium-violet` / `bg-premium-violet` |
| **Primary Text** | `#ffffff` | `text-text-primary` |
| **Secondary Text** | `#94a3b8` | `text-text-secondary` |
| **Border Dark** | `#242b35` | `border-border-dark` |

---

## 🛠️ Tech Stack

### Frontend
- **Framework**: [React 19](https://react.dev/) + [Vite 8](https://vitejs.dev/)
- **Language**: TypeScript 5.x
- **Styling**: [Tailwind CSS 3.4](https://tailwindcss.com/) + PostCSS + Autoprefixer
- **State Management**: React State (`useState`, `useEffect`) + React Context + Redux Toolkit (for Socket.IO real-time slice)
- **Routing**: [React Router 7](https://reactrouter.com/)
- **Icons**: [Lucide React](https://lucide.dev/)
- **HTTP Client**: [Axios](https://axios-http.com/) with automated refresh token interceptor

### Backend
- **Runtime**: [Node.js](https://nodejs.org/) (ES Modules)
- **Server Framework**: [Express 5](https://expressjs.com/)
- **Language**: TypeScript 7.x
- **Database & ORM**: [PostgreSQL (Neon)](https://neon.tech/) with [Prisma ORM 7](https://www.prisma.io/) and `@prisma/adapter-pg`
- **Real-Time WebSockets**: [Socket.IO 4](https://socket.io/)
- **Authentication**: JWT (`jsonwebtoken`) + bcryptjs + Firebase Admin SDK
- **File Uploads**: Multer + [Cloudinary SDK](https://cloudinary.com/)
- **Payments**: [Razorpay](https://razorpay.com/) (Standard Orders + Subscriptions + Webhooks)
- **AI Engine**: [OpenRouter API](https://openrouter.ai/) (Chat Completions)

---

## 📂 Project Architecture

```
Socialsphere/
├── client/                     # Frontend Application (React 19 + Vite)
│   ├── public/                 # Static assets & icons
│   ├── src/
│   │   ├── api/                # Axios client, admin API client (adminApi)
│   │   ├── components/         # Composer, TweetCard, Sidebars, Modals, ReportModal, AccountAppeals
│   │   ├── features/           # Auth, Socket, Tweet, Sphere AI feature slices/hooks
│   │   ├── lib/                # Moderation labels, report evidence helpers
│   │   ├── pages/
│   │   │   ├── admin/          # AdminArea, AdminReports, AdminUsers, AdminAppeals, AdminActivity, ModerationForm
│   │   │   ├── AccountStatusPage.tsx # Suspended user portal & appeals interface
│   │   │   └── ... (Feed, Profile, Plans, Billing, Messages, Notifications)
│   │   ├── types/              # Global TypeScript interfaces, moderation types & Razorpay window types
│   │   ├── App.tsx             # Route definitions (/admin/* and /account/status guards)
│   │   └── main.tsx            # App mounting & context providers
│   ├── tailwind.config.js      # Obsidian Dark palette & typography tokens
│   └── package.json
│
├── server/                     # Backend API (Express 5 + Prisma 7)
│   ├── prisma/
│   │   ├── migrations/         # Incremental additive migrations (roles, reports, appeals)
│   │   └── schema.prisma       # Database schema (User, Tweet, Report, ModerationAction, Appeal)
│   ├── scripts/
│   │   └── provision-admin.ts  # CLI tool to provision dedicated admin accounts
│   ├── src/
│   │   ├── controllers/        # Admin, AdminReports, Moderation, Appeal, Report, Auth, Tweet, AI, etc.
│   │   ├── lib/                # Account status, Moderation, Report analysis (OpenRouter), JWT, Cloudinary, Razorpay
│   │   ├── middleware/         # Admin RBAC (requireAdmin), Auth verification, Multer validation
│   │   ├── routes/             # Admin, User, Tweet/Post, Auth, AI, Billing, Message routes
│   │   ├── socket.ts           # Socket.IO handlers, rooms & real-time restricted user disconnect
│   │   └── index.ts            # Server entry point, CORS, reverse proxy configuration
│   └── package.json
│
├── render.yaml                 # Infrastructure Blueprint for 1-click deployment on Render
└── README.md
```

---

## 🚀 Getting Started

### Prerequisites
- **Node.js**: `v20.x` or later
- **npm**: `v10.x` or later
- **PostgreSQL Database**: Free cloud database from [Neon](https://neon.tech/)
- **Cloudinary Account**: Free tier from [Cloudinary](https://cloudinary.com/)
- **Razorpay Account**: Test mode keys from [Razorpay Dashboard](https://dashboard.razorpay.com/)
- **OpenRouter Account**: API key from [OpenRouter](https://openrouter.ai/)

---

### 1. Backend Setup

1. **Navigate to the server directory**:
   ```bash
   cd server
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Configure environment variables**:
   Create a `.env` file in `server/` (refer to `server/.env.example`):
   ```env
   PORT=5000
   NODE_ENV=development
   DATABASE_URL="postgresql://<user>:<password>@<host>/<db>?sslmode=require"
   JWT_SECRET="your_jwt_access_secret_min_32_characters"
   JWT_REFRESH_SECRET="your_jwt_refresh_secret_min_32_characters"
   CLIENT_URL="http://localhost:5173"
   OPENROUTER_API_KEY="your_openrouter_api_key"
   OPENROUTER_MODEL="openrouter/free"
   RAZORPAY_KEY_ID="rzp_test_your_key_id"
   RAZORPAY_KEY_SECRET="your_razorpay_secret"
   CLOUDINARY_CLOUD_NAME="your_cloudinary_cloud_name"
   CLOUDINARY_API_KEY="your_cloudinary_api_key"
   CLOUDINARY_API_SECRET="your_cloudinary_api_secret"
   ```

4. **Sync the database schema**:
   ```bash
   npx prisma db push
   ```

5. **Generate the Prisma client**:
   ```bash
   npx prisma generate
   ```

6. **Start the backend development server**:
   ```bash
   npm run dev
   ```
   The API will be live at `http://localhost:5000`.

---

### 2. Frontend Setup

1. **Navigate to the client directory**:
   ```bash
   cd ../client
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Configure environment variables**:
   Create a `.env` file in `client/` (refer to `client/.env.example`):
   ```env
   VITE_API_URL="http://localhost:5000/api"
   VITE_SOCKET_URL="http://localhost:5000"
   VITE_RAZORPAY_KEY_ID="rzp_test_your_key_id"
   VITE_GIPHY_API_KEY="your_giphy_api_key"
   ```

4. **Start the frontend development server**:
   ```bash
   npm run dev
   ```
   Open your browser at `http://localhost:5173`.

---

## 🛡️ Admin Dashboard & Moderation Guide

SocialSphere provides an isolated, full-featured administration dashboard (`/admin/*`) and community moderation subsystem designed for production scale, privacy protection, and transparent appeals.

### 1. Admin Account Provisioning

Administrative accounts are strictly separated from standard social accounts. To provision an administrator:

1. **Deploy database migrations**:
   Ensure all schema migrations are applied to your database:
   ```bash
   cd server
   npx prisma migrate deploy
   ```
   > [!NOTE]
   > Existing user accounts automatically receive the `USER` role.

2. **Set one-time provisioning environment variables**:
   Configure the following variables in `server/.env` (or temporary CLI environment):
   - `ADMIN_EMAIL`: Valid, unused email address (e.g. `admin@socialsphere.com`).
   - `ADMIN_USERNAME`: 3–30 alphanumeric characters or underscores (e.g. `admin_master`).
   - `ADMIN_PASSWORD`: Strong password (min 16 characters, max 72 UTF-8 bytes).

3. **Execute the provisioning script**:
   ```bash
   npx prisma generate
   npm run admin:provision
   ```
   > [!IMPORTANT]
   > Once provisioning succeeds, immediately remove `ADMIN_EMAIL`, `ADMIN_USERNAME`, and `ADMIN_PASSWORD` from your `.env` file. The script securely hashes the password with 12 bcrypt salt rounds and stores the user with the `ADMIN` role.

---

### 2. Admin Portal Features

Navigate to `/admin/login` in your browser to sign in:

* **Session Security**: Admin access tokens are kept in browser memory and expire after 15 minutes. Reloading or navigating away requires re-authentication. Brute-force protection limits failed login attempts (max 10 attempts per 15-minute window per IP) with constant-time dummy hashing.
* **Dashboard Overview (`/admin/dashboard`)**: Displays live platform metrics including Total Social Accounts, Active Users, Pending Reports, Resolved Reports, Suspended Accounts, and Pending Appeals.
* **Reports Center (`/admin/reports`)**:
  - Filter reports by status (`ALL`, `PENDING`, `UNDER_REVIEW`, `RESOLVED`, `DISMISSED`) and target type (`POST`, `USER`).
  - View real-time **AI Risk badges** (`LOW`, `MEDIUM`, `HIGH`) generated by the OpenRouter analysis worker.
  - Review submitted complaints with verbatim excerpts, post content snapshots, media attachments, and the reported user's prior violation history.
  - Preserves post snapshots and media URLs even if the author deletes the post after being reported.
* **User Management (`/admin/users`)**: Search accounts by username or email. View received report counts, warning history, active suspension details, and execute direct moderation actions.
* **Appeals Management (`/admin/appeals`)**: Review incoming user appeals for warnings, post removals, and account suspensions.
* **Audit Activity Log (`/admin/activity`)**: Read-only chronological timeline of all administrative decisions, report status changes, and appeal resolutions.

---

### 3. Moderation Actions & Penalty System

Administrators can execute targeted actions from the report or user review panels:

| Action | Target | Description | Effect on User |
|---|---|---|---|
| `DISMISS` | Report | Dismiss unfounded report | Report marked `DISMISSED`; no penalty. |
| `WARN` | User / Post | Issue an official policy warning | Logs warning and sends real-time `MODERATION` notice. |
| `HIDE_POST` | Post | Remove post from public feeds | Sets `hiddenAt`; post is hidden from timelines and search. |
| `RESTORE_POST` | Post | Restore previously hidden post | Clears `hiddenAt`; restores post visibility. |
| `SUSPEND_TEMPORARY` | User | Time-bounded suspension (1, 7, 30 days) | Revokes active sessions, disconnects sockets, blocks access until expiration. |
| `SUSPEND_PERMANENT` | User | Permanent ban (requires confirmation flag) | Revokes all sessions, disconnects sockets, indefinitely blocks access. |
| `RESTORE_ACCOUNT` | User | Lift suspension immediately | Clears suspension dates; restores full account access. |

> [!NOTE]
> Database transactions utilize PostgreSQL row-level locks (`SELECT ... FOR NO KEY UPDATE`) during moderation execution to prevent race conditions. Administrators cannot moderate their own accounts or other administrators.

---

### 4. User Account Status & Appeals Portal (`/account/status`)

SocialSphere prioritizes transparency and due process for all community members:

1. **Automatic Account Protection**:
   - If an account is suspended, all API endpoints (except `/api/auth/status` and `/api/auth/appeals`) return `403 Forbidden` (`code: ACCOUNT_SUSPENDED`).
   - The frontend automatically redirects suspended users to `/account/status`.
2. **Transparent Violation Details**:
   - Displays suspension classification (`Temporary` vs. `Permanent`), official reason, start date, expiration timestamp, and administrative notices.
3. **Structured Appeals Process**:
   - Users can appeal any warning, post removal, or suspension directly from `/account/status`.
   - Each moderation action accepts one appeal with up to 2,000 characters of explanation and optional supporting details.
4. **Dual-Admin Review Workflow**:
   - The original issuing administrator can select **Revoke suspension and issue warning** to restore account access.
   - Overturning an upheld penalty, reducing suspension duration, or restoring accounts/posts requires review by a **second, independent administrator** to guarantee impartiality.
   - Every appeal decision or subsequent correction records a new audit entry in the activity log and dispatches an official notification to the appellant.

---

### 5. AI-Powered Report Analysis Engine

New and existing reports are queued for automated AI analysis using OpenRouter (`OPENROUTER_MODEL`):

- **Asynchronous Queue**: The API records reports immediately, and a background daemon processes pending reports every 5 seconds.
- **Structured Evidence Evaluation**: The AI generates a structured advisory report containing:
  - **Summary**: Concise synopsis of the allegation.
  - **Potential Violations**: Identified policy categories.
  - **Verbatim Evidence**: Extracted quotes from the reported content or explanation.
  - **Credibility Assessment**: Categorized as `CREDIBLE`, `INCONCLUSIVE`, or `POTENTIALLY_ABUSIVE`.
  - **Reporting Patterns**: Evaluation of volume, similarity, and submission timing.
  - **Risk Level**: Triaged as `LOW`, `MEDIUM`, or `HIGH` risk.
  - **Suggested Action & Limitations**: Actionable next steps and identified evidentiary gaps.
- **Advisory Guardrails**: AI insights are strictly advisory to accelerate human triage; final enforcement decisions are made exclusively by authorized administrators.

---

### 6. API Endpoints Reference

#### Admin & Moderation Endpoints (`/api/admin`)
| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `POST` | `/api/auth/admin/login` | Public | Authenticate admin credentials and issue 15-minute token |
| `GET` | `/api/admin/overview` | Admin | Real-time counts of users, suspensions, reports, and appeals |
| `GET` | `/api/admin/reports` | Admin | List reports with `status`, `type`, and `page` query filters |
| `GET` | `/api/admin/reports/:reportId` | Admin | Fetch report detail, captured snapshots, AI analysis, and history |
| `PATCH` | `/api/admin/reports/:reportId/review` | Admin | Transition pending report status to `UNDER_REVIEW` |
| `GET` | `/api/admin/users` | Admin | Search users by username or email with report/warning metrics |
| `GET` | `/api/admin/users/:userId` | Admin | Retrieve user moderation history and account status |
| `POST` | `/api/admin/moderation` | Admin | Execute moderation action (Dismiss, Warn, Hide, Suspend, Restore) |
| `GET` | `/api/admin/appeals` | Admin | List appeals (`status=pending`, `decided`, or `all`) |
| `GET` | `/api/admin/appeals/:appealId` | Admin | Fetch appeal dossier, appellant statements, and history |
| `PATCH` | `/api/admin/appeals/:appealId/decision` | Admin | Submit appeal decision or correct prior ruling |
| `GET` | `/api/admin/activity` | Admin | Paginated audit log of all moderation and appeal actions |

#### User Reporting & Account Status Endpoints
| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `POST` | `/api/posts/:targetId/report` | User | Submit a report against a post (max 5/hr) |
| `POST` | `/api/users/:targetId/report` | User | Submit a report against a user profile (max 5/hr) |
| `GET` | `/api/auth/status` | User (including suspended) | View active suspension details and moderation notices |
| `GET` | `/api/auth/appeals` | User (including suspended) | List moderation actions eligible for appeal |
| `POST` | `/api/auth/appeals` | User (including suspended) | Submit an appeal for an eligible moderation action |

---

## 🔑 Environment Variables

### Backend (`server/.env`)

| Variable | Description | Example / Default |
|---|---|---|
| `PORT` | Local server port | `5000` |
| `NODE_ENV` | Environment mode | `development` / `production` |
| `DATABASE_URL` | Neon PostgreSQL pooled connection string | `postgresql://...@neon.tech/db?sslmode=require` |
| `JWT_SECRET` | Secret key for signing access tokens (min 32 chars) | Random 64-char hex string |
| `JWT_REFRESH_SECRET` | Secret key for signing refresh tokens | Random 64-char hex string |
| `CLIENT_URL` | Allowed frontend origin(s) for CORS and cookies | `https://socialsphere-zhzd.onrender.com` or `http://localhost:5173` |
| `OPENROUTER_API_KEY` | OpenRouter LLM API key | `sk-or-v1-...` |
| `OPENROUTER_MODEL` | AI model identifier | `openai/gpt-4o-mini` |
| `ADMIN_EMAIL` | One-time admin provisioning email | `admin@socialsphere.com` |
| `ADMIN_USERNAME` | One-time admin provisioning username | `admin_master` |
| `ADMIN_PASSWORD` | One-time admin provisioning password (min 16 chars) | `SuperSecretPassword123!` |
| `RAZORPAY_KEY_ID` | Razorpay Key ID | `rzp_test_...` |
| `RAZORPAY_KEY_SECRET` | Razorpay Key Secret | `S57j1...` |
| `RAZORPAY_WEBHOOK_SECRET` | Optional webhook verification secret | Webhook secret from dashboard |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary Cloud Name | `your_cloud_name` |
| `CLOUDINARY_API_KEY` | Cloudinary API Key | `123456789...` |
| `CLOUDINARY_API_SECRET` | Cloudinary API Secret | `secret_...` |

### Frontend (`client/.env`)

| Variable | Description | Example / Default |
|---|---|---|
| `VITE_API_URL` | Backend API base URL (with or without `/api`) | `https://sccialsphere-backend.onrender.com/api` |
| `VITE_SOCKET_URL` | Socket.IO server URL | `https://sccialsphere-backend.onrender.com` |
| `VITE_OPENROUTER_API_KEY` | Client fallback key for Sphere AI chat | `sk-or-v1-...` |
| `VITE_RAZORPAY_KEY_ID` | Razorpay public Key ID | `rzp_test_...` |
| `VITE_GIPHY_API_KEY` | GIPHY public API key | `sXpGF...` |

---

## ☁️ Deployment on Render

SocialSphere includes a ready-to-use [`render.yaml`](./render.yaml) specification to deploy both frontend and backend separately on [Render](https://render.com).

### Manual Dashboard Deployment

#### Backend (Web Service)
* **Root Directory**: `server`
* **Runtime**: `Node`
* **Build Command**: `npm install --include=dev && npm run build`
* **Start Command**: `npm start`
* **Health Check Path**: `/health`
* **Environment Variables**: Add all variables from the backend table above.

#### Frontend (Static Site)
* **Root Directory**: `client`
* **Build Command**: `npm install --include=dev && npm run build`
* **Publish Directory**: `dist`
* **Redirects/Rewrites**:
  * **Source**: `/*`
  * **Destination**: `/index.html`
  * **Action**: `Rewrite`
* **Environment Variables**: Set `VITE_API_URL` to your backend URL + `/api`.

> [!TIP]
> After deploying both services, set `CLIENT_URL` in your backend environment to your live frontend URL (`https://socialsphere-zhzd.onrender.com`).

---

## 🧪 Testing

The backend includes comprehensive automated unit and integration tests:

```bash
cd server

# Test admin authentication & dashboard access
npm run test:admin

# Test user and post report submission & rate limits
npm run test:reports

# Test OpenRouter AI report analysis queue & worker recovery
npm run test:report-analysis

# Test moderation enforcement, warnings, post hiding & suspensions
npm run test:moderation

# Test appeals lifecycle, dual-admin review & ruling corrections
npm run test:appeals

# Test billing primitives, INR paise conversion, grapheme limits & HMAC signatures
npm run test:billing-unit

# Test authentication & token refresh
npm run test:auth

# Test post threads, replies & quote posts
npm run test:tweets

# Test direct message real-time delivery & access control
npm run test:dm

# Run the complete test suite
npm run test
```

---

## 📄 License

This project is licensed under the **ISC License**. Feel free to use and adapt it for learning or personal projects.

---

<div align="center">
  <sub>Built with ❤️ by Vansh Nagpal & contributors.</sub>
</div>
