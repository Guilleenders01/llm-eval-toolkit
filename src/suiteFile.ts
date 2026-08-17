import { readFile } from "node:fs/promises";
import { resolveGrader } from "./graderRegistry.js";
import type { TestCase } from "./evaluator.js";

export interface SuiteFileCase {
  name: string;
  input: string;
  expected: unknown;
  grader: string;
  tags?: string[];
}

export interface SuiteFile {
  cases: SuiteFileCase[];
}

/** Loads a JSON test-suite file and resolves each case's grader by name. */
export async function loadSuiteFile(path: string): Promise<TestCase<string>[]> {
  const raw = await readFile(path, "utf8");
  const parsed = JSON.parse(raw) as SuiteFile;

  if (!Array.isArray(parsed.cases)) {
    throw new Error(`Suite file "${path}" is missing a "cases" array`);
  }

  return parsed.cases.map((c) => ({
    name: c.name,
    input: c.input,
    expected: c.expected,
    tags: c.tags,
    grader: resolveGrader(c.grader),
  }));
}
