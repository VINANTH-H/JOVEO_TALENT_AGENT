import "dotenv/config";
import express from "express";
import cors from "cors";
import { v4 as uuidv4 } from "uuid";
import { Command } from "@langchain/langgraph";
import { buildScoutGraph } from "./agent/graph.js";

const app = express();
app.use(cors());
app.use(express.json());

// Single shared graph instance so MemorySaver & InMemoryStore persist across requests
const scoutGraph = buildScoutGraph();

function formatGraphResponse(threadId, result) {
  if (result.__interrupt__ && result.__interrupt__.length > 0) {
    return {
      status: "paused",
      threadId,
      interrupt: result.__interrupt__[0].value,
    };
  }
  return {
    status: "completed",
    threadId,
    marketBrief: result.marketBrief,
    markdownBrief: result.markdownBrief,
    aggregatedMetrics: result.aggregatedMetrics,
  };
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.post("/api/runs", async (req, res) => {
  try {
    const { role = "", location = "", seniority = "", workMode = "", currency = "", userId = "default-user" } =
      req.body || {};

    const threadId = uuidv4();
    const config = { configurable: { thread_id: threadId } };

    const result = await scoutGraph.invoke(
      {
        rawRequest: { role, location, seniority, workMode, currency },
        userId,
      },
      config
    );

    res.json(formatGraphResponse(threadId, result));
  } catch (err) {
    console.error("POST /api/runs error:", err);
    res.status(500).json({ error: err.message || "Failed to run agent" });
  }
});

app.post("/api/runs/:threadId/resume", async (req, res) => {
  try {
    const { threadId } = req.params;
    const { answers } = req.body || {};
    const config = { configurable: { thread_id: threadId } };

    const result = await scoutGraph.invoke(
      new Command({ resume: answers ?? [] }),
      config
    );

    res.json(formatGraphResponse(threadId, result));
  } catch (err) {
    console.error("POST /api/runs/:threadId/resume error:", err);
    res.status(500).json({ error: err.message || "Failed to resume agent" });
  }
});

const port = Number(process.env.PORT || 3001);
app.listen(port, () => {
  console.log(`Talent Market Scout API listening on http://localhost:${port}`);
});
