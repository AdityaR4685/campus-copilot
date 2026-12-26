# Campus Copilot — AI-Powered Study Assistant

Campus Copilot is a full-stack Retrieval-Augmented Generation (RAG) study workspace built with **React + Vite + Tailwind CSS**, **Node.js + Express**, **Supabase (PostgreSQL + pgvector + Auth + Private Storage)**, and the **Google Gemini API** (`@google/genai`).

---

## Tech Stack

- **Frontend**: React 19, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), React Router v7, Recharts, Lucide React, `react-markdown`, `remark-gfm`, `@supabase/supabase-js`
- **Backend**: Node.js (`>=20.0.0`, ESM), Express 5, Helmet, CORS, `express-rate-limit`, Multer, `pdf-parse` v2, `@google/genai`, `@supabase/supabase-js`
- **Database & Auth**: Supabase PostgreSQL, `pgvector` (768-dimensional HNSW cosine index), Row Level Security (RLS), Supabase Auth, Private Supabase Storage (`study-materials`)
- **AI Models (configurable)**: `gemini-3.5-flash-lite` (chat, quizzes, summaries) and `gemini-embedding-001` (`768` dimensions)

---

## Features

- **Authentication & Per-Student Isolation**: Supabase Auth sign-up, sign-in, and sign-out (`AuthContext`), Bearer JWT verification on all protected `/api/*` routes, and PostgreSQL Row Level Security (RLS) across all tables and private storage objects.
- **PDF Document Management**: Drag-and-drop PDF uploads (default limit 20 MB; validated by `.pdf` extension, MIME type, and `%PDF-` magic header), private Supabase Storage persistence, page-preserving text extraction (`pdf-parse` v2), overlapping chunking, Gemini vector embeddings, short-lived signed URL previews (300 s), and cascading deletion across chunks, database records, and Storage objects.
- **Citation-Backed RAG AI Chatbot**: Semantic retrieval via `pgvector` (`match_document_chunks` RPC), Server-Sent Events (SSE) token streaming (`POST /api/chat/stream`) plus standard JSON responses (`POST /api/chat`), clickable inline citations (`[Document Title, p. X]`) with an excerpt inspector, document-scope filtering, conversation creation/renaming/deletion, and explicit abstention when uploaded materials lack supporting evidence.
- **AI Quiz Generator**: Generates 5, 10, or 15 grounded 4-option multiple-choice questions by document or topic, performs server-side grading, persists quiz attempts, and displays per-question explanations with source page references.
- **AI Study Summarizer & Persistent Summary History**: Generates structured Markdown study guides grounded in selected documents or topics, automatically persists each summary to `public.summaries` (`GET /api/summaries`, `POST /api/summaries/generate`, `GET /api/summaries/:id`, `DELETE /api/summaries/:id`), and provides a searchable saved-summary library with copy-to-clipboard, `.md` export, and delete confirmation.
- **Dashboard, History & Settings**: Learning overview metrics and quiz score trends, searchable conversation and quiz archive, profile/study goal customization, `System` / `Light` / `Dark` theme persistence synced to `profiles`, and live `/api/health` configuration diagnostics in Settings.

---

## Project Structure

```text
campus_copilot/
├── backend/
│   ├── src/
│   │   ├── config/
│   │   │   ├── env.js                  # Environment parsing & placeholder/readiness checks
│   │   │   └── supabase.js             # Admin & helper Supabase clients
│   │   ├── controllers/
│   │   │   ├── authController.js       # /api/auth/me profile read & update
│   │   │   ├── chatController.js       # Conversations & RAG chat / SSE streaming
│   │   │   ├── dashboardController.js  # Aggregated study metrics
│   │   │   ├── documentController.js   # PDF upload, ingestion, signed URLs & deletion
│   │   │   ├── quizController.js       # Quiz generation, submission grading & review
│   │   │   └── summaryController.js    # Summary generation, listing, retrieval & deletion
│   │   ├── middleware/
│   │   │   ├── asyncHandler.js         # Async Express error forwarding
│   │   │   ├── auth.js                 # Supabase Bearer JWT verification
│   │   │   ├── errorHandler.js         # 404 & sanitized AppError/500 responses
│   │   │   ├── upload.js               # Multer in-memory single-PDF upload guard
│   │   │   └── validateUuid.js         # Route :id UUID validation
│   │   ├── repositories/
│   │   │   ├── conversationRepository.js
│   │   │   ├── documentRepository.js
│   │   │   ├── profileRepository.js
│   │   │   ├── quizRepository.js
│   │   │   └── summaryRepository.js    # CRUD queries for public.summaries
│   │   ├── routes/
│   │   │   ├── authRoutes.js
│   │   │   ├── chatRoutes.js
│   │   │   ├── dashboardRoutes.js
│   │   │   ├── documentRoutes.js
│   │   │   ├── quizRoutes.js
│   │   │   └── summaryRoutes.js
│   │   ├── services/
│   │   │   ├── geminiService.js        # Embeddings, RAG streaming, quiz & summary prompts
│   │   │   ├── pdfService.js           # Page-preserving PDF text extraction
│   │   │   ├── ragService.js           # Similarity filtering, excerpt sampling & quiz grading
│   │   │   └── storageService.js       # Private Supabase Storage upload, signed URL & delete
│   │   ├── utils/
│   │   │   ├── chunker.js              # PDF validation, normalization & overlapping chunker
│   │   │   └── errors.js               # Typed AppError helpers
│   │   ├── app.js                      # Express app, Helmet, CORS, rate limiter & /api/health
│   │   └── server.js                   # HTTP server entrypoint
│   ├── tests/
│   │   ├── integration/
│   │   │   ├── ragLive.test.js
│   │   │   └── summaryLive.test.js
│   │   ├── authAndRoutes.test.js
│   │   ├── chunker.test.js
│   │   ├── ragAndQuiz.test.js
│   │   └── summaries.test.js
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── ui/                     # Reusable UI primitives
│   │   │   │   ├── badge.jsx
│   │   │   │   ├── button.jsx
│   │   │   │   ├── card.jsx
│   │   │   │   ├── input.jsx
│   │   │   │   ├── progress.jsx
│   │   │   │   ├── separator.jsx
│   │   │   │   └── table.jsx
│   │   │   ├── AppLayout.jsx           # Responsive sidebar/drawer shell & theme toggle
│   │   │   ├── ConfigBanner.jsx        # Frontend/backend environment diagnostics banner
│   │   │   ├── ConfirmDialog.jsx       # Confirmation modal built on ModalDialog
│   │   │   ├── MarkdownRenderer.jsx    # Markdown + GFM renderer for chat & summaries
│   │   │   ├── ModalDialog.jsx         # Accessible native <dialog> modal wrapper
│   │   │   ├── ProtectedRoute.jsx      # Auth session gate
│   │   │   └── Skeleton.jsx            # Loading skeletons
│   │   ├── context/
│   │   │   ├── AuthContext.jsx
│   │   │   ├── ThemeContext.jsx
│   │   │   └── ToastContext.jsx
│   │   ├── lib/
│   │   │   ├── api.js                  # REST, XHR progress upload & SSE streaming helpers
│   │   │   ├── supabase.js             # Browser Supabase client
│   │   │   └── utils.js                # Classname helper (cn)
│   │   ├── pages/
│   │   │   ├── ChatPage.jsx
│   │   │   ├── DashboardPage.jsx
│   │   │   ├── DocumentsPage.jsx
│   │   │   ├── HistoryPage.jsx
│   │   │   ├── LoginPage.jsx
│   │   │   ├── QuizzesPage.jsx
│   │   │   ├── RegisterPage.jsx
│   │   │   ├── SettingsPage.jsx
│   │   │   └── SummariesPage.jsx
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── .env.example
│   ├── index.html
│   ├── jsconfig.json
│   ├── package.json
│   ├── vercel.json                     # Vercel SPA rewrite configuration
│   └── vite.config.js
├── supabase/
│   └── migrations/
│       ├── 001_initial_schema.sql
│       ├── 002_fix_match_document_chunks_search_path.sql
│       └── 003_add_summaries_table.sql
├── .gitignore
├── render.yaml                         # Render Blueprint for backend/
└── README.md
```

---

## Architecture Overview & RAG Workflow

### System Architecture

- **Frontend (`frontend/`)**: React SPA served via Vite in development or static assets on Vercel in production. Authenticates students directly with Supabase Auth and sends `Authorization: Bearer <access_token>` to the Express API (`VITE_API_URL`).
- **Backend (`backend/`)**: Express 5 REST + SSE API protected by `helmet`, origin-checked `cors` (`credentials: true`), and a 120 req/min/IP rate limiter under `/api`. Verifies Supabase JWTs via `getSupabaseAdmin().auth.getUser(token)` and interacts with PostgreSQL, `pgvector`, Storage, and Gemini.
- **Database & Storage (`supabase/`)**: PostgreSQL with `pgcrypto` and `vector`, RLS policies on all 8 user tables, `match_document_chunks` RPC function, and a private `study-materials` Storage bucket.

### RAG Workflow

1. **PDF Ingestion (`POST /api/documents/upload`)**:
   - Validates file extension (`.pdf`), MIME type (`application/pdf` / `application/x-pdf`), `%PDF-` signature, and size (`MAX_FILE_SIZE_MB`, default 20 MB).
   - Uploads raw PDF bytes to private Supabase Storage (`<userId>/<documentId>/<sanitizedFileName>`), creates a `documents` row (`processing`), extracts text page-by-page with `pdf-parse` v2, and splits pages into overlapping chunks (`chunkSize: 900`, `overlap: 180`, `minChunkSize: 250`) while preserving 1-based page numbers.
   - Generates 768-dimensional embeddings via `gemini-embedding-001` (`taskType: 'RETRIEVAL_DOCUMENT'`), inserts rows into `document_chunks` (indexed with HNSW `vector_cosine_ops`), and marks the document `ready`.
2. **Question Answering (`POST /api/chat/stream` & `POST /api/chat`)**:
   - Embeds the student's question with `RETRIEVAL_QUERY`, runs `match_document_chunks` scoped to `user_id` (and optional `document_id`), and filters chunks below `RAG_SIMILARITY_THRESHOLD` (default `0.62`).
   - Streams the grounded response from Gemini over SSE (`meta`, `token`, `done` events) with inline `[Document Title, p. X]` citations, or returns an explicit abstention when relevant excerpts are missing; persists user and assistant messages plus deduplicated `sources` metadata.
3. **Quiz & Summary Generation (`POST /api/quizzes/generate`, `POST /api/summaries/generate`)**:
   - Retrieves topic-matched chunks via vector search or evenly samples chunks across the selected ready document, generates structured output with Gemini, and persists quizzes (`quizzes` / `quiz_attempts`) and summaries (`summaries`) in PostgreSQL.

---

## Database Setup (Supabase Migrations)

1. Create a project at [supabase.com](https://supabase.com).
2. Open the **SQL Editor** in your Supabase Dashboard and execute **all three** migration files in exact numeric order:
   1. `supabase/migrations/001_initial_schema.sql`
      - Enables `pgcrypto` and `vector` extensions.
      - Creates `profiles` (plus `handle_new_user` auth trigger), `documents`, `document_chunks` (`vector(768)` + HNSW cosine index), `conversations`, `messages`, `quizzes`, and `quiz_attempts`.
      - Enables RLS policies, creates `match_document_chunks`, and provisions the private `study-materials` Storage bucket (20 MB limit, `application/pdf`) with user-folder RLS policies.
   2. `supabase/migrations/002_fix_match_document_chunks_search_path.sql`
      - Replaces `public.match_document_chunks` with `SET search_path = public, extensions` so the `pgvector` `<=>` cosine distance operator resolves reliably on Supabase.
   3. `supabase/migrations/003_add_summaries_table.sql`
      - Creates the `public.summaries` table, user/document indexes, and RLS policies (`select`, `insert`, `delete`) required for persistent summary history.
3. In **Project Settings -> API Keys**, locate:
   - Project URL (`SUPABASE_URL` / `VITE_SUPABASE_URL`)
   - Publishable key (`VITE_SUPABASE_PUBLISHABLE_KEY`, used by the frontend)
   - Secret key (`SUPABASE_SECRET_KEY`, used by the backend only)

---

## Environment Variables

Copy the example files locally and populate them with your own credentials (see [`backend/.env.example`](backend/.env.example) and [`frontend/.env.example`](frontend/.env.example)).

### Backend (`backend/.env`)

| Variable | Required | Default / Notes |
| --- | --- | --- |
| `PORT` | No | `5000` (Render may supply `PORT` dynamically) |
| `NODE_ENV` | Recommended | `development` locally, `production` in deployment |
| `FRONTEND_URL` | **Yes (Prod)** | `http://localhost:5173` locally; set to deployed frontend origin(s), comma-separated without trailing slashes |
| `SUPABASE_URL` | **Yes** | Your Supabase Project URL |
| `SUPABASE_SECRET_KEY` | **Yes** | Supabase Secret key (legacy fallback: `SUPABASE_SERVICE_ROLE_KEY`) |
| `SUPABASE_PUBLISHABLE_KEY` | No | Optional publishable key (legacy fallback: `SUPABASE_ANON_KEY`) |
| `SUPABASE_STORAGE_BUCKET` | No | `study-materials` |
| `GEMINI_API_KEY` | **Yes** | Google AI Studio API key |
| `GEMINI_MODEL` | No | `gemini-3.5-flash-lite` |
| `GEMINI_EMBEDDING_MODEL` | No | `gemini-embedding-001` |
| `EMBEDDING_DIMENSIONS` | No | `768` (must match `vector(768)` in `document_chunks`) |
| `RAG_SIMILARITY_THRESHOLD` | No | `0.62` (0 to 1 cosine similarity floor) |
| `MAX_FILE_SIZE_MB` | No | `20` |

### Frontend (`frontend/.env`)

| Variable | Required | Default / Notes |
| --- | --- | --- |
| `VITE_API_URL` | **Yes** | Backend API base URL including `/api` (e.g. `http://localhost:5000/api`) |
| `VITE_SUPABASE_URL` | **Yes** | Your Supabase Project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | **Yes** | Supabase Publishable key (legacy fallback: `VITE_SUPABASE_ANON_KEY`) |

---

## Local Installation & Startup

### 1. Configure Environment Files

```bash
# Backend
cp backend/.env.example backend/.env

# Frontend
cp frontend/.env.example frontend/.env
```

Fill in your Supabase and Gemini credentials in `backend/.env` and `frontend/.env`.

### 2. Run Backend & Frontend Locally

```bash
# Terminal 1 — Backend API (http://localhost:5000)
cd backend
npm install
npm run dev

# Terminal 2 — Frontend App (http://localhost:5173)
cd frontend
npm install
npm run dev
```

Verify backend readiness at `http://localhost:5000/api/health`.

---

## Testing & Build Commands

```bash
# Backend unit & route tests (node:test)
cd backend
npm test

# Optional: Backend live integration tests (requires configured backend/.env)
cd backend
npm run test:integration

# Frontend production build (outputs to frontend/dist)
cd frontend
npm run build

# Optional: Preview the built frontend locally
cd frontend
npm run preview
```

---

## Deployment Instructions

### 1. Backend on Render

The repository includes a root [`render.yaml`](render.yaml) Blueprint targeting `backend/`.

- **Root Directory**: `backend`
- **Runtime**: Node (`>=20.0.0`)
- **Build Command**: `npm install`
- **Start Command**: `npm start` (`node src/server.js`)
- **Health Check Path**: `/api/health`
- **Environment Variables**:
  - Required secrets / environment-specific values: `FRONTEND_URL` (your Vercel URL, without a trailing slash), `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `GEMINI_API_KEY`
  - Preconfigured in `render.yaml`: `NODE_ENV=production`, `PORT=5000`, `SUPABASE_STORAGE_BUCKET=study-materials`, `GEMINI_MODEL=gemini-3.5-flash-lite`, `GEMINI_EMBEDDING_MODEL=gemini-embedding-001`, `EMBEDDING_DIMENSIONS=768`, `MAX_FILE_SIZE_MB=20`

### 2. Frontend on Vercel

- **Root Directory**: `frontend`
- **Framework Preset**: Vite
- **Build Command**: `npm run build` (`vite build`)
- **Output Directory**: `dist`
- **SPA Routing**: Configured via [`frontend/vercel.json`](frontend/vercel.json) (`/(.*) -> /index.html`)
- **Environment Variables**:
  - `VITE_API_URL=https://<your-render-service>.onrender.com/api` (must include `/api`)
  - `VITE_SUPABASE_URL=https://<your-project-id>.supabase.co`
  - `VITE_SUPABASE_PUBLISHABLE_KEY=<your-supabase-publishable-key>`

### 3. Supabase Production Authentication Setup

- Ensure all three migrations (`001`, `002`, `003`) have been executed on your production Supabase database.
- In **Supabase Dashboard -> Authentication -> URL Configuration**:
  - Set **Site URL** to your production Vercel URL (`https://<your-app>.vercel.app`). Because `supabase.auth.signUp` in the frontend does not override `emailRedirectTo`, confirmation emails redirect to the configured **Site URL**.
  - Add `https://<your-app>.vercel.app/**` (plus any Vercel preview pattern such as `https://<your-project>-*.vercel.app/**`, and `http://localhost:5173/**` if local development shares the project) to **Redirect URLs**.
- Update `FRONTEND_URL` on Render whenever your production or preview frontend domains change (comma-separated, no trailing slashes).

---

## Security Notes

- **Never commit actual `.env` files**: Both `backend/.env` and `frontend/.env` contain sensitive keys or environment-specific URLs and are excluded by the root `.gitignore` (`.env`). Only `.env.example` templates with placeholder values should be tracked in Git.
- **Keep server secrets off the client**: `SUPABASE_SECRET_KEY` and `GEMINI_API_KEY` must exist only in `backend/.env` / Render environment settings—never expose them in `frontend/.env` or `VITE_*` variables, which are bundled into public browser JavaScript.
- **Verify before pushing**: Run `git status` and `git ls-files` before committing or pushing to GitHub to confirm no `.env` files or credentials are staged.
