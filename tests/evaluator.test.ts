import { describe, expect, it } from "vitest";
import { runEval, type TestCase } from "../src/evaluator.js";
import { exactMatch } from "../src/graders.js";

const CASES: TestCase[] = [
  { name: "capital-of-france", input: "capital of France?", expected: "Paris", grader: exactMatch },
  { name: "capital-of-japan", input: "capital of Japan?", expected: "Tokyo", grader: exactMatch },
];

describe("runEval", () => {
  it("grades each case and aggregates pass rate and average score", async () => {
    const answers: Record<string, string> = {
      "capital of France?": "Paris",
      "capital of Japan?": "Osaka", // wrong on purpose
    };
    const report = await runEval(CASES, async (input) => answers[input]);

    expect(report.totalCases).toBe(2);
    expect(report.passedCases).toBe(1);
    expect(report.passRate).toBe(0.5);
    expect(report.averageScore).toBe(0.5);
    expect(report.failedCases).toHaveLength(1);
    expect(report.failedCases[0].name).toBe("capital-of-japan");
  });

  it("records a thrown error as a failed case instead of aborting the suite", async () => {
    const report = await runEval(CASES, async (input) => {
      if (input === "capital of France?") throw new Error("boom");
      return "Tokyo";
    });

    expect(report.totalCases).toBe(2);
    expect(report.passedCases).toBe(1);
    const failed = report.results.find((r) => r.name === "capital-of-france")!;
    expect(failed.error).toBe("boom");
    expect(failed.grade.passed).toBe(false);
  });

  it("returns an empty-suite report without dividing by zero", async () => {
    const report = await runEval([], async () => "");
    expect(report).toMatchObject({ totalCases: 0, passRate: 0, averageScore: 0 });
  });

  it("preserves result order regardless of concurrency", async () => {
    const manyCases: TestCase[] = Array.from({ length: 10 }, (_, i) => ({
      name: `case-${i}`,
      input: String(i),
      expected: String(i),
      grader: exactMatch,
    }));

    const report = await runEval(
      manyCases,
      async (input) => {
        // Vary latency so faster/later workers could finish out of order
        // if result placement weren't index-based.
        await new Promise((r) => setTimeout(r, (10 - Number(input)) % 3));
        return input;
      },
      { concurrency: 4 }
    );

    expect(report.results.map((r) => r.name)).toEqual(manyCases.map((c) => c.name));
    expect(report.passRate).toBe(1);
  });
});
