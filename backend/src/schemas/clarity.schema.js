import { z } from "zod";

/**
 * Structured output schema for Step 2 (Ambiguity Detection).
 * Forces Gemini to return typed JSON instead of free text.
 */
export const ClaritySchema = z.object({
  isClear: z
    .boolean()
    .describe(
      "True if both the specific role/discipline and a searchable location (city/metro, or explicitly remote/country-wide) are clear enough to search job postings."
    ),
  reason: z
    .string()
    .describe("One short sentence explaining why the request is clear or ambiguous."),
  questions: z
    .array(z.string())
    .max(3)
    .describe(
      "If isClear is false, 1 to 3 targeted clarifying questions for the user. Empty array if isClear is true."
    ),
});
