import { describe, expect, it } from "vitest";
import { GRADER_REGISTRY, resolveGrader } from "../src/graderRegistry.js";

describe("GRADER_REGISTRY", () => {
  it("registers all built-in graders by name", () => {
    expect(Object.keys(GRADER_REGISTRY).sort()).toEqual(
      ["exactMatch", "includes", "includesAll", "numericTolerance", "regexMatch"].sort()
    );
  });
});

describe("resolveGrader", () => {
  it("returns the grader function for a known name", () => {
    expect(resolveGrader("exactMatch")).toBe(GRADER_REGISTRY.exactMatch);
  });

  it("throws a helpful error for an unknown name", () => {
    expect(() => resolveGrader("madeUpGrader")).toThrow(/Unknown grader "madeUpGrader"/);
  });
});
