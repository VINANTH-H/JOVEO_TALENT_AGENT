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

/**
 * Conditional Edge #2: Check if we gathered enough postings; if not, broaden up to 2 times.
 */
export function routeAfterFetch(state) {
  const count = (state.rawPostings || []).length;
  if (count < MIN_POSTINGS_THRESHOLD && (state.retryCount || 0) < MAX_BROADEN_RETRIES) {
    return "broadenSearch";
  }
  return "done";
}
