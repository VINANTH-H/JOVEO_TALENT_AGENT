import { z } from "zod";

export const ConfidenceTagSchema = z.enum(["High", "Medium", "Low"]);
export const HiringOutlookRatingSchema = z.enum([
  "Favourable",
  "Competitive",
  "Hard to fill",
]);

/**
 * Structured output schema for Step 5 (Final Market Brief).
 */
export const MarketBriefSchema = z.object({
  summary: z
    .string()
    .describe("2 to 3 concise sentences summarizing the talent market for this role and location."),
  insights: z
    .array(
      z.object({
        finding: z.string().describe("Specific, evidence-backed market insight."),
        confidence: ConfidenceTagSchema.describe(
          "High (>=25 postings), Medium (10-24 postings), or Low (<10 postings)."
        ),
        postingsCount: z
          .number()
          .int()
          .min(0)
          .describe("Exact number of postings backing this insight."),
      })
    )
    .min(3)
    .max(6),
  recommendations: z.object({
    suggestedTitle: z.string().describe("Recommended job title to use in the campaign."),
    salaryBand: z
      .string()
      .describe("Recommended salary band in one currency and annual period (or 'Not enough pay data')."),
    topSkillsToLeadWith: z
      .array(z.string())
      .min(1)
      .max(8)
      .describe("Top skills to highlight at the top of the job description."),
  }),
  hiringOutlook: z.object({
    rating: HiringOutlookRatingSchema,
    reason: z.string().describe("One-line reason explaining the hiring outlook."),
  }),
  runNotes: z.object({
    questionsAskedAndAnswers: z
      .array(z.string())
      .describe("Clarifying questions asked and user answers (or 'None — request was clear')."),
    postingsAnalysed: z.number().int().min(0),
    assumptions: z
      .array(z.string())
      .describe("Any assumptions made (e.g., broadening, currency/annual normalization, vague answers)."),
  }),
});
