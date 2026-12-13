# Talent Market Scout Agent — 1-Page Write-Up

## 1. Architecture
The agent is built as an explicit **LangGraph.js `StateGraph`** (`backend/src/agent/graph.js`) with a typed `Annotation.Root` state (`state.js`) and **Zod** schemas (`schemas/*.schema.js`) enforcing structured outputs.

```text
START -> intake -> assessClarity
  ├── (ambiguous) -> clarifyUser [interrupt()] -> planSearch
  └── (clear)     ------------------------------> planSearch
        -> fetchPostings [@tool: search_adzuna_jobs]
        ├── (< 15 postings & retries < 2) -> broadenSearch -> fetchPostings
        └── (enough or retries == 2)      -> Send("analyzeBatch", chunk) [parallel]
              -> aggregateMetrics [deterministic JS] -> writeBrief [JSON + MD] -> END
```

**Why this structure:** Separating LLM judgment from deterministic JavaScript math (`salaryMath.js`, `metrics.js`) ensures that every number (median, P25–P75, pay disclosure %, employer counts, and once-per-posting skill counts) traces directly back to real Adzuna postings without LLM arithmetic hallucinations. Using `Send()` chunks postings into batches of 40 so `>200` postings never overflow the model's context window.

## 2. Human-in-the-Loop (HITL)
- **Where it pauses:** Inside `clarifyUserNode` (`nodes.js`), when `assessClarityNode` flags a request as ambiguous (e.g., `"Engineer, Texas"`).
- **How resuming works:** The graph is compiled with `MemorySaver`. Calling `interrupt({ type: "clarify_request", reason, questions })` snapshots the state by `thread_id` and returns the 1–3 questions to the CLI or Express API (`POST /api/runs`). When the user submits answers (`POST /api/runs/:threadId/resume`), `graph.invoke(new Command({ resume: answers }), { configurable: { thread_id } })` reloads the snapshot and resumes execution at the exact `interrupt()` call.

## 3. Failure Modes (Honest Assessment)
- **LLM title/skill drift:** On niche roles, Gemini can occasionally over-filter or under-normalize near-duplicate skills (e.g., `"Data Analysis"` vs `"Data Analytics"`).
- **Salary period ambiguity:** Adzuna does not always tag whether `salary_min`/`salary_max` is hourly or annual; our `< 500` heuristic (`* 2080`) works for USD/GBP/EUR but can misclassify unusual day rates.
- **In-memory checkpointer:** `MemorySaver` loses paused threads if the server restarts.
- **API rate limits:** Heavy parallel `Send` batches on `>200` postings could hit free-tier Gemini RPM limits without a rate limiter.

## 4. What's Next
- Swap `MemorySaver` / `InMemoryStore` for a persistent SQLite or Postgres checkpointer.
- Add a second optional HITL `interrupt()` in `planSearch` so CSMs can edit title variants before fetching.
- Add a canonical skill taxonomy/embedding step to merge near-synonyms (`"Data Analysis"` / `"Data Analytics"`) deterministically.
