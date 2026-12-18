# PeerPrep

PeerPrep is a full-stack mock interview platform for matching candidates with interviewers, running live practice sessions, sharing interview experiences, and tracking feedback.

The application has a React/Vite frontend and an Express, MongoDB, and Socket.IO backend. Live sessions use WebRTC for audio, video, and screen sharing, while Socket.IO synchronizes the interview room and matching updates.

## Features

- Register, sign in, and manage a profile and interview preferences.
- Start an instant interview search with preferences for interview type, difficulty, company, language, identity, and role.
- Schedule an interview with a preferred time window.
- Match candidates only with interviewers. Interviewers provide their company, designation and experience, and can also practice as candidates.
- Join a role-specific live room: interviewers share questions and view screen shares; candidates use the editor, execution results, and private notes alongside video and audio.
- Run code with custom input or sample tests, and submit curated questions against hidden tests using an isolated Judge0 service.
- Interviewers submit post-interview ratings; candidates can view their feedback in interview history and feedback averages.
- Practice a text-based AI interview with Groq, ask for hints, run code, and receive a structured report.
- Create, browse, filter, read, and upvote community interview experiences.
- Use light or dark theme preferences in the frontend.

## Stack

| Area | Technologies |
| --- | --- |
| Frontend | React 18, Vite, React Router, Tailwind CSS, Axios, Socket.IO Client, Monaco Editor, Tiptap |
| Backend | Node.js, Express, MongoDB, Mongoose, Socket.IO, JWT, bcryptjs, Nodemailer |
| Live media | WebRTC browser APIs |

## Repository Layout

```text
peerprep/
|-- backend/                 # Express API, Socket.IO server, MongoDB models, matching services
|-- frontend/                # React/Vite single-page application
|   |-- src/assets/          # Images imported and fingerprinted by Vite builds
|   |-- src/components/      # Reusable UI and feature components
|   |-- src/pages/           # Application route views
|   |-- src/services/        # HTTP client configuration
|   `-- vercel.json          # SPA rewrite configuration for Vercel
|-- EMAIL_SETUP.md           # Gmail App Password email configuration details
`-- README.md
```

## Prerequisites

- Node.js 18 or later
- npm
- A MongoDB replica set (including Atlas) for transactional matching; a standalone local MongoDB server does not support those transactions.
- A modern browser with camera, microphone, and screen-sharing permissions for live sessions

## Local Development

Install and run the backend and frontend in separate terminals.

### 1. Configure the backend

```bash
cd backend
npm install
```

Create `backend/.env`:

```env
PORT=5000
MONGO_URI=mongodb_connection_string
JWT_SECRET=long_random_secret
FRONTEND_URL=http://localhost:5173

# Optional: enables welcome, scheduling, and match notification emails.
EMAIL_USER=your_gmail_address@gmail.com
EMAIL_PASSWORD=your_16_character_gmail_app_password
```

`MONGO_URI` and `JWT_SECRET` are required. Email credentials are optional; without them the server continues to run and email notifications are skipped. See [EMAIL_SETUP.md](EMAIL_SETUP.md) for Gmail configuration details.

Start the API and Socket.IO server:

```bash
npm run dev
```

The backend listens on `http://localhost:5000` by default. `GET /` returns `API running` as a basic health check.

### 2. Configure the frontend

```bash
cd ../frontend
npm install
```

For local development, no frontend environment file is required because the app defaults to `http://localhost:5000` and Vite proxies `/api` there. To target a different backend, create `frontend/.env.local`:

```env
VITE_BACKEND_URL=https://your-backend.example.com
```

Start Vite:

```bash
npm run dev
```

Open `http://localhost:5173`.

## Code execution setup

Code execution requires a separate Judge0 or JDoodle service. The application does not execute code locally. For JDoodle, set `EXECUTION_PROVIDER=jdoodle`, `JDOODLE_CLIENT_ID` and `JDOODLE_CLIENT_SECRET` in `backend/.env`; see [backend/.env.example](backend/.env.example). JDoodle's REST output can combine program and error output, so its results report output matching rather than an authoritative exit status, and execution consumes one credit per case. For Judge0, configure `JUDGE0_URL`, the authentication header/key if required by your provider, and the four `JUDGE0_LANGUAGE_*` IDs. Obtain IDs from your host's `/languages` endpoint and ensure its sandbox enforces disabled network access and resource limits. Never expose provider credentials in frontend configuration.

For Judge0 CE on RapidAPI, use `JUDGE0_URL=https://judge0-ce.p.rapidapi.com`, `JUDGE0_AUTH_HEADER=X-RapidAPI-Key`, and `JUDGE0_RAPIDAPI_HOST=judge0-ce.p.rapidapi.com`. Set `JUDGE0_API_KEY` privately in `backend/.env` after subscribing. Query that instance's languages to choose the four language IDs.

Run `npm run seed:questions` from `backend` to add the starter question to the configured database. The script inserts it only if that title and version do not already exist. In a live room, select a question to run samples or submit, or choose custom input without a question. Submissions reveal only hidden-test totals. Jobs are processed by the backend and retained for seven days. Limits are five requests per user per minute, at most two active jobs per user, twelve cases per run, and a 100-job queue; concurrent admission checks are best-effort, so enforce additional provider-level quotas. A worker processes one execution at a time per backend instance. Interrupted jobs are marked failed after their lease expires and can be retried.

## AI interviewer setup

Set `GROQ_API_KEY` and optionally `GROQ_MODEL` in `backend/.env`. Never commit this file or expose its values in frontend configuration. The AI service reads this file and uses a token derived from `JWT_SECRET` for internal calls. Install and run it separately:

```powershell
cd ai-service
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
.\.venv\Scripts\python -m uvicorn main:app --host 127.0.0.1 --port 8001
```

Express uses `AI_SERVICE_URL` (default `http://127.0.0.1:8001`). Keep this service on a private network; if it runs on another host use TLS and restrict network access. Select **AI Interviewer** on the dashboard and upload a text-based PDF resume (up to 2 MB and 10 pages). Extracted resume text is stored with the interview and sent to Groq to personalize questions and feedback; temporary uploads expire after 24 hours. The original PDF is not saved. Available topic and difficulty combinations come from published questions; the initial seed contains one DSA beginner question. Interviews store their conversation, code, deadline, and report in MongoDB. The model also receives the question, recent conversation, a bounded code snapshot, and a sanitized summary of the latest completed submission; hidden test inputs are never sent to it. JDoodle output matching is not proof of a successful process exit, and AI scores are estimates rather than objective grades.

In an AI interview, choose **Start voice** to hear the interviewer and speak answers. Speech recognition is provided by the browser, currently configured for English; support varies by browser, and the browser may send audio to its speech-recognition provider. A pause can end an answer, or the candidate can choose **Done speaking**. Voice can be paused and text chat remains available. Use HTTPS or localhost and grant microphone permission when prompted. The application stores recognized answers as interview text, not audio recordings.

## Production Build

```bash
cd frontend
npm run build
```

Vite writes the production application to `frontend/dist`. Image URLs in `src/config/assets.js` are ES module imports, so Vite emits their hashed production files to `dist/assets` and rewrites their references during the build.

Preview a completed build locally with:

```bash
npm run preview
```

## Deployment

Deploy the frontend as a static Vite site and set `VITE_BACKEND_URL` to the public URL of the backend. The supplied `frontend/vercel.json` handles single-page-app route rewrites on Vercel.

Deploy the backend to a host that supports a persistent Node.js process and WebSocket connections. The backend runs Socket.IO and in-process matching jobs: scheduled matching checks run every minute and expired instant requests are cleaned up every five minutes. A purely serverless deployment is not suitable without moving those responsibilities to durable external services.

Set these backend environment variables in the host:

```env
PORT=5000
MONGO_URI=mongodb_connection_string
JWT_SECRET=long_random_secret
FRONTEND_URL=https://your-frontend.example.com
EMAIL_USER=your_gmail_address@gmail.com
EMAIL_PASSWORD=your_gmail_app_password
```

Use HTTPS in production. Browser camera, microphone, screen sharing, and WebRTC behavior depend on a secure context.

## Application Routes

| Route | Access | Purpose |
| --- | --- | --- |
| `/` | Public | Home page |
| `/login` | Public | Sign in |
| `/register` | Public | Create an account |
| `/dashboard` | Authenticated | Interview overview |
| `/find-interview` | Authenticated | Instant and scheduled matching flow |
| `/my-interviews`, `/scheduled-interviews` | Authenticated | Upcoming scheduled interviews |
| `/matchroom/:sessionId` | Authenticated | Live interview room |
| `/ai-interview`, `/ai-interview/:id` | Authenticated | AI interview setup, session, and report |
| `/feedback` | Authenticated | Feedback analytics |
| `/profile`, `/settings` | Authenticated | Profile management |
| `/experiences`, `/interview-experiences` | Public | Community interview experiences |
| `/experiences/:id` | Public | Experience detail |

## API Overview

All protected API requests require the JWT in the `x-auth-token` header. The frontend adds this header from local storage automatically.

| Group | Endpoints |
| --- | --- |
| Authentication | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/user`, `PUT /api/auth/preferences`, `PUT /api/auth/profile` |
| Matching | `POST /api/matching/instant`, `POST /api/matching/scheduled`, `PATCH /api/matching/scheduled/:requestId` (unmatched requests), `POST /api/matching/try-match/:requestId`, `GET /api/matching/request/:requestId`, `POST /api/matching/cancel/:requestId`, `GET /api/matching/active`, `GET /api/matching/scheduled-list` |
| Feedback | `POST /api/feedback`, `GET /api/feedback/history`, `GET /api/feedback/stats` |
| Experiences | `POST /api/experiences`, `GET /api/experiences`, `GET /api/experiences/:id`, `POST /api/experiences/:id/upvote` |
| AI interviews | `GET /api/ai-interviews`, `POST /api/ai-interviews`, `GET /api/ai-interviews/:id`, `PUT /api/ai-interviews/:id/code`, `POST /api/ai-interviews/:id/{start,message,hint,finish}` |

## Matching Behavior

- Instant and scheduled searches match compatible candidates and interviewers only; same-role fallback is disabled. Old instant requests expire after one hour.
- Scheduled matching checks run every minute. A signed-in user must connect with their JWT in the Socket.IO handshake.

## Verification

The frontend build can be checked with:

```bash
cd frontend
npm run build
```

Run `npm test` in `backend` for the execution-provider adapter tests. The role interview integration test requires frontend dependencies and a disposable MongoDB replica set: set `ROLE_TEST_MONGO_URI` to a dedicated test database before running `node --test tests/role-interview.test.js` from `backend`. It creates test records, so never point it at production. `backend/tests/manual-jdoodle-e2e.js` uses the dedicated local `peerprep_execution_test` database and an API on port 5015; it consumes JDoodle credits. `backend/test-scheduled-flow.js` is a manual database exercise that creates and changes matching records; do not run it against production data.

Run `npm test` in `frontend` for voice-control tests using simulated browser speech APIs. The test dependency requires Node.js 20 or later.

## Additional Documentation

- [EMAIL_SETUP.md](EMAIL_SETUP.md): Configure Gmail App Password notifications.
- [AUTO_JOIN_FEATURE.md](AUTO_JOIN_FEATURE.md): Match-room auto-join behavior.
- [FALLBACK_MATCHING_IMPLEMENTATION.md](FALLBACK_MATCHING_IMPLEMENTATION.md): Scheduled matching fallback design.
- [INTERVIEW_CONNECTION_FLOW.md](INTERVIEW_CONNECTION_FLOW.md): Interview connection flow.
- [SCHEDULED_INTERVIEWS_IMPLEMENTATION.md](SCHEDULED_INTERVIEWS_IMPLEMENTATION.md): Scheduled interview implementation notes.

## License

This repository does not declare an open-source license. Treat it as private unless the project owners provide one.
