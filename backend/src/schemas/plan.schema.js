import { z } from "zod";

/**
 * Structured output schema for Step 3 (Search Plan).
 */
export const SearchPlanSchema = z.object({
  titleVariants: z
    .array(z.string())
    .min(1)
    .max(4)
    .describe("1 to 4 relevant job title variants to search (e.g., ['Data Analyst', 'Business Data Analyst'])."),
  countryCode: z
    .enum(["us", "in", "gb", "ca", "au", "de", "fr", "sg", "nl", "za"])
    .describe("2-letter Adzuna country code matching the target location (e.g., 'in' for India, 'us' for USA)."),
  location: z
    .string()
    .describe("Target city, metro, or region to pass to Adzuna's 'where' parameter (empty string for country-wide)."),
  maxDaysOld: z
    .number()
    .int()
    .min(7)
    .max(90)
    .describe("Maximum age of postings in days (typically 30)."),
  targetCount: z
    .number()
    .int()
    .min(10)
    .max(150)
    .describe("Target number of postings to gather (typically 50)."),
  rationale: z
    .string()
    .describe("Short explanation of the search strategy."),
});
