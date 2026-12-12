import { Annotation } from "@langchain/langgraph";

/**
 * Typed LangGraph state schema for the Talent Market Scout Agent.
 * Every node reads from this state and returns partial updates.
 */
export const ScoutState = Annotation.Root({
  // Step 1: Initial hiring request from user
  rawRequest: Annotation({
    reducer: (_, next) => next,
    default: () => ({
      role: "",
      location: "",
      seniority: "",
      workMode: "",
      currency: "",
    }),
  }),

  // Optional user ID for cross-run preferences (LangGraph Store)
  userId: Annotation({
    reducer: (_, next) => next,
    default: () => "default-user",
  }),

  // Step 2: Ambiguity assessment & HITL clarification
  isClear: Annotation({
    reducer: (_, next) => next,
    default: () => true,
  }),
  clarityReason: Annotation({
    reducer: (_, next) => next,
    default: () => "",
  }),
  clarifyingQuestions: Annotation({
    reducer: (_, next) => next,
    default: () => [],
  }),
  clarifyingAnswers: Annotation({
    reducer: (_, next) => next,
    default: () => [],
  }),

  // Step 3: Search planning & Adzuna job fetching
  searchPlan: Annotation({
    reducer: (_, next) => next,
    default: () => null,
  }),
  retryCount: Annotation({
    reducer: (_, next) => next,
    default: () => 0,
  }),
  rawPostings: Annotation({
    reducer: (_, next) => next,
    default: () => [],
  }),

  // Step 4: Batch analysis (reducer concatenates parallel Send() branch outputs)
  batchAnalyses: Annotation({
    reducer: (prev, next) => prev.concat(next),
    default: () => [],
  }),
  aggregatedMetrics: Annotation({
    reducer: (_, next) => next,
    default: () => null,
  }),

  // Step 5: Final structured outputs
  marketBrief: Annotation({
    reducer: (_, next) => next,
    default: () => null,
  }),
  markdownBrief: Annotation({
    reducer: (_, next) => next,
    default: () => "",
  }),

  // Audit trail (append-only across nodes)
  runNotes: Annotation({
    reducer: (prev, next) => prev.concat(next),
    default: () => [],
  }),
});
