import { describe, expect, it, vi } from "vitest";
import { AnthropicClient } from "../src/anthropicClient.js";
import { silentLogger } from "../src/logger.js";

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as Response;
}

const SUCCESS_BODY = {
  content: [{ type: "text", text: "Hello!" }],
  stop_reason: "end_turn",
  usage: { input_tokens: 10, output_tokens: 5 },
};

function makeClient(fetchImpl: typeof fetch, overrides: Partial<ConstructorParameters<typeof AnthropicClient>[0]> = {}) {
  return new AnthropicClient({
    apiKey: "test-key",
    fetchImpl,
    logger: silentLogger,
    rateLimitBurst: 100,
    rateLimitPerSecond: 100,
    retry: { sleep: async () => {} },
    ...overrides,
  });
}

describe("AnthropicClient", () => {
  it("throws if constructed without an API key", () => {
    expect(() => new AnthropicClient({ apiKey: "" })).toThrow(/apiKey/);
  });

  it("sends the expected request shape and parses a successful response", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(SUCCESS_BODY));
    const client = makeClient(fetchImpl);

    const result = await client.complete({ model: "claude-3-5-haiku-latest", messages: [{ role: "user", content: "hi" }] });

    expect(result.text).toBe("Hello!");
    expect(result.usage).toEqual({ inputTokens: 10, outputTokens: 5 });

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    expect(init.headers["x-api-key"]).toBe("test-key");
    const body = JSON.parse(init.body);
    expect(body.model).toBe("claude-3-5-haiku-latest");
    expect(body.messages).toEqual([{ role: "user", content: "hi" }]);
  });

  it("concatenates multiple text content blocks", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse({
        content: [
          { type: "text", text: "Hello, " },
          { type: "text", text: "world." },
        ],
        stop_reason: "end_turn",
        usage: { input_tokens: 1, output_tokens: 1 },
      })
    );
    const client = makeClient(fetchImpl);
    const result = await client.complete({ model: "m", messages: [] });
    expect(result.text).toBe("Hello, world.");
  });

  it("retries on a 429 and eventually succeeds", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: "rate limited" }, 429))
      .mockResolvedValueOnce(jsonResponse(SUCCESS_BODY));

    const client = makeClient(fetchImpl);
    const result = await client.complete({ model: "m", messages: [] });

    expect(result.text).toBe("Hello!");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("does not retry on a 400 and surfaces the error", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ error: "bad request" }, 400));
    const client = makeClient(fetchImpl);

    await expect(client.complete({ model: "m", messages: [] })).rejects.toThrow(/400/);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
