import { StateGraph, START, END, MemorySaver } from "@langchain/langgraph";
import { ScoutState } from "./state.js";
import {
  intakeNode,
  assessClarityNode,
  clarifyUserNode,
  planSearchNode,
  fetchPostingsNode,
  broadenSearchNode,
} from "./nodes.js";
import { routeAfterClarity, routeAfterFetch } from "./edges.js";

/**
 * Builds and compiles the LangGraph StateGraph with a MemorySaver checkpointer
 * so interrupted runs can pause and resume on the same thread_id.
 */
export function buildScoutGraph() {
  const workflow = new StateGraph(ScoutState)
    .addNode("intake", intakeNode)
    .addNode("assessClarity", assessClarityNode)
    .addNode("clarifyUser", clarifyUserNode)
    .addNode("planSearch", planSearchNode)
    .addNode("fetchPostings", fetchPostingsNode)
    .addNode("broadenSearch", broadenSearchNode)
    .addEdge(START, "intake")
    .addEdge("intake", "assessClarity")
    .addConditionalEdges("assessClarity", routeAfterClarity, {
      clarifyUser: "clarifyUser",
      planSearch: "planSearch",
    })
    .addEdge("clarifyUser", "planSearch")
    .addEdge("planSearch", "fetchPostings")
    .addConditionalEdges("fetchPostings", routeAfterFetch, {
      broadenSearch: "broadenSearch",
      done: END,
    })
    .addEdge("broadenSearch", "fetchPostings");

  const checkpointer = new MemorySaver();
  return workflow.compile({ checkpointer });
}
