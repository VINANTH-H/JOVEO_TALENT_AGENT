/**
 * Deduplicates job postings by Adzuna ID and normalized (title + company + location).
 */
export function dedupePostings(postings) {
  const seenIds = new Set();
  const seenKeys = new Set();
  const unique = [];

  for (const job of postings) {
    const id = job.id ? String(job.id) : "";
    const key = `${(job.title || "").toLowerCase().trim()}|${(job.company || "").toLowerCase().trim()}|${(job.location || "").toLowerCase().trim()}`;

    if ((id && seenIds.has(id)) || seenKeys.has(key)) {
      continue;
    }

    if (id) seenIds.add(id);
    seenKeys.add(key);
    unique.push(job);
  }

  return {
    unique,
    removedCount: postings.length - unique.length,
  };
}
