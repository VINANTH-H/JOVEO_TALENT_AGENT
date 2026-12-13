# Talent Market Scout Agent

A human-in-the-loop AI agent built with **LangGraph.js** and **LangChain.js** that turns a hiring request into an evidence-backed talent market brief (JSON + Markdown) using real job postings from the **Adzuna Jobs API**.

## Why JavaScript / Node.js?
While Python is strongly preferred in the prompt, this solution uses **Node.js (ESM) + `@langchain/langgraph` + Zod** so the LangGraph agent, Express API, and React UI share one unified JavaScript stack. Every required LangGraph primitive (`StateGraph`, `Annotation.Root` typed state, `MemorySaver`, `InMemoryStore`, `interrupt()`, `Command`, `Send`, and `tool()`) is implemented natively in `@langchain/langgraph`.

## Architecture
- **Typed Graph State (`backend/src/agent/state.js`)**: `Annotation.Root` schema tracking `rawRequest`, `isClear`, `clarifyingQuestions`, `clarifyingAnswers`, `searchPlan`, `retryCount`, `rawPostings`, `batchAnalyses` (concat reducer), `aggregatedMetrics`, `marketBrief`, `markdownBrief`, and `runNotes`.
- **Two Conditional Edges (`backend/src/agent/edges.js`)**:
  1. `routeAfterClarity`: Routes ambiguous requests to `clarifyUser` (`interrupt()`), or skips straight to `planSearch`.
  2. `routeAfterFetch`: Broadens and retries up to **2 times** if `< 15` postings are found; otherwise fans out parallel `analyzeBatch` nodes via LangGraph's **`Send` API** (chunks of 40 postings so `>200` postings never overflow context).
- **Hybrid LLM + Deterministic Math**: Gemini (`gemini-3.5-flash-lite`) handles ambiguity detection, search planning, Adzuna `@tool` calling, relevance filtering, skill normalization, and brief writing (`.withStructuredOutput(ZodSchema)`). Pure JS (`salaryMath.js`, `metrics.js`) computes exact median, middle 50% (P25–P75), pay disclosure %, top employers, and once-per-posting skill counts.
- **Confidence Thresholds**:
  - `High`: `>= 25` relevant postings backing the insight
  - `Medium`: `10–24` relevant postings
  - `Low`: `< 10` relevant postings
- **Long-Term Memory (Stretch)**: `InMemoryStore` remembers a user's preferred currency across runs.

## Setup & How to Run

### 1. Prerequisites
- Node.js 20+
- Free **Gemini API Key** ([Google AI Studio](https://aistudio.google.com/apikey))
- Free **Adzuna App ID & Key** ([Adzuna Developer Portal](https://developer.adzuna.com/))

### 2. Backend Setup
```bash
cd backend
cp .env.example .env
# Add GEMINI_API_KEY, ADZUNA_APP_ID, ADZUNA_APP_KEY to backend/.env
npm install
npm run check:keys
```

### 3. Run via CLI
```bash
cd backend
npm run cli
```

### 4. Run via Minimal React Web UI
Terminal 1 (Backend):
```bash
cd backend
npm run dev
```
Terminal 2 (Frontend):
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

## Sample Runs
See `samples/clear_run/` and `samples/ambiguous_run/` for saved JSON, Markdown, and clarifying Q&A outputs.

## Known Limitations
- **In-memory persistence**: `MemorySaver` and `InMemoryStore` reset when the Node process restarts (swap for a SQLite/Postgres checkpointer in production).
- **Salary heuristic**: Postings without explicit period metadata use a `< 500` hourly-vs-annual heuristic (`* 2080`), and currency conversion across mixed currencies is not performed.
- **Adzuna coverage**: Posting volume and pay disclosure rates depend on Adzuna's regional publisher coverage.
