# Practice module — data-layer handoff

## Conventions
- Feature folders: `src/features/<name>/{actions,db,dbCache,permissions,schemas,components}`.
- Cache: `"use cache"` + `cacheTag(...)` from `next/dist/server/use-cache/cache-tag`. Helpers in `src/lib/dataCache.ts`: `getGlobalTag`, `getUserTag`, `getJobInfoTag`, `getIdTag`. Feature wrappers e.g. `getInterviewIdTag`, `getQuestionJobInfoTag`, `revalidateInterviewCache` (`revalidateTag` on global/jobInfo/id).
- Server actions (`"use server"`): `getCurrentUser()`; deny with `{ error: true, message: "You don't have permission to do this" }`. Plan gate via `canCreate*` + `PLAN_LIMIT_MESSAGE`. Arcjet `tokenBucket` + `aj.protect(await request(), { userId, requested: 1 })` → `RATE_LIMIT_MESSAGE`. Ownership: cached `db.query` with `userId` (or jobInfo.userId). Success `{ error: false }` or `{ error: false, id }`. Writes go through `./db` then revalidate.
- Scripts: `dev`, `build`, `start`, `lint`, `db:push`, `db:generate`, `db:migrate`, `db:studio`, `db:seed`. Never `db:push`.
- Versions: `ai` ^4.3.19, `@ai-sdk/google` ^1.2.22, `drizzle-orm` ^0.44.3, `next` 15.4.2-canary.15. `tsx` ^4.23.15 installed as devDependency for `db:seed`.

## Schema & Tables
- Enums: `question_bank_items_domain` (dsa|algorithms|os|dbms|networks|oop|hr), `question_bank_items_type` (technical|hr), `practice_sessions_status` (in_progress|completed|abandoned), `session_attempts_evaluation_status` (pending|evaluated|failed). Reused `questions_question_difficulty`.
- `question_bank_items`: id, domain, type, difficulty, subtopic, text, modelAnswer, keywords[], isActive, createdBy (users, SET NULL), seedKey (unique), index(domain, difficulty, isActive).
- `practice_sessions`: id, userId (CASCADE), domains[] (empty = mixed), difficulty (null = mixed), questionCount, secondsPerQuestion, status, startedAt, completedAt, overallScore, index(userId, startedAt), index(userId, status).
- `session_attempts`: id, sessionId (CASCADE), bankQuestionId (RESTRICT), orderIndex, UNIQUE(sessionId, orderIndex), UNIQUE(sessionId, bankQuestionId), presentedAt, submittedAt, answerText, timeTakenSeconds, timedOut, keywordScore, semanticScore, llmScore, finalScore, matchedKeywords[], missedKeywords[], feedback, evaluationStatus.
- `questions` (AI questions table): 3 new nullable columns: `answer` (text), `feedback` (text), `score` (real).

## Seed Status
- 56 total validated items across all 7 domains (8 items each; >= 2 easy, 3-4 medium, 2 hard).
- Idempotent upsert by `seedKey` on conflict update. Second run verified inserting 0 rows.
- Validation: Zod schema enforces 80-180 words, 5-8 lowercase unique keywords, keyword containment.

## Files Created / Modified
- Schema: `src/drizzle/schema/{questionDifficulty,questionBankEnums,questionBankItem,practiceSession,sessionAttempt}.ts`, re-exported via `src/drizzle/schema.ts`.
- Seed: `src/drizzle/seed/{index,schema}.ts`, `src/drizzle/seed/data/{dsa,algorithms,os,dbms,networks,oop,hr}.ts`.
- Migration: `src/drizzle/migrations/0001_thankful_dark_phoenix.sql` (applied cleanly).
- Handoff: `docs/practice-progress.md`.

## Decisions & Assumptions
- Drizzle ORM 0.44.3 lacks a clean `check()` builder for Postgres; 0-10 score validation enforced in Zod schemas.
- Foreign key on `bankQuestionId` uses `onDelete: restrict` to preserve scored history.
- Existing AI questions and new practice bank are cleanly separated and unaffected.

## Step 2: Logic Layer Handoff
- Evaluation API: `evaluateAnswer({ question, modelAnswer, keywords, answerText, timedOut, apiKey? })` -> `{ keyword, semantic, llm, finalScore, matched, missed, strengths, gaps, improvements, feedback, status: "evaluated"|"partial", failures[] }`.
- Config constants: `WEIGHTS` { keyword: 0.3, semantic: 0.3, llm: 0.4 }, `SEMANTIC_FLOOR` (0.50), `SEMANTIC_CEILING` (0.85), `EMBEDDING_MODEL_ID` ("gemini-embedding-001"), `MAX_ANSWER_CHARS` (4000), `MIN_ANSWER_CHARS` (10), `LLM_TEMPERATURE` (0), `SUBMIT_GRACE_SECONDS` (3).
- Cache tags added: `questionBankItems`, `practiceSessions`, `sessionAttempts` added to `CacheTag` in `src/lib/dataCache.ts`.
- Server Actions (`src/features/practice/actions.ts`):
  - `createPracticeSession(rawInput)` -> `{ error: false, sessionId }` (validates via Zod, randomizes with Fisher-Yates, inserts session + attempts in one transaction).
  - `getCurrentQuestion(sessionId)` -> `{ error: false, isCompleted, attempt: { attemptId, questionText, domain, difficulty, subtopic, orderIndex, total, secondsRemaining } }` (stamps `presentedAt`, computes `secondsRemaining` on server; strictly hides `modelAnswer`, `keywords`, scores).
  - `submitAnswer({ sessionId, attemptId, answerText })` -> `{ error: false, hasNext }` (computes elapsed time & `timedOut` server-side, idempotent, no AI call).
  - `finishSession(sessionId)` -> `{ error: false, overallScore }` (auto-submits unsubmitted attempts as timed out, evaluates with concurrency 3, calculates mean overallScore, idempotent).
  - `retryFailedEvaluations(sessionId)` -> `{ error: false }`, `abandonPracticeSession(sessionId)` -> `{ error: false }`.
- Legacy AI questions change: `generate-feedback` route enforces `max(4000)`, verifies ownership, calls `updateQuestion` on finish to save answer, feedback, and parsed score (`SCORE: x/10`), stripped from client markdown view via `stripScoreLine` with score badge.
- Open issues: None. All self-checks, eval:sample, and practice-smoke tests pass cleanly.

## Step 3: UI Layer Handoff
- Routes: `/app/practice` (Hub with SessionHistory), `/app/practice/new` (Setup), `/app/practice/[sessionId]` (Runner), `/app/practice/[sessionId]/report` (Report).
- Components: `PracticeSetupForm` (multi-domain toggle, difficulty, question count, pacing, live question pool counter), `PracticeRunner` (server-synchronized countdown against deadline, auto-submit on timeout, progress bar, textarea with 4000 char counter, finish evaluation screen, quit dialog), `SessionHistory` (latest 20 sessions, color-coded score, status badges), `RetryEvaluationsButton` (idempotent evaluation retry).
- Navbar: Added top-level "Practice" link (`TimerIcon`) always visible on desktop and mobile, with active highlight on `/app/practice/**`.
- Error & Loading: Added `loading.tsx` and `error.tsx` for practice and session runner routes; added friendly `not-found.tsx` for missing/unauthorized sessions.
- Security & Integrity: Plain text rendering of candidate answers; model answers strictly guarded by `submittedAt != null`; queries userId-scoped; no plan gating; no modifications to Hume voice or resume analysis.

