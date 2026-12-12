import "dotenv/config";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { v4 as uuidv4 } from "uuid";
import { Command } from "@langchain/langgraph";
import { buildScoutGraph } from "./agent/graph.js";

async function main() {
  const rl = readline.createInterface({ input, output });

  try {
    console.log("=== Talent Market Scout Agent (Phase 1 HITL Test) ===\n");
    const role = await rl.question("Role (e.g., Data Analyst or Engineer): ");
    const location = await rl.question("Location (e.g., Bangalore or Texas): ");
    const seniority = await rl.question("Seniority (optional, press Enter to skip): ");

    const graph = buildScoutGraph();
    const threadId = uuidv4();
    const config = { configurable: { thread_id: threadId } };

    console.log(`\n[Run started | thread_id=${threadId}]\n`);

    let result = await graph.invoke(
      {
        rawRequest: { role, location, seniority },
      },
      config
    );

    // If the graph hit interrupt(), __interrupt__ contains the paused payload(s)
    while (result.__interrupt__ && result.__interrupt__.length > 0) {
      const pausePayload = result.__interrupt__[0].value;
      console.log(`\n--- Agent Paused: ${pausePayload.reason} ---`);

      const answers = [];
      for (let i = 0; i < pausePayload.questions.length; i++) {
        const q = pausePayload.questions[i];
        const ans = await rl.question(`Q${i + 1}: ${q}\nYour answer: `);
        answers.push(ans);
      }

      console.log("\n[Resuming graph with your answers...]\n");
      result = await graph.invoke(new Command({ resume: answers }), config);
    }

    console.log("=== Run Completed ===");
    console.log("Clear?:", result.isClear);
    console.log("Search Plan (stub):", JSON.stringify(result.searchPlan, null, 2));
    console.log("\nRun Notes:");
    for (const note of result.runNotes || []) {
      console.log(" -", note);
    }
  } finally {
    rl.close();
  }
}

main().catch((err) => {
  console.error("Error:", err);
  process.exit(1);
});
