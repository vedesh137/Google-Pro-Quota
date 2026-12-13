# ProQuota

Dark-mode dashboard for tracking **Google AI Pro** quotas across **Google AI Studio**, **Gemini Web Chat**, and **Google Antigravity** with real-time usage tracking, burn-rate analytics, and customizable limit alerts.

## Features

- **Unified Quota Tracking:** Monitors 12 quota pools across Google AI Studio (web compute, RPD, TPM, bundled API credits), Gemini Web Chat (5-hour rolling pool, weekly cap, Deep Research, media/1M context), and Google Antigravity (5-hour agentic IDE pool, weekly capacity, Gemini CLI/Code Assist, Flow credits).
- **Real-Time Countdowns & Live Monitor:** Live ticking reset countdowns, hourly burn-rate estimates, exhaustion ETA projections, and a toggleable Live Monitor session tracker.
- **Limit Alerts & Thresholds:** Multi-tier warning and critical thresholds with visual banners, toast notifications, optional Web Audio chime, and per-pool calibration.
- **Analytics & Audit Trail:** Pool utilization vs. threshold bar chart, 8-hour rolling burn trajectory, searchable usage log, and CSV export.
- **Cloud Sync + Local Workspace:** Works immediately with browser `localStorage`, or sign in with Google to sync quotas, logs, and alert rules across devices via Firebase Firestore.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, Lucide React
- **Auth & Persistence:** Firebase Authentication (Google Sign-In) & Cloud Firestore

---

## Run Locally

### Prerequisites

- **Node.js** 20 or higher
- **npm** 10 or higher

### 1. Clone and install dependencies

```bash
git clone <your-repo-url>
cd <your-repo-folder>
npm install
```

### 2. Start the development server

```bash
npm run dev
```

Open `http://localhost:3000` in your browser.

### 3. Available scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts Vite dev server on port `3000` |
| `npm run build` | Builds the production bundle into `dist/` |
| `npm run preview` | Previews the production build locally |
| `npm run lint` | Runs TypeScript type-checking (`tsc --noEmit`) |

---

## Firebase Setup (Optional for Cloud Sync)

The app runs out of the box in local mode. If you are deploying to your own Firebase project:

1. Create a project in the [Firebase Console](https://console.firebase.google.com/), enable **Google Sign-In** under **Authentication**, and create a **Cloud Firestore** database.
2. Replace `firebase-applet-config.json` in the project root with your web app's Firebase config (including `firestoreDatabaseId`, using `"(default)"` if using the default database).
3. Add your deployment domain to **Authentication → Settings → Authorized domains**.
4. Deploy the included Firestore security rules (`firestore.rules`):

```bash
npm install -g firebase-tools
firebase login
firebase deploy --only firestore:rules
```

---

## Deploy & Host

Because ProQuota is a static Vite React SPA with client-side Firebase integration, you can host the `dist/` output on any static host or container platform.

### Option 1: Firebase Hosting

```bash
npm run build
firebase init hosting   # Select dist as public directory, configure as SPA (rewrite to /index.html)
firebase deploy --only hosting
```

### Option 2: Vercel or Netlify

- **Build command:** `npm run build`
- **Output directory:** `dist`
- **SPA fallback:** Rewrite all routes to `/index.html`

### Option 3: Google Cloud Run

Publish directly from Google AI Studio, or deploy the built static bundle using `gcloud run deploy` with an Nginx/Caddy static container serving `dist/` on port `8080`.
