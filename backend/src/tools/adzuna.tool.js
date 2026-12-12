import axios from "axios";
import { z } from "zod";
import { tool } from "@langchain/core/tools";

const AdzunaInputSchema = z.object({
  countryCode: z
    .enum(["us", "in", "gb", "ca", "au", "de", "fr", "sg", "nl", "za"])
    .default("us")
    .describe("2-letter Adzuna country code (e.g., 'in', 'us', 'gb')."),
  what: z.string().describe("Job title or keywords to search for."),
  where: z
    .string()
    .optional()
    .default("")
    .describe("City, state, or region (optional; leave empty for country-wide)."),
  maxDaysOld: z
    .number()
    .int()
    .min(1)
    .max(90)
    .optional()
    .default(30)
    .describe("Maximum age of job postings in days."),
  page: z.number().int().min(1).max(10).optional().default(1),
  resultsPerPage: z.number().int().min(1).max(50).optional().default(50),
});

function normalizePosting(item, countryCode) {
  return {
    id: String(item.id || ""),
    title: (item.title || "").replace(/<\/?[^>]+(>|$)/g, "").trim(),
    company: item.company?.display_name || "Unknown",
    location: item.location?.display_name || "",
    created: item.created || null,
    salaryMin: typeof item.salary_min === "number" ? item.salary_min : null,
    salaryMax: typeof item.salary_max === "number" ? item.salary_max : null,
    salaryIsPredicted: item.salary_is_predicted === "1" || item.salary_is_predicted === true,
    description: (item.description || "").replace(/<\/?[^>]+(>|$)/g, "").trim(),
    redirectUrl: item.redirect_url || "",
    category: item.category?.label || "",
    countryCode,
  };
}

async function fetchWithRetry(url, params, maxRetries = 2) {
  let lastErr;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const { data } = await axios.get(url, { params, timeout: 12000 });
      return data;
    } catch (err) {
      lastErr = err;
      const status = err.response?.status;
      const isRetryable = status === 429 || (status >= 500 && status < 600) || err.code === "ECONNABORTED";
      if (!isRetryable || attempt === maxRetries) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw lastErr;
}

/**
 * LangChain @tool wrapping the Adzuna Jobs API.
 * Bound to the LLM so the model decides what search queries to run.
 */
export const searchAdzunaJobs = tool(
  async ({ countryCode, what, where, maxDaysOld, page, resultsPerPage }) => {
    const appId = process.env.ADZUNA_APP_ID;
    const appKey = process.env.ADZUNA_APP_KEY;

    if (!appId || !appKey) {
      return JSON.stringify({
        error: "Missing ADZUNA_APP_ID or ADZUNA_APP_KEY",
        totalAvailable: 0,
        postings: [],
      });
    }

    const url = `https://api.adzuna.com/v1/api/jobs/${countryCode}/search/${page}`;
    const params = {
      app_id: appId,
      app_key: appKey,
      what,
      results_per_page: resultsPerPage,
      max_days_old: maxDaysOld,
    };
    if (where && where.trim()) {
      params.where = where.trim();
    }

    try {
      const data = await fetchWithRetry(url, params);
      const postings = (data.results || []).map((item) => normalizePosting(item, countryCode));
      return JSON.stringify({
        totalAvailable: data.count ?? postings.length,
        count: postings.length,
        postings,
      });
    } catch (err) {
      const status = err.response?.status;
      return JSON.stringify({
        error: `Adzuna API error${status ? ` (HTTP ${status})` : ""}: ${err.message}`,
        totalAvailable: 0,
        postings: [],
      });
    }
  },
  {
    name: "search_adzuna_jobs",
    description:
      "Search real job postings from the Adzuna Jobs API for a given country, job title/keywords, location, and recency window.",
    schema: AdzunaInputSchema,
  }
);
