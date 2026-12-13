import { interrupt } from "@langchain/langgraph";
import { getModel } from "../config/llm.js";
import { ClaritySchema } from "../schemas/clarity.schema.js";
import { SearchPlanSchema } from "../schemas/plan.schema.js";
import { BatchAnalysisSchema } from "../schemas/batch.schema.js";
import { MarketBriefSchema } from "../schemas/brief.schema.js";
import { searchAdzunaJobs } from "../tools/adzuna.tool.js";
import { dedupePostings } from "../utils/dedupe.js";
import { computeMarketMetrics } from "../utils/metrics.js";
import { renderMarkdownBrief } from "../utils/markdown.js";

/**
 * Node 1: Intake and normalize the hiring request into typed state.
 */
export async function intakeNode(state, config) {
  const req = state.rawRequest || {};
  const userId = state.userId || "default-user";
  const store = config?.store;

  let currency = (req.currency || "").trim().toUpperCase();
  const notes = [];

  // Stretch goal: LangGraph Store remembers preferred currency across runs
  if (store) {
    if (currency) {
      await store.put(["preferences", userId], "settings", { currency });
    } else {
      const saved = await store.get(["preferences", userId], "settings");
      if (saved?.value?.currency) {
        currency = saved.value.currency;
        notes.push(`Loaded preferred currency "${currency}" from LangGraph Store.`);
      }
    }
  }

  const normalized = {
    role: (req.role || "").trim(),
    location: (req.location || "").trim(),
    seniority: (req.seniority || "").trim(),
    workMode: (req.workMode || "").trim(),
    currency,
  };

  return {
    rawRequest: normalized,
    retryCount: 0,
    rawPostings: [],
    runNotes: [
      `Intake received: role="${normalized.role || "(empty)"}", location="${normalized.location || "(empty)"}"`,
      ...notes,
    ],
  };
}

/**
 * Node 2: Decide whether the hiring request is clear or needs 1-3 clarifying questions.
 */
export async function assessClarityNode(state) {
  const { role, location, seniority, workMode, currency } = state.rawRequest;

  const model = getModel(0).withStructuredOutput(ClaritySchema);

  const prompt = `You are a talent market analyst evaluating a hiring request before searching job postings.

Hiring Request:
- Role: "${role}"
- Location: "${location}"
- Seniority: "${seniority || "not specified"}"
- Work Mode: "${workMode || "not specified"}"
- Currency: "${currency || "not specified"}"

Decide if this request is CLEAR enough to search job postings accurately:
- CLEAR example: "Data Analyst" in "Bangalore" (specific discipline + specific city). Missing seniority/currency alone does NOT make a specific role+city ambiguous.
- AMBIGUOUS examples:
  1. Broad/generic role title like "Engineer", "Developer", "Manager", "Analyst", "Consultant" without specialization (e.g., software vs civil vs mechanical).
  2. Broad geography like an entire large state/country ("Texas", "California", "India", "USA") where major metros differ drastically, unless remote/state-wide is clearly intended.
  3. Missing or empty role or location.

If ambiguous, set isClear=false and write 1 to 3 concise, targeted clarifying questions.
If clear, set isClear=true and questions=[].`;

  const result = await model.invoke(prompt);

  const questions = result.isClear ? [] : (result.questions || []).slice(0, 3);
  const safeIsClear = result.isClear || questions.length === 0;

  return {
    isClear: safeIsClear,
    clarityReason: result.reason,
    clarifyingQuestions: questions,
    runNotes: [
      `Clarity check: ${safeIsClear ? "CLEAR" : "AMBIGUOUS"} (${result.reason})`,
    ],
  };
}

/**
 * Node 3 (HITL Pause): Pauses execution via LangGraph interrupt() to ask the user 1-3 questions.
 * Resumes when caller invokes the graph with new Command({ resume: answers }).
 */
export async function clarifyUserNode(state) {
  // Graph pauses right here and returns this payload to the caller
  const userReply = interrupt({
    type: "clarify_request",
    reason: state.clarityReason,
    questions: state.clarifyingQuestions,
  });

  // Normalize user reply into [{ question, answer }] pairs (handles array, object, or plain string)
  const qaPairs = state.clarifyingQuestions.map((question, idx) => {
    let answer = "";
    if (Array.isArray(userReply)) {
      answer = String(userReply[idx] ?? "").trim();
    } else if (userReply && typeof userReply === "object") {
      answer = String(userReply[question] ?? userReply[idx] ?? "").trim();
    } else if (typeof userReply === "string" && idx === 0) {
      answer = userReply.trim();
    }
    return {
      question,
      answer: answer || "(no preference given — agent will assume standard market scope)",
    };
  });

  const qaSummary = qaPairs.map((qa) => `Q: ${qa.question} -> A: ${qa.answer}`);

  return {
    clarifyingAnswers: qaPairs,
    runNotes: ["User clarification received:", ...qaSummary],
  };
}

/**
 * Node 4: Draft a search plan using rawRequest + any clarifyingAnswers.
 */
export async function planSearchNode(state) {
  const { role, location, seniority, workMode } = state.rawRequest;
  const qaText = (state.clarifyingAnswers || [])
    .map((qa) => `- ${qa.question} => ${qa.answer}`)
    .join("\n");

  const model = getModel(0).withStructuredOutput(SearchPlanSchema);

  const prompt = `Draft a practical Adzuna job search plan for this hiring request.

Original Request:
- Role: "${role}"
- Location: "${location}"
- Seniority: "${seniority || "not specified"}"
- Work Mode: "${workMode || "not specified"}"

User Clarifications:
${qaText || "(none — request was already clear)"}

Rules:
- Pick 1 to 3 realistic job title variants (e.g., for "Data Analyst", ["Data Analyst", "Business Data Analyst"]).
- Pick the exact 2-letter Adzuna countryCode (e.g., "in" for India/Bangalore, "us" for USA/Texas/Austin, "gb" for UK).
- Set location to the city/metro (or empty string "" if country-wide/remote).
- Set maxDaysOld to 30 and targetCount to 50.`;

  const plan = await model.invoke(prompt);

  return {
    searchPlan: plan,
    runNotes: [
      `Search plan: titles=[${plan.titleVariants.join(", ")}], country=${plan.countryCode}, location="${plan.location || "country-wide"}", maxDaysOld=${plan.maxDaysOld}`,
    ],
  };
}

/**
 * Node 5: Bind searchAdzunaJobs @tool to Gemini so the model decides tool calls,
 * execute them, and deduplicate postings.
 */
export async function fetchPostingsNode(state) {
  const plan = state.searchPlan;
  const modelWithTools = getModel(0).bindTools([searchAdzunaJobs]);

  const prompt = `Use the search_adzuna_jobs tool to gather real job postings for this search plan:
- Country code: "${plan.countryCode}"
- Title variants: ${JSON.stringify(plan.titleVariants)}
- Location ("where"): "${plan.location}"
- Max days old: ${plan.maxDaysOld}
- Results per page: 50

Call search_adzuna_jobs for the top 1 to 2 title variants (page 1) so we gather up to ${plan.targetCount} postings.`;

  const aiMsg = await modelWithTools.invoke(prompt);
  const toolCalls = aiMsg.tool_calls || [];

  // Fallback if the model didn't emit tool calls
  const callsToRun =
    toolCalls.length > 0
      ? toolCalls.map((tc) => tc.args)
      : [
          {
            countryCode: plan.countryCode,
            what: plan.titleVariants[0],
            where: plan.location,
            maxDaysOld: plan.maxDaysOld,
            page: 1,
            resultsPerPage: 50,
          },
        ];

  const newlyFetched = [];
  const apiNotes = [];

  for (const args of callsToRun) {
    const rawJson = await searchAdzunaJobs.invoke(args);
    const parsed = JSON.parse(rawJson);
    if (parsed.error) {
      apiNotes.push(`Adzuna warning for "${args.what}": ${parsed.error}`);
    } else {
      newlyFetched.push(...(parsed.postings || []));
    }
  }

  const combined = [...(state.rawPostings || []), ...newlyFetched];
  const { unique, removedCount } = dedupePostings(combined);

  return {
    rawPostings: unique,
    runNotes: [
      `Fetch attempt #${state.retryCount + 1}: executed ${callsToRun.length} tool call(s), +${newlyFetched.length} raw, ${removedCount} duplicates removed -> ${unique.length} unique postings total.`,
      ...apiNotes,
    ],
  };
}

/**
 * Node 6: Broaden the search plan when too few postings were found (max 2 retries).
 */
export async function broadenSearchNode(state) {
  const nextRetry = (state.retryCount || 0) + 1;
  const plan = { ...state.searchPlan };

  if (nextRetry === 1) {
    // Retry 1: widen date window to 60 days and drop overly narrow location modifiers
    plan.maxDaysOld = Math.max(plan.maxDaysOld, 60);
    if (plan.titleVariants.length > 1) {
      plan.titleVariants = [plan.titleVariants[0].split(" ").slice(-2).join(" "), ...plan.titleVariants];
    }
  } else {
    // Retry 2: widen date window to 90 days and search country-wide
    plan.maxDaysOld = 90;
    plan.location = "";
  }

  return {
    retryCount: nextRetry,
    searchPlan: plan,
    runNotes: [
      `Too few postings (${state.rawPostings.length}). Broadening search (retry ${nextRetry}/2): maxDaysOld=${plan.maxDaysOld}, location="${plan.location || "country-wide"}"`,
    ],
  };
}

/**
 * Node 7 (Parallel via Send): Analyzes a chunk of <=40 postings for relevance and canonical skills.
 */
export async function analyzeBatchNode(state) {
  const chunk = state.postingsChunk || [];
  const offset = state.offset || 0;
  const role = state.rawRequest?.role || "";

  if (chunk.length === 0) {
    return { batchAnalyses: [{ offset, items: [] }] };
  }

  const compact = chunk.map((job, idx) => ({
    index: idx,
    title: job.title,
    company: job.company,
    description: (job.description || "").slice(0, 350),
  }));

  const model = getModel(0).withStructuredOutput(BatchAnalysisSchema);
  const prompt = `Analyze these ${chunk.length} job postings for the target role "${role}".
For each item (by its 0-based index):
1. Set isRelevant=true if it matches the target role/discipline, else false.
2. Extract 1 to 8 canonical technical/domain skills (merge spelling variants like "Postgres"/"PostgreSQL" -> "PostgreSQL", "JS" -> "JavaScript", "PowerBI" -> "Power BI").

Postings:
${JSON.stringify(compact)}`;

  try {
    const parsed = await model.invoke(prompt);
    return { batchAnalyses: [{ offset, items: parsed.items || [] }] };
  } catch {
    // Graceful fallback: mark all relevant with empty skills rather than crashing the batch
    return {
      batchAnalyses: [
        {
          offset,
          items: chunk.map((_, idx) => ({ index: idx, isRelevant: true, skills: [] })),
        },
      ],
      runNotes: [`Batch at offset ${offset} fell back to basic mode after LLM parse error.`],
    };
  }
}

/**
 * Node 8: Merges parallel batch extractions and runs deterministic JS math.
 */
export async function aggregateMetricsNode(state) {
  const metrics = computeMarketMetrics({
    rawPostings: state.rawPostings || [],
    batchAnalyses: state.batchAnalyses || [],
    countryCode: state.searchPlan?.countryCode || "us",
    preferredCurrency: state.rawRequest?.currency || "",
  });

  return {
    aggregatedMetrics: metrics,
    runNotes: [
      `Aggregated metrics: ${metrics.relevantCount} relevant of ${metrics.totalFetched} fetched; ${metrics.compensation.disclosedCount} disclose pay (${metrics.compensation.disclosureRatePct}%).`,
    ],
  };
}

/**
 * Node 9: Generates the final Pydantic/Zod structured MarketBrief JSON and Markdown.
 */
export async function writeBriefNode(state) {
  const { role, location } = state.rawRequest;
  const metrics = state.aggregatedMetrics;
  const qaList = (state.clarifyingAnswers || []).map(
    (qa) => `${qa.question} -> ${qa.answer}`
  );

  const model = getModel(0).withStructuredOutput(MarketBriefSchema);
  const prompt = `You are a Customer Success Manager's Talent Market Scout at Joveo.
Write a crisp, evidence-backed market brief for:
- Role: "${role}"
- Location: "${location}"

Exact Verified Metrics (DO NOT invent or alter any numbers — cite these exact counts):
${JSON.stringify(metrics, null, 2)}

Run Notes / Audit Trail:
${JSON.stringify(state.runNotes || [], null, 2)}

Clarifications:
${qaList.length > 0 ? qaList.join("\n") : "None — request was clear."}

Confidence Tag Thresholds (enforce strictly):
- High: >= 25 relevant postings backing the insight
- Medium: 10 to 24 relevant postings
- Low: < 10 relevant postings

Hiring Outlook:
Pick exactly ONE of "Favourable", "Competitive", or "Hard to fill" with a 1-line reason.
In runNotes.postingsAnalysed, use ${metrics.relevantCount}.`;

  let brief;
  try {
    brief = await model.invoke(prompt);
  } catch {
    // 1-retry fallback if Gemini returns malformed JSON
    brief = await model.invoke(prompt);
  }

  const markdownBrief = renderMarkdownBrief(brief, role, location);
  return {
    marketBrief: brief,
    markdownBrief,
  };
}
