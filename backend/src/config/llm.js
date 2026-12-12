import { ChatGoogleGenerativeAI } from "@langchain/google-genai";

/**
 * Returns a configured Gemini chat model client via LangChain.
 * Uses temperature=0 by default for deterministic, factual agent decisions.
 */
export function getModel(temperature = 0) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not set in backend/.env");
  }

  return new ChatGoogleGenerativeAI({
    apiKey,
    model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
    temperature,
  });
}
