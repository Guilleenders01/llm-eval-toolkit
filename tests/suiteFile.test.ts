import { describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { loadSuiteFile } from "../src/suiteFile.js";

const FIXTURE = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures", "example-suite.json");

describe("loadSuiteFile", () => {
  it("loads cases and resolves each grader by name", async () => {
    const cases = await loadSuiteFile(FIXTURE);
    expect(cases).toHaveLength(2);
    expect(cases[0].name).toBe("capital-of-france");
    expect(typeof cases[0].grader).toBe("function");
    expect(cases[0].grader("Paris", "Paris").passed).toBe(true);
  });

  it("preserves tags and expected values", async () => {
    const cases = await loadSuiteFile(FIXTURE);
    expect(cases[1].tags).toEqual(["geography"]);
    expect(cases[1].expected).toEqual(["France", "Germany"]);
  });

  it("throws a clear error for an unknown grader name", async () => {
    const os = await import("node:os");
    const fs = await import("node:fs/promises");
    const tmpPath = path.join(os.tmpdir(), `bad-suite-${Date.now()}.json`);
    await fs.writeFile(tmpPath, JSON.stringify({ cases: [{ name: "x", input: "y", expected: "z", grader: "nope" }] }));

    await expect(loadSuiteFile(tmpPath)).rejects.toThrow(/Unknown grader "nope"/);
    await fs.unlink(tmpPath);
  });

  it("throws if the file has no cases array", async () => {
    const os = await import("node:os");
    const fs = await import("node:fs/promises");
    const tmpPath = path.join(os.tmpdir(), `no-cases-${Date.now()}.json`);
    await fs.writeFile(tmpPath, JSON.stringify({}));

    await expect(loadSuiteFile(tmpPath)).rejects.toThrow(/missing a "cases" array/);
    await fs.unlink(tmpPath);
  });
});
