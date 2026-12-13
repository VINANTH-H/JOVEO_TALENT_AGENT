import { computeSalaryStats } from "./salaryMath.js";

/**
 * Merges batch LLM extractions with raw postings and computes exact
 * demand, recency, top employers, compensation, and once-per-posting skills.
 */
export function computeMarketMetrics({
  rawPostings,
  batchAnalyses,
  countryCode,
  preferredCurrency,
}) {
  // Flatten all batch items by global index if provided, or fallback to all postings relevant
  const relevanceById = new Map();
  const skillsById = new Map();

  for (const batch of batchAnalyses || []) {
    const offset = batch.offset || 0;
    for (const item of batch.items || []) {
      const globalIdx = offset + item.index;
      const job = rawPostings[globalIdx];
      if (!job) continue;
      relevanceById.set(job.id || globalIdx, item.isRelevant);
      skillsById.set(job.id || globalIdx, item.skills || []);
    }
  }

  const relevantPostings = rawPostings.filter((job, idx) => {
    const key = job.id || idx;
    return relevanceById.has(key) ? relevanceById.get(key) : true;
  });

  // Recency
  const now = Date.now();
  let last7Days = 0;
  let last30Days = 0;
  const employerCounts = new Map();
  const skillCounts = new Map();

  relevantPostings.forEach((job, idx) => {
    if (job.created) {
      const ageDays = (now - new Date(job.created).getTime()) / (1000 * 60 * 60 * 24);
      if (ageDays <= 7) last7Days++;
      if (ageDays <= 30) last30Days++;
    }

    const emp = (job.company || "Unknown").trim();
    if (emp && emp !== "Unknown") {
      employerCounts.set(emp, (employerCounts.get(emp) || 0) + 1);
    }

    // Count each skill at most ONCE per posting
    const key = job.id || rawPostings.indexOf(job) || idx;
    const uniqueSkills = new Set(
      (skillsById.get(key) || [])
        .map((s) => s.trim())
        .filter(Boolean)
    );
    for (const skill of uniqueSkills) {
      skillCounts.set(skill, (skillCounts.get(skill) || 0) + 1);
    }
  });

  const topEmployers = [...employerCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, count]) => ({ name, count }));

  const topSkills = [...skillCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([skill, postingsCount]) => ({ skill, postingsCount }));

  const compensation = computeSalaryStats(
    relevantPostings,
    countryCode,
    preferredCurrency
  );

  return {
    totalFetched: rawPostings.length,
    relevantCount: relevantPostings.length,
    recency: { last7Days, last30Days },
    topEmployers,
    compensation,
    topSkills,
  };
}
