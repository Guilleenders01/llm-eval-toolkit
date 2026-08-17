#!/usr/bin/env node
import { AnthropicClient } from "./anthropicClient.js";
import { runEval } from "./evaluator.js";
import { formatJsonReport, formatMarkdownReport } from "./report.js";
import { loadSuiteFile } from "./suiteFile.js";
import { silentLogger } from "./logger.js";

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const suitePath = args.find((a) => !a.startsWith("--"));
  const format = args.includes("--json") ? "json" : "markdown";
  const useMock = args.includes("--mock") || !process.env.ANTHROPIC_API_KEY;
  const model = process.env.ANTHROPIC_MODEL ?? "claude-3-5-haiku-latest";

  if (!suitePath) {
    console.error("Usage: llm-eval <suite.json> [--json] [--mock]");
    process.exitCode = 1;
    return;
  }

  const cases = await loadSuiteFile(suitePath);

  const complete = useMock
    ? async (input: string) => `[mock response to]: ${input}`
    : await (async () => {
        const client = new AnthropicClient({ apiKey: process.env.ANTHROPIC_API_KEY!, logger: silentLogger });
        return (input: string) =>
          client.complete({ model, messages: [{ role: "user", content: input }] }).then((r) => r.text);
      })();

  if (useMock) {
    console.error("(running in --mock mode: no ANTHROPIC_API_KEY set, or --mock was passed)");
  }

  const report = await runEval(cases, complete, { concurrency: 3 });

  console.log(format === "json" ? formatJsonReport(report) : formatMarkdownReport(report));
  process.exitCode = report.passRate === 1 ? 0 : 1;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack : error);
  process.exitCode = 1;
});
