import { describe, expect, it } from "vitest";
import { allOf, anyOf, exactMatch, includes, includesAll, numericTolerance, regexMatch } from "../src/graders.js";

describe("exactMatch", () => {
  it("passes on an exact match ignoring surrounding whitespace", () => {
    expect(exactMatch("  Paris  ", "Paris")).toMatchObject({ passed: true, score: 1 });
  });

  it("fails on a mismatch", () => {
    expect(exactMatch("London", "Paris")).toMatchObject({ passed: false, score: 0 });
  });
});

describe("includes", () => {
  it("is case-insensitive", () => {
    expect(includes("The capital is PARIS.", "paris")).toMatchObject({ passed: true });
  });

  it("fails when the term is absent", () => {
    expect(includes("The capital is London.", "paris")).toMatchObject({ passed: false });
  });
});

describe("includesAll", () => {
  it("gives partial credit for partially-present terms", () => {
    const result = includesAll("Paris is the capital of France.", ["Paris", "France", "Europe"]);
    expect(result.passed).toBe(false);
    expect(result.score).toBeCloseTo(2 / 3);
  });

  it("passes with full score when every term is present", () => {
    const result = includesAll("Paris is the capital of France.", ["Paris", "France"]);
    expect(result).toMatchObject({ passed: true, score: 1 });
  });
});

describe("regexMatch", () => {
  it("matches a RegExp instance", () => {
    expect(regexMatch("order #12345", /#\d+/)).toMatchObject({ passed: true });
  });

  it("matches a string pattern", () => {
    expect(regexMatch("order #12345", "#\\d+")).toMatchObject({ passed: true });
  });

  it("fails when the pattern doesn't match", () => {
    expect(regexMatch("no order here", /#\d+/)).toMatchObject({ passed: false });
  });
});

describe("numericTolerance", () => {
  it("passes within tolerance", () => {
    expect(numericTolerance("9.98", { value: 10, tolerance: 0.5 })).toMatchObject({ passed: true });
  });

  it("fails outside tolerance", () => {
    expect(numericTolerance("8", { value: 10, tolerance: 0.5 })).toMatchObject({ passed: false });
  });

  it("fails gracefully on non-numeric output", () => {
    const result = numericTolerance("not a number", { value: 10, tolerance: 0.5 });
    expect(result).toMatchObject({ passed: false, score: 0 });
  });
});

describe("allOf", () => {
  it("fails if any grader fails, even when others pass", () => {
    const passing = () => ({ score: 1, passed: true, reason: "ok" });
    const failing = () => ({ score: 0, passed: false, reason: "no" });
    expect(allOf(passing, failing)("x", "y").passed).toBe(false);
  });

  it("passes only when every grader passes", () => {
    const grader = allOf(includes, includes);
    expect(grader("Paris is the capital", "Paris").passed).toBe(true);
  });

  it("averages scores across graders", () => {
    const alwaysHalf = () => ({ score: 0.5, passed: false, reason: "half" });
    const alwaysFull = () => ({ score: 1, passed: true, reason: "full" });
    const grader = allOf(alwaysHalf, alwaysFull);
    expect(grader("x", "y").score).toBe(0.75);
  });
});

describe("anyOf", () => {
  it("passes if at least one grader passes", () => {
    const grader = anyOf(exactMatch, includes);
    expect(grader("The answer is Paris", "Paris")).toMatchObject({ passed: true });
  });

  it("fails if no grader passes", () => {
    const grader = anyOf(exactMatch, includes);
    expect(grader("London", "Paris")).toMatchObject({ passed: false });
  });

  it("reports the best score among graders", () => {
    const half = () => ({ score: 0.5, passed: false, reason: "half" });
    const full = () => ({ score: 1, passed: true, reason: "full" });
    expect(anyOf(half, full)("x", "y").score).toBe(1);
  });
});
