# llm-eval-toolkit

A small, dependency-free toolkit for two things every non-trivial LLM integration eventually needs: **evaluating outputs against test cases** and **calling a provider's API without hand-rolling retries, rate limiting, and logging every time**. Built from scratch for this portfolio — no client code, no external service, fully generic.

## Problem it solves

Two problems that keep recurring in LLM work, usually solved ad hoc each time:

1. **"Did my prompt change make things better or worse?"** — without a repeatable eval suite, this gets answered by vibes. This toolkit gives you test cases, pluggable graders (exact match, substring, regex, numeric tolerance, and combinators), and a report — so a prompt or model change is a pass-rate diff, not a guess.
2. **"My batch job just got rate-limited / a request failed transiently and now the whole run is dead."** — this toolkit's `AnthropicClient` wraps the Messages API with exponential backoff + jitter on retryable errors, a token-bucket limiter that shapes outbound request rate instead of just erroring, and structured JSON logging of every call's latency and token usage.

## Architecture

```mermaid
flowchart TD
    subgraph Eval[Evaluation harness]
        A[Test suite<br/>JSON file or TestCase array] --> B[runEval]
        B --> C[complete function<br/>any provider, or a mock]
        C --> D[Grader<br/>exactMatch / includes / regex / numeric / combinators]
        D --> B
        B --> E[EvalReport<br/>pass rate, avg score, per-case results]
        E --> F[formatMarkdownReport /<br/>formatJsonReport]
    end

    subgraph Client[Anthropic client]
        G[AnthropicClient.complete] --> H[TokenBucket<br/>rate limiting]
        H --> I[withRetry<br/>backoff + jitter]
        I --> J[Anthropic Messages API]
        I -.retry.-> I
        G --> K[Logger<br/>structured JSON]
    end

    C -.can be.-> G

    style B fill:#4a4a4a,color:#fff
    style I fill:#4a4a4a,color:#fff
```

## Stack

- TypeScript, zero runtime dependencies (only the platform `fetch`)
- Vitest for tests, with every network call, timer, and RNG injected so the suite runs in well under a second with no real sleeps or HTTP calls
- A minimal CLI (`llm-eval`) for running a JSON test-suite file from the terminal or CI

## How to run it

```bash
npm install
npm test              # 57 tests
npm run typecheck
npm run build          # emits dist/ (also what `npm publish` would ship)
npm run eval:example   # runs examples/example-suite.json in --mock mode
```

### Using the evaluation harness

```ts
import { runEval, exactMatch, includesAll, formatMarkdownReport } from "llm-eval-toolkit";

const cases = [
  { name: "capital-of-france", input: "What is the capital of France?", expected: "Paris", grader: exactMatch },
  { name: "eu-founders", input: "Name two EU founding members.", expected: ["France", "Germany"], grader: includesAll },
];

const report = await runEval(cases, async (input) => callYourModel(input), { concurrency: 3 });
console.log(formatMarkdownReport(report));
process.exit(report.passRate === 1 ? 0 : 1);
```

Or from the CLI, against a JSON suite file (see [`examples/example-suite.json`](examples/example-suite.json)):

```bash
export ANTHROPIC_API_KEY=YOUR_API_KEY_HERE
npx llm-eval examples/example-suite.json
# or, without an API key / to sanity-check the pipeline itself:
npx llm-eval examples/example-suite.json --mock
```

### Using the Anthropic client standalone

```ts
import { AnthropicClient } from "llm-eval-toolkit";

const client = new AnthropicClient({
  apiKey: process.env.ANTHROPIC_API_KEY!,
  rateLimitPerSecond: 2,
  rateLimitBurst: 5,
});

const { text, usage } = await client.complete({
  model: "claude-3-5-haiku-latest",
  messages: [{ role: "user", content: "Summarize this in one sentence: ..." }],
});
```

### Environment variables

See [`.env.example`](.env.example). Only needed to call the real API — everything else (the eval harness, all graders, the CLI's `--mock` mode) runs with zero configuration.

## Technical decisions

- **Every side effect is injectable.** `AnthropicClient` takes `fetchImpl`, `now`, and `sleep`; `withRetry` and `runRateLimited` take `sleep` and `random`. This is what makes the retry-with-jitter and token-bucket-refill tests deterministic and fast (the full 57-test suite runs in well under a second) instead of needing real timers or a mock HTTP server.
- **Retry and rate limiting are separate, composable concerns.** `withRetry` reacts to failures (a call happened and errored); `TokenBucket`/`runRateLimited` proactively shapes when calls are allowed to start at all. `AnthropicClient` composes them (rate-limit gate, then retry-on-failure inside it) rather than conflating "backing off after an error" with "not sending too fast in the first place" — they fail differently and are useful independently (e.g. the harness's `runEval` concurrency control is a separate, simpler throttle for a different purpose: bounding parallel test-case execution, not shaping a single client's request rate).
- **A case that throws doesn't abort the suite.** `runEval` catches per-case errors and records them as a failed grade with the error message attached, so a single malformed input or transient failure doesn't hide results for every other case in the run.
- **Graders return a score, not just a boolean.** `{ score, passed, reason }` lets `includesAll` give partial credit (3 of 4 expected terms present = 0.75) while still supporting strict pass/fail via the `passed` field — useful for tracking gradual improvement instead of only binary pass rates.
- **The CLI defaults to `--mock` when no API key is set**, rather than failing outright — `npm run eval:example` works immediately after `npm install` with no configuration, which matters for anyone evaluating this repo itself.

## Impact

This is a from-scratch tool with no production deployment history to report — there's no "real" usage metric to share. The 57 tests and the working example suite are what's real: run `npm test` or `npm run eval:example` yourself rather than trusting a claimed number.
