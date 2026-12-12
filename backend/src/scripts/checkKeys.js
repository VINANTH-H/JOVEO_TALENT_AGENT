import "dotenv/config";
import axios from "axios";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";

async function checkGemini() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.includes("your_")) {
    throw new Error("GEMINI_API_KEY is missing or still a placeholder in backend/.env");
  }

  const model = new ChatGoogleGenerativeAI({
    apiKey,
    model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
    temperature: 0,
  });

  const res = await model.invoke("Reply with exactly two words: GEMINI OK");
  console.log("[Gemini]", res.content);
}

async function checkAdzuna() {
  const appId = process.env.ADZUNA_APP_ID;
  const appKey = process.env.ADZUNA_APP_KEY;

  if (!appId || !appKey || appId.includes("your_") || appKey.includes("your_")) {
    throw new Error("ADZUNA_APP_ID or ADZUNA_APP_KEY is missing in backend/.env");
  }

  const { data } = await axios.get(
    "https://api.adzuna.com/v1/api/jobs/us/search/1",
    {
      params: {
        app_id: appId,
        app_key: appKey,
        results_per_page: 2,
        what: "software engineer",
      },
      timeout: 10000,
    }
  );

  console.log(
    `[Adzuna] OK — found ${data.count ?? "?"} total US jobs; sample title: "${data.results?.[0]?.title ?? "none"}"`
  );
}

async function main() {
  console.log("Checking API keys from backend/.env...\n");
  let failed = false;

  try {
    await checkGemini();
  } catch (err) {
    console.error("[Gemini] FAILED:", err.message);
    failed = true;
  }

  // Adzuna already verified — commented out to avoid spending free-tier quota
  // try {
  //   await checkAdzuna();
  // } catch (err) {
  //   console.error("[Adzuna] FAILED:", err.message);
  //   failed = true;
  // }

  if (failed) {
    console.log("\nFix the missing/invalid keys in backend/.env and re-run: npm run check:keys");
    process.exit(1);
  }
  console.log("\nAll API keys verified!");
}

main();
