import type { Grader, GradeResult } from "./graders.js";

export interface TestCase<TInput = string> {
  name: string;
  input: TInput;
  expected: unknown;
  grader: Grader;
  /** Optional tags for filtering/grouping in reports (e.g. "regression", "edge-case"). */
  tags?: string[];
}

export interface CaseResult<TInput = string> {
  name: string;
  tags: string[];
  input: TInput;
  output: string;
  grade: GradeResult;
  latencyMs: number;
  error?: string;
}

export interface EvalReport<TInput = string> {
  results: CaseResult<TInput>[];
  passRate: number;
  averageScore: number;
  totalCases: number;
  passedCases: number;
  failedCases: CaseResult<TInput>[];
  durationMs: number;
}

export interface RunEvalOptions {
  /** Max number of cases run concurrently. Defaults to sequential (1). */
  concurrency?: number;
  now?: () => number;
}

/**
 * Runs a suite of test cases against `complete` (any function from input to
 * a model's text output — wire in `AnthropicClient`, a mock, or another
 * provider's SDK) and grades each result. A case that throws is recorded as
 * a failure with score 0 rather than aborting the whole suite, so one bad
 * input doesn't hide every other result.
 */
export async function runEval<TInput = string>(
  cases: TestCase<TInput>[],
  complete: (input: TInput) => Promise<string>,
  options: RunEvalOptions = {}
): Promise<EvalReport<TInput>> {
  const { concurrency = 1, now = Date.now } = options;
  const suiteStart = now();

  const results: CaseResult<TInput>[] = new Array(cases.length);

  let nextIndex = 0;
  async function worker() {
    while (nextIndex < cases.length) {
      const index = nextIndex++;
      results[index] = await runOne(cases[index], complete, now);
    }
  }

  const workerCount = Math.max(1, Math.min(concurrency, cases.length));
  await Promise.all(Array.from({ length: workerCount }, worker));

  const passedCases = results.filter((r) => r.grade.passed);
  const failedCases = results.filter((r) => !r.grade.passed);
  const averageScore = results.length ? results.reduce((sum, r) => sum + r.grade.score, 0) / results.length : 0;

  return {
    results,
    passRate: results.length ? passedCases.length / results.length : 0,
    averageScore,
    totalCases: results.length,
    passedCases: passedCases.length,
    failedCases,
    durationMs: now() - suiteStart,
  };
}

async function runOne<TInput>(
  testCase: TestCase<TInput>,
  complete: (input: TInput) => Promise<string>,
  now: () => number
): Promise<CaseResult<TInput>> {
  const start = now();
  try {
    const output = await complete(testCase.input);
    const grade = testCase.grader(output, testCase.expected);
    return { name: testCase.name, tags: testCase.tags ?? [], input: testCase.input, output, grade, latencyMs: now() - start };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      name: testCase.name,
      tags: testCase.tags ?? [],
      input: testCase.input,
      output: "",
      grade: { score: 0, passed: false, reason: `threw: ${message}` },
      latencyMs: now() - start,
      error: message,
    };
  }
}
