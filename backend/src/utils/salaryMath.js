const COUNTRY_CURRENCY = {
  us: "USD",
  in: "INR",
  gb: "GBP",
  ca: "CAD",
  au: "AUD",
  de: "EUR",
  fr: "EUR",
  nl: "EUR",
  sg: "SGD",
  za: "ZAR",
};

function percentile(sorted, p) {
  if (sorted.length === 0) return null;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

/**
 * Normalizes a raw salary number to an annual figure.
 * Heuristic: values < 500 are treated as hourly (* 2080).
 */
function toAnnual(value) {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  return value < 500 ? Math.round(value * 2080) : Math.round(value);
}

/**
 * Computes deterministic compensation stats in one currency and annual period.
 */
export function computeSalaryStats(postings, countryCode = "us", preferredCurrency = "") {
  const currency = (preferredCurrency || COUNTRY_CURRENCY[countryCode] || "USD").toUpperCase();
  const midpoints = [];

  for (const job of postings) {
    const minA = toAnnual(job.salaryMin);
    const maxA = toAnnual(job.salaryMax);
    if (minA !== null && maxA !== null) {
      midpoints.push(Math.round((minA + maxA) / 2));
    } else if (minA !== null) {
      midpoints.push(minA);
    } else if (maxA !== null) {
      midpoints.push(maxA);
    }
  }

  midpoints.sort((a, b) => a - b);
  const disclosedCount = midpoints.length;
  const total = postings.length;

  return {
    currency,
    period: "annual",
    disclosedCount,
    totalCount: total,
    disclosureRatePct: total > 0 ? Math.round((disclosedCount / total) * 100) : 0,
    median: disclosedCount > 0 ? Math.round(percentile(midpoints, 0.5)) : null,
    p25: disclosedCount > 0 ? Math.round(percentile(midpoints, 0.25)) : null,
    p75: disclosedCount > 0 ? Math.round(percentile(midpoints, 0.75)) : null,
  };
}
