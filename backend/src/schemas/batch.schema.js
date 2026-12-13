import { z } from "zod";

/**
 * Structured output schema for Step 4 per-batch LLM extraction.
 * Normalizes relevance and skill names across a chunk of postings.
 */
export const BatchAnalysisSchema = z.object({
  items: z.array(
    z.object({
      index: z.number().int().describe("The 0-based index of the posting within this batch."),
      isRelevant: z
        .boolean()
        .describe("True if this posting genuinely matches the requested role/discipline."),
      skills: z
        .array(z.string())
        .describe(
          "Canonical technical/domain skills mentioned (merge variants like 'Postgres'/'PostgreSQL' -> 'PostgreSQL', 'JS' -> 'JavaScript')."
        ),
    })
  ),
});
