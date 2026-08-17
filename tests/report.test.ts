import { describe, expect, it } from "vitest";
import { formatJsonReport, formatMarkdownReport } from "../src/report.js";
import type { EvalReport } from "../src/evaluator.js";

const REPORT: EvalReport<unknown> = {
  results: [
    { name: "case-a", tags: [], input: "x", output: "y", grade: { score: 1, passed: true, reason: "ok" }, latencyMs: 12 },
    {
      name: "case-b",
      tags: [],
      input: "x",
      output: "y",
      grade: { score: 0, passed: false, reason: "missing | pipe\nand newline" },
      latencyMs: 34,
    },
  ],
  passRate: 0.5,
  averageScore: 0.5,
  totalCases: 2,
  passedCases: 1,
  failedCases: [],
  durationMs: 46,
};

describe("formatMarkdownReport", () => {
  it("includes the summary stats", () => {
    const md = formatMarkdownReport(REPORT);
    expect(md).toContain("50.0%");
    expect(md).toContain("1/2");
    expect(md).toContain("0.500");
  });

  it("escapes pipes and newlines in reasons so the table doesn't break", () => {
    const md = formatMarkdownReport(REPORT);
    expect(md).toContain("missing \\| pipe and newline");
  });

  it("marks passed and failed cases distinctly", () => {
    const md = formatMarkdownReport(REPORT);
    expect(md).toMatch(/case-a \| ✅/);
    expect(md).toMatch(/case-b \| ❌/);
  });
});

describe("formatJsonReport", () => {
  it("round-trips through JSON.parse", () => {
    const parsed = JSON.parse(formatJsonReport(REPORT));
    expect(parsed.passRate).toBe(0.5);
    expect(parsed.results).toHaveLength(2);
  });
});
