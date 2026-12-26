# Campus Copilot — AI-Powered Study Assistant

Campus Copilot is a full-stack RAG (Retrieval-Augmented Generation) study platform built with **React + Vite + Tailwind CSS**, **Node.js + Express**, **Supabase (PostgreSQL + pgvector + Auth + Private Storage)**, and the **Google Gemini API** (`@google/genai`).

## Features

- **Authentication & Isolation**: Supabase Auth registration, login, logout, JWT verification on every API route, and Row Level Security (RLS) so each student accesses only their own documents, conversations, and quizzes.
- **PDF Document Management**: Drag-and-drop PDF upload (up to 20 MB, MIME + `.pdf` + `%PDF-` signature validation), private Supabase Storage bucket storage, page-preserving text extraction (`pdf-parse` v2), overlapping chunking, Gemini embeddings (`gemini-embedding-001`, 768 dims), signed URL preview, and cascading deletion (chunks + DB row + Storage object).
- **RAG AI Chatbot**: Semantic retrieval via `pgvector` (`match_document_chunks`), Server-Sent Events (SSE) streaming answers from Gemini, clickable source citations (`[Document Title, p. X]`) with an excerpt inspector, conversation history, document scope filtering, and explicit grounding guards when answers are not in the uploaded materials.
- **AI Quiz Generator**: Generate 5, 10, or 15 grounded 4-option MCQs by document or topic, automatic grading, detailed answer explanations with page references, and saved attempt history.
- **AI Study Summarizer**: Structured Markdown summaries with headings, core points, key definitions, and `.md` export.
- **Dashboard & Learning Statistics**: Overview metrics, quiz performance bars, searchable chat history, and System/Light/Dark theme support.

## Project Structure

```text
campus_copilot/
├── backend/
│   ├── src/
│   │   ├── config/         # Environment & Supabase clients
│   │   ├── controllers/    # Auth, dashboard, document, chat, quiz, summary handlers
│   │   ├── middleware/     # JWT auth, Multer PDF upload, UUID check, error handler
│   │   ├── repositories/   # Supabase PostgreSQL & pgvector queries
│   │   ├── routes/         # Express REST & SSE routes
│   │   ├── services/       # PDF parser, Gemini RAG/Quiz/Summary, Storage, RAG orchestration
│   │   ├── utils/          # Chunker & AppError helpers
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/              # Automated unit & API route tests (node --test)
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/     # AppLayout, ConfirmDialog, MarkdownRenderer, ConfigBanner, Skeleton
│   │   ├── context/        # AuthContext, ThemeContext, ToastContext
│   │   ├── lib/            # Supabase client & API/SSE fetch helpers
│   │   └── pages/          # Login, Register, Dashboard, Chat, Documents, Quizzes, Summaries, History, Settings
│   ├── .env.example
│   ├── vercel.json
│   └── package.json
├── supabase/
│   └── migrations/
│       └── 001_initial_schema.sql
├── render.yaml
└── README.md
```

## Setup Instructions

### 1. Supabase Database & Storage Setup

1. Create a free project at [supabase.com](https://supabase.com).
2. Open the **SQL Editor** in your Supabase Dashboard and execute the entire contents of:
   `supabase/migrations/001_initial_schema.sql`
   This enables `pgcrypto` and `vector`, creates all 7 tables (`profiles`, `documents`, `document_chunks`, `conversations`, `messages`, `quizzes`, `quiz_attempts`), HNSW index, RLS policies, the `match_document_chunks` RPC function, and the private `study-materials` Storage bucket with user-scoped policies.
3. In **Project Settings -> API Keys**, copy:
   - Project URL (`SUPABASE_URL` / `VITE_SUPABASE_URL`)
   - Publishable key (`VITE_SUPABASE_PUBLISHABLE_KEY`, frontend)
   - Secret key (`SUPABASE_SECRET_KEY`, backend only)

### 2. Google Gemini API Key

1. Create an API key in [Google AI Studio](https://aistudio.google.com/apikey).
2. Set `GEMINI_API_KEY` in `backend/.env`.

### 3. Configure Environment Variables

```bash
# Backend
cp backend/.env.example backend/.env

# Frontend
cp frontend/.env.example frontend/.env
```

Fill in the real values in `backend/.env` and `frontend/.env`. Never commit `.env` files.

### 4. Install & Run Locally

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

### 5. Run Tests & Production Build

```bash
# Backend tests
cd backend
npm test

# Frontend production build
cd frontend
npm run build
```

## Deployment

### Backend on Render

1. Push this repository to GitHub.
2. Create a new **Blueprint** or **Web Service** on [Render](https://render.com) pointing to `backend/` (or use the root `render.yaml`).
3. Set environment variables in Render Dashboard: `FRONTEND_URL` (your Vercel URL), `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `GEMINI_API_KEY`.
4. Health check path: `/api/health`.

### Frontend on Vercel

1. Import the repository into [Vercel](https://vercel.com) and set **Root Directory** to `frontend`.
2. `frontend/vercel.json` is preconfigured for client-side React Router rewrites.
3. Add environment variables in Vercel Project Settings:
   - `VITE_API_URL=https://<your-render-service>.onrender.com/api`
   - `VITE_SUPABASE_URL=https://<your-project>.supabase.co`
   - `VITE_SUPABASE_PUBLISHABLE_KEY=<your-publishable-key>`
4. Update `FRONTEND_URL` on Render and **Authentication -> URL Configuration** in Supabase to include your Vercel domain.
