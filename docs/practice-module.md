# Practice Module Architecture & Viva Reference

## 1. Data Model

```mermaid
erDiagram
    users ||--o{ practice_sessions : "creates (CASCADE)"
    practice_sessions ||--|{ session_attempts : "contains 5|10 (CASCADE)"
    question_bank_items ||--o{ session_attempts : "referenced by (RESTRICT)"

    practice_sessions {
        uuid id PK
        text userId FK
        text[] domains "empty = mixed"
        enum difficulty "easy|medium|hard|null(mixed)"
        integer questionCount "5|10"
        integer secondsPerQuestion "60|120|180|300"
        enum status "in_progress|completed|abandoned"
        real overallScore "0.0 - 10.0"
        timestamp startedAt
        timestamp completedAt
    }

    session_attempts {
        uuid id PK
        uuid sessionId FK
        uuid bankQuestionId FK
        integer orderIndex "0-indexed"
        timestamp presentedAt "Server stamped"
        timestamp submittedAt "Server stamped"
        text answerText "Max 4000 chars"
        integer timeTakenSeconds "Server computed"
        boolean timedOut "Server evaluated"
        real keywordScore "0.0 - 10.0"
        real semanticScore "0.0 - 10.0"
        real llmScore "0.0 - 10.0"
        real finalScore "0.0 - 10.0"
        text[] matchedKeywords
        text[] missedKeywords
        text feedback "Markdown"
        enum evaluationStatus "pending|evaluated|failed"
    }

    question_bank_items {
        uuid id PK
        enum domain "dsa|algorithms|os|dbms|networks|oop|hr"
        enum type "technical|hr"
        enum difficulty "easy|medium|hard"
        text subtopic
        text text
        text modelAnswer
        text[] keywords "5-8 lowercase items"
        boolean isActive
        text seedKey "Unique idempotent key"
    }
```

---

## 2. Session Lifecycle & State Machine

1. **Setup & Selection (`createPracticeSession`)**:
   - Validates user input via `practiceSessionSetupSchema`.
   - Ungated by Clerk subscription plans (unrestricted user-level feature).
   - Pools active bank questions matching domain and difficulty filters.
   - Selects $N$ questions using cryptographic Fisher-Yates shuffle (`crypto.getRandomValues`). Throws error if pool $< N$ (never silently shrinks).
   - Atomically inserts session record and all $N$ attempt rows (`presentedAt: null`, `evaluationStatus: 'pending'`) in **one transaction**.
2. **Active Runner (`getCurrentQuestion` & `submitAnswer`)**:
   - `getCurrentQuestion`: Fetches the first attempt where `submittedAt IS NULL`. If `presentedAt` is null, stamps server timestamp `now`. Calculates `secondsRemaining = max(0, secondsPerQuestion - (now - presentedAt))`. Strictly omits `modelAnswer`, `keywords`, and scores.
   - `submitAnswer`: Verifies session ownership and active attempt sequence. Calculates elapsed server-side. Sets `timedOut = true` if $now > presentedAt + secondsPerQuestion + SUBMIT\_GRACE\_SECONDS$. Records `timeTakenSeconds = min(elapsed, secondsPerQuestion)`. Idempotent (subsequent calls return existing state without duplicate writes).
3. **Completion & Multi-Worker Evaluation (`finishSession`)**:
   - Auto-submits any unsubmitted attempts as empty & timed out.
   - Evaluates all pending or failed attempts using in-house concurrency limiter (max 3 workers).
   - Dynamic weight renormalization on partial failure: if embedding or LLM service fails, remaining components renormalize to sum to 1.0; status saved as `evaluated` (or `failed` if total failure).
   - Calculates `overallScore = mean(finalScore)`. Sets status `completed`.
4. **Stale Session Lazy Abandonment (`getSessionsForUser`)**:
   - If $now > startedAt + (questionCount \times secondsPerQuestion) + 30\text{ min}$, automatically transitions stale `in_progress` sessions to `abandoned`.

---

## 3. Server-Authoritative Timing Architecture

- **Server Single Source of Truth**: The client never provides or dictates time taken or timeout status.
- **Drift-Proof Client Countdown**: Instead of interval decrements (which drift when browser tabs are throttled or backgrounded), client computes `deadline = Date.now() + secondsRemaining * 1000` and evaluates remaining seconds each tick via `Math.max(0, Math.round((deadline - Date.now()) / 1000))`.
- **Auto-Submission & Refresh Safety**: When countdown reaches 0, client auto-submits exactly once. If the user refreshes or switches devices mid-question, the server re-computes elapsed time from the immutable `presentedAt` timestamp, resuming the clock without reset.
- **Grace Period**: `SUBMIT_GRACE_SECONDS = 3` absorbs transit latency.

---

## 4. Multi-Layer Scoring Pipeline & Formulas

| Component | Weight | Tunable Constant | Model / Algorithm |
| :--- | :--- | :--- | :--- |
| **Keyword Coverage** | 30% (`0.30`) | `WEIGHTS.keyword` | In-house suffix stemmer (exact match + multi-word ordered stem phrase) |
| **Semantic Similarity** | 30% (`0.30`) | `WEIGHTS.semantic` | `EMBEDDING_MODEL_ID = "gemini-embedding-001"`, Cosine Similarity |
| **AI Technical Rubric** | 40% (`0.40`) | `WEIGHTS.llm` | `gemini-2.5-flash`, `LLM_TEMPERATURE = 0`, structured `generateObject` |

### Mathematical Formulas

1. **Keyword Score ($0 - 10$)**:
   $$\text{Coverage} = \frac{|\text{Matched Keywords}|}{|\text{Total Exemplar Keywords}|}, \quad \text{KeywordScore} = \text{round}(\text{Coverage} \times 10, 1)$$

2. **Semantic Piecewise-Linear Mapping ($0 - 10$)**:
   - Technical embeddings occupy a narrow conceptual cone ($\sim 0.35 - 0.50$ baseline even for distinct concepts). Naive $0-1$ scaling compresses grades.
   - With `SEMANTIC_FLOOR = 0.50` and `SEMANTIC_CEILING = 0.85`:
   $$\text{SemanticScore} = \begin{cases} 
   0.0 & \text{if } \text{cosine} \le \text{SEMANTIC\_FLOOR} \\
   10.0 & \text{if } \text{cosine} \ge \text{SEMANTIC\_CEILING} \\
   \text{round}\left(10 \times \frac{\text{cosine} - \text{SEMANTIC\_FLOOR}}{\text{SEMANTIC\_CEILING} - \text{SEMANTIC\_FLOOR}}, 1\right) & \text{otherwise}
   \end{cases}$$

3. **Composite Final Score ($0 - 10$)**:
   $$\text{FinalScore} = \text{clamp}_{0}^{10}\left(W_{\text{kw}} \cdot S_{\text{kw}} + W_{\text{sem}} \cdot S_{\text{sem}} + W_{\text{llm}} \cdot S_{\text{llm}}\right)$$
   *(If partial AI failure occurs, active weights are normalized by $\frac{W_i}{\sum W_{\text{active}}}$).*

4. **Prompt Injection Guardrails**:
   - Untrusted answers wrapped in `<candidate_answer>` delimiters.
   - Delimiters within candidate answers are stripped before prompt interpolation.
   - LLM rubric explicitly penalizes role-play, claims of correctness, or prompt injection with scores of $0-2$.

---

## 5. Downstream Modules Integration Contract

Future modules must query the following verified columns without schema changes:

| Target Module | Tables to Query | Essential Columns | Purpose |
| :--- | :--- | :--- | :--- |
| **Analytics & Trends** | `practice_sessions`, `session_attempts` | `overallScore`, `startedAt`, `completedAt`, `timeTakenSeconds`, `finalScore`, `timedOut` | User velocity, score trajectories, completion rates. |
| **Recommendations Engine** | `session_attempts` $\bowtie$ `question_bank_items` | `bankQuestion.domain`, `bankQuestion.subtopic`, `missedKeywords`, `finalScore` | Identify weak subtopics (e.g. `finalScore < 6.0`) and trigger targeted question sets. |
| **Gamification / Streaks** | `practice_sessions` | `userId`, `startedAt`, `status = 'completed'`, `overallScore` | Daily practice streaks, mastery badges (e.g. $> 8.0$ score on hard sessions). |
| **Admin & Question Bank Ops** | `question_bank_items` $\bowtie$ `session_attempts` | `bankQuestionId`, `isActive`, `difficulty`, `AVG(finalScore)`, `COUNT(*)` | Monitor question difficulty calibration, detect outlier questions, deactivate stale questions. |

---

## 6. Known Limitations

1. **Execution Time Limits**: Vercel Hobby tier caps function duration at 60s (`maxDuration = 60`). With concurrency 3, 5-10 question evaluations take 15-25s. On higher question sets under heavy Gemini latency, background queuing or Pro tier (300s) is recommended.
2. **Language Scope**: Keyword stemmer is calibrated for English grammatical inflections; non-English responses rely primarily on the semantic and LLM evaluation layers.
