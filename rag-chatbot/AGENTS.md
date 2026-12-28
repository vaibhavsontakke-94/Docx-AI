# RAG Chatbot Agents

## Project Structure

```
rag-chatbot/
├── .env.example          # Safe key template (no Firebase keys)
├── package.json          # Dependencies (firebase removed)
├── next.config.ts        # Next.js config
├── supabase/
│   ├── migrations/       # DB migrations
│   │   ├── 001_enable_pgvector.sql
│   │   └── 002_match_chunks.sql
│   └── functions/
│       └── embed/
│           └── index.ts  # Edge Function for embeddings
└── src/
    ├── app/              # Next.js app router
    │   ├── layout.tsx
    │   ├── page.tsx
    │   └── dashboard/page.tsx
    ├── components/       # UI components (no auth)
    │   ├── AuthGuard.tsx       (removed - app runs without auth)
    │   ├── LoginForm.tsx       (removed - app runs without auth)
    │   ├── DocumentUploader.tsx (removed - app runs without auth)
    │   ├── DocumentList.tsx
    │   └── ChatPanel.tsx
    └── lib/
        ├── firebase/         (removed - no longer used)
        │   ├── client.ts
        │   └── admin.ts
        ├── supabase/         # Supabase clients
        │   ├── server.ts
        │   └── storage.ts
        ├── rag/              # RAG pipeline
        │   ├── extract.ts
        │   └── chunk.ts
        └── llm/              # LLM clients
            └── grok.ts
```

## Key Flows

### 1. File Upload
- User selects file → `DocumentUploader` → `/api/upload` (no auth required)
- Document row saved to Supabase with `owner_uid = "default-user"`
- Trigger ingestion

### 2. Ingestion
- `/api/ingest` → Extract text → Chunk → Call Grok embeddings → Save vectors to `chunks` table

### 3. Chat
- User sends query → `/api/chat` → Generate query embedding → `match_document_chunks()` RPC → Grok completion → Stream response

## Running

```bash
npm install
npm run dev
```

## Authentication

This app currently runs **without authentication**. A placeholder constant `ownerUid = "default-user"` is used for all Supabase queries (`documents`, `document_chunks`, `match_document_chunks` RPC). This means:

- Any user can upload files, ingest content, and chat
- All documents are owned by `"default-user"` 
- No Firebase login/signup is required
- The `Authorization: Bearer` header is no longer sent from the client

If you need to re-enable Firebase Auth, restore the deleted files and add `NEXT_PUBLIC_FIREBASE_*` env vars.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
