import { HttpError, withRetry, type RetryOptions } from "./retry.js";
import { runRateLimited, TokenBucket } from "./rateLimiter.js";
import { consoleLogger, type Logger } from "./logger.js";

const DEFAULT_BASE_URL = "https://api.anthropic.com";
const DEFAULT_API_VERSION = "2023-06-01";

export interface AnthropicMessage {
  role: "user" | "assistant";
  content: string;
}

export interface AnthropicCompletionRequest {
  model: string;
  messages: AnthropicMessage[];
  system?: string;
  maxTokens?: number;
  temperature?: number;
}

export interface AnthropicCompletionResponse {
  text: string;
  stopReason: string | null;
  usage: { inputTokens: number; outputTokens: number };
  raw: unknown;
}

export interface AnthropicClientOptions {
  apiKey: string;
  baseUrl?: string;
  apiVersion?: string;
  fetchImpl?: typeof fetch;
  logger?: Logger;
  retry?: RetryOptions;
  /** Requests per second sustained; bursts up to `rateLimitBurst`. */
  rateLimitPerSecond?: number;
  rateLimitBurst?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

/**
 * Thin wrapper around Anthropic's Messages API that adds the three things
 * every production caller ends up re-implementing by hand: retries with
 * backoff on transient failures, client-side rate limiting so a burst of
 * eval/batch calls doesn't immediately draw a 429, and structured logging
 * of each call's latency, token usage, and outcome.
 *
 * Network access (`fetchImpl`) and time (`now`/`sleep`) are injectable so
 * the whole client is testable without hitting a real API or waiting on
 * real timers.
 */
export class AnthropicClient {
  private readonly options: Required<
    Pick<AnthropicClientOptions, "apiKey" | "baseUrl" | "apiVersion" | "logger">
  > & { fetchImpl: typeof fetch; retry: RetryOptions; sleep: (ms: number) => Promise<void> };
  private readonly bucket: TokenBucket;

  constructor(options: AnthropicClientOptions) {
    if (!options.apiKey) {
      throw new Error("AnthropicClient requires an apiKey");
    }

    this.options = {
      apiKey: options.apiKey,
      baseUrl: options.baseUrl ?? DEFAULT_BASE_URL,
      apiVersion: options.apiVersion ?? DEFAULT_API_VERSION,
      logger: options.logger ?? consoleLogger,
      fetchImpl: options.fetchImpl ?? fetch,
      retry: options.retry ?? {},
      sleep: options.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms))),
    };

    this.bucket = new TokenBucket({
      capacity: options.rateLimitBurst ?? 5,
      refillPerSecond: options.rateLimitPerSecond ?? 2,
      now: options.now,
    });
  }

  async complete(request: AnthropicCompletionRequest): Promise<AnthropicCompletionResponse> {
    const { logger } = this.options;
    const startedAt = Date.now();

    const response = await runRateLimited(
      () =>
        withRetry(() => this.sendOnce(request), {
          ...this.options.retry,
          sleep: this.options.retry.sleep ?? this.options.sleep,
          onRetry: (attempt, delayMs, error) => {
            logger.warn("anthropic_retry", {
              attempt,
              delayMs,
              model: request.model,
              error: error instanceof Error ? error.message : String(error),
            });
            this.options.retry.onRetry?.(attempt, delayMs, error);
          },
        }),
      { bucket: this.bucket, sleep: this.options.sleep }
    );

    logger.info("anthropic_completion", {
      model: request.model,
      durationMs: Date.now() - startedAt,
      inputTokens: response.usage.inputTokens,
      outputTokens: response.usage.outputTokens,
      stopReason: response.stopReason,
    });

    return response;
  }

  private async sendOnce(request: AnthropicCompletionRequest): Promise<AnthropicCompletionResponse> {
    const res = await this.options.fetchImpl(`${this.options.baseUrl}/v1/messages`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": this.options.apiKey,
        "anthropic-version": this.options.apiVersion,
      },
      body: JSON.stringify({
        model: request.model,
        system: request.system,
        messages: request.messages,
        max_tokens: request.maxTokens ?? 1024,
        temperature: request.temperature,
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new HttpError(`Anthropic API returned ${res.status}: ${body.slice(0, 500)}`, res.status);
    }

    const data = (await res.json()) as {
      content: Array<{ type: string; text?: string }>;
      stop_reason: string | null;
      usage: { input_tokens: number; output_tokens: number };
    };

    const text = data.content
      .filter((block) => block.type === "text" && block.text)
      .map((block) => block.text)
      .join("");

    return {
      text,
      stopReason: data.stop_reason,
      usage: { inputTokens: data.usage.input_tokens, outputTokens: data.usage.output_tokens },
      raw: data,
    };
  }
}
