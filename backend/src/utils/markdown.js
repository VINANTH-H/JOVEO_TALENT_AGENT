/**
 * Renders the structured MarketBrief JSON into clean, client-ready Markdown.
 */
export function renderMarkdownBrief(brief, role, location) {
  const lines = [];
  lines.push(`# Talent Market Brief: ${role} — ${location}`);
  lines.push("");
  lines.push(`## Summary`);
  lines.push(brief.summary);
  lines.push("");
  lines.push(`## Hiring Outlook: **${brief.hiringOutlook.rating}**`);
  lines.push(`> ${brief.hiringOutlook.reason}`);
  lines.push("");
  lines.push(`## Key Insights`);
  for (const ins of brief.insights) {
    lines.push(`- **[${ins.confidence} | ${ins.postingsCount} postings]** ${ins.finding}`);
  }
  lines.push("");
  lines.push(`## Recommendations`);
  lines.push(`- **Suggested Job Title:** ${brief.recommendations.suggestedTitle}`);
  lines.push(`- **Recommended Salary Band:** ${brief.recommendations.salaryBand}`);
  lines.push(
    `- **Top Skills to Lead With:** ${brief.recommendations.topSkillsToLeadWith.join(", ")}`
  );
  lines.push("");
  lines.push(`## Run Notes`);
  lines.push(`- **Postings Analysed:** ${brief.runNotes.postingsAnalysed}`);
  lines.push(`- **Clarifications:**`);
  for (const qa of brief.runNotes.questionsAskedAndAnswers) {
    lines.push(`  - ${qa}`);
  }
  if (brief.runNotes.assumptions.length > 0) {
    lines.push(`- **Assumptions:**`);
    for (const a of brief.runNotes.assumptions) {
      lines.push(`  - ${a}`);
    }
  }
  lines.push("");
  return lines.join("\n");
}
