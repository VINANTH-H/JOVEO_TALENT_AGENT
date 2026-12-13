import { Send } from "@langchain/langgraph";

/**
 * Conditional Edge #1: Route to HITL clarification if ambiguous, otherwise skip straight to planning.
 */
export function routeAfterClarity(state) {
  if (!state.isClear && state.clarifyingQuestions.length > 0) {
    return "clarifyUser";
  }
  return "planSearch";
}

const MIN_POSTINGS_THRESHOLD = 15;
const MAX_BROADEN_RETRIES = 2;
const BATCH_SIZE = 40;

/**
 * Conditional Edge #2: Broaden up to 2 times if too few postings,
 * otherwise fan out parallel analyzeBatch nodes via LangGraph's Send API.
 */
export function routeAfterFetch(state) {
  const postings = state.rawPostings || [];
  if (postings.length < MIN_POSTINGS_THRESHOLD && (state.retryCount || 0) < MAX_BROADEN_RETRIES) {
    return "broadenSearch";
  }

  if (postings.length === 0) {
    return "aggregateMetrics";
  }

  const sends = [];
  for (let offset = 0; offset < postings.length; offset += BATCH_SIZE) {
    sends.push(
      new Send("analyzeBatch", {
        offset,
        postingsChunk: postings.slice(offset, offset + BATCH_SIZE),
        rawRequest: state.rawRequest,
      })
    );
  }
  return sends;
}
