import type { EvalReport } from "./evaluator.js";

/** Renders an eval report as a Markdown summary + per-case table. */
export function formatMarkdownReport(report: EvalReport<unknown>): string {
  const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

  const lines = [
    `# Eval report`,
    ``,
    `- **Pass rate:** ${pct(report.passRate)} (${report.passedCases}/${report.totalCases})`,
    `- **Average score:** ${report.averageScore.toFixed(3)}`,
    `- **Duration:** ${report.durationMs}ms`,
    ``,
    `| Case | Status | Score | Latency | Reason |`,
    `|---|---|---|---|---|`,
  ];

  for (const result of report.results) {
    const status = result.grade.passed ? "✅" : "❌";
    lines.push(
      `| ${result.name} | ${status} | ${result.grade.score.toFixed(2)} | ${result.latencyMs}ms | ${escapeMarkdownCell(result.grade.reason)} |`
    );
  }

  return lines.join("\n") + "\n";
}

function escapeMarkdownCell(value: string): string {
  return value.replace(/\|/g, "\\|").replace(/\n/g, " ");
}

/** Renders an eval report as JSON (for CI artifacts / further tooling). */
export function formatJsonReport(report: EvalReport<unknown>): string {
  return JSON.stringify(report, null, 2);
}
