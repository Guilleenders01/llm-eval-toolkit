import { exactMatch, includes, includesAll, numericTolerance, regexMatch, type Grader } from "./graders.js";

/** Maps a grader name (as used in a JSON test-suite file) to its implementation. */
export const GRADER_REGISTRY: Record<string, Grader> = {
  exactMatch,
  includes,
  includesAll,
  regexMatch,
  numericTolerance,
};

export function resolveGrader(name: string): Grader {
  const grader = GRADER_REGISTRY[name];
  if (!grader) {
    throw new Error(`Unknown grader "${name}". Available: ${Object.keys(GRADER_REGISTRY).join(", ")}`);
  }
  return grader;
}
