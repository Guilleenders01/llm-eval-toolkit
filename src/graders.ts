/**
 * Graders score a model's output against an expectation. Each returns a
 * score in [0, 1] plus a human-readable reason, so a suite can mix strict
 * pass/fail checks with partial-credit scoring and still aggregate
 * sensibly.
 */

export interface GradeResult {
  score: number; // 0..1
  passed: boolean;
  reason: string;
}

export type Grader = (output: string, expected: unknown) => GradeResult;

function grade(score: number, reason: string, passThreshold = 1): GradeResult {
  return { score, passed: score >= passThreshold, reason };
}

/** Exact string match after trimming. */
export const exactMatch: Grader = (output, expected) => {
  const expectedStr = String(expected);
  const matches = output.trim() === expectedStr.trim();
  return grade(matches ? 1 : 0, matches ? "exact match" : `expected "${expectedStr}", got "${output}"`);
};

/** Case-insensitive substring match. */
export const includes: Grader = (output, expected) => {
  const expectedStr = String(expected);
  const matches = output.toLowerCase().includes(expectedStr.toLowerCase());
  return grade(matches ? 1 : 0, matches ? `contains "${expectedStr}"` : `missing "${expectedStr}"`);
};

/** Matches every string in an array against the output (all must be present). */
export const includesAll: Grader = (output, expected) => {
  const terms = expected as string[];
  const lower = output.toLowerCase();
  const missing = terms.filter((t) => !lower.includes(t.toLowerCase()));
  const score = (terms.length - missing.length) / terms.length;
  return grade(score, missing.length === 0 ? "all terms present" : `missing: ${missing.join(", ")}`);
};

/** Matches a regular expression (expected is a RegExp or a string pattern). */
export const regexMatch: Grader = (output, expected) => {
  const pattern = expected instanceof RegExp ? expected : new RegExp(String(expected));
  const matches = pattern.test(output);
  return grade(matches ? 1 : 0, matches ? `matched ${pattern}` : `did not match ${pattern}`);
};

/** Parses the output as a number and checks it's within `tolerance` of `expected.value`. */
export const numericTolerance: Grader = (output, expected) => {
  const { value, tolerance } = expected as { value: number; tolerance: number };
  const parsed = Number(output.trim());
  if (Number.isNaN(parsed)) {
    return grade(0, `output "${output}" is not a number`);
  }
  const diff = Math.abs(parsed - value);
  const withinTolerance = diff <= tolerance;
  return grade(withinTolerance ? 1 : 0, `|${parsed} - ${value}| = ${diff} (tolerance ${tolerance})`);
};

/** Combinator: passes only if every grader passes; score is the average. */
export function allOf(...graders: Grader[]): Grader {
  return (output, expected) => {
    const results = graders.map((g) => g(output, expected));
    const score = results.reduce((sum, r) => sum + r.score, 0) / results.length;
    const passed = results.every((r) => r.passed);
    const reason = results.map((r) => r.reason).join("; ");
    return { score, passed, reason };
  };
}

/** Combinator: passes if any grader passes; score is the best individual score. */
export function anyOf(...graders: Grader[]): Grader {
  return (output, expected) => {
    const results = graders.map((g) => g(output, expected));
    const best = results.reduce((a, b) => (b.score > a.score ? b : a));
    const passed = results.some((r) => r.passed);
    return { score: best.score, passed, reason: best.reason };
  };
}
