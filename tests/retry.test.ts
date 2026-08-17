import { describe, expect, it, vi } from "vitest";
import { defaultIsRetryable, HttpError, withRetry } from "../src/retry.js";

const noopSleep = async () => {};

describe("defaultIsRetryable", () => {
  it("retries 429", () => expect(defaultIsRetryable(new HttpError("rate limited", 429))).toBe(true));
  it("retries 500", () => expect(defaultIsRetryable(new HttpError("server error", 500))).toBe(true));
  it("does not retry 400", () => expect(defaultIsRetryable(new HttpError("bad request", 400))).toBe(false));
  it("does not retry 404", () => expect(defaultIsRetryable(new HttpError("not found", 404))).toBe(false));
  it("retries a network-level TypeError", () => expect(defaultIsRetryable(new TypeError("fetch failed"))).toBe(true));
  it("does not retry an arbitrary error", () => expect(defaultIsRetryable(new Error("oops"))).toBe(false));
});

describe("withRetry", () => {
  it("returns immediately on success", async () => {
    const fn = vi.fn().mockResolvedValue("ok");
    await expect(withRetry(fn, { sleep: noopSleep })).resolves.toBe("ok");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("retries a retryable error and eventually succeeds", async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new HttpError("rate limited", 429))
      .mockResolvedValueOnce("ok");

    const result = await withRetry(fn, { sleep: noopSleep, random: () => 0.5 });
    expect(result).toBe("ok");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("does not retry a non-retryable error", async () => {
    const fn = vi.fn().mockRejectedValue(new HttpError("bad request", 400));
    await expect(withRetry(fn, { sleep: noopSleep })).rejects.toThrow("bad request");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("throws after exhausting maxAttempts", async () => {
    const fn = vi.fn().mockRejectedValue(new HttpError("rate limited", 429));
    await expect(withRetry(fn, { maxAttempts: 3, sleep: noopSleep })).rejects.toThrow("rate limited");
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("calls onRetry with the attempt number and delay", async () => {
    const onRetry = vi.fn();
    const fn = vi.fn().mockRejectedValueOnce(new HttpError("rate limited", 429)).mockResolvedValueOnce("ok");

    await withRetry(fn, { sleep: noopSleep, onRetry, random: () => 0 });
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onRetry.mock.calls[0][0]).toBe(1);
  });

  it("caps delay at maxDelayMs", async () => {
    const delays: number[] = [];
    const fn = vi.fn().mockRejectedValue(new HttpError("rate limited", 429));

    await withRetry(fn, {
      maxAttempts: 5,
      baseDelayMs: 1000,
      maxDelayMs: 1500,
      sleep: noopSleep,
      random: () => 1, // maximizes jitter
      onRetry: (_attempt, delayMs) => delays.push(delayMs),
    }).catch(() => {});

    // Even at the highest exponential step, delay should never exceed maxDelayMs * 1.25 jitter cap.
    expect(Math.max(...delays)).toBeLessThanOrEqual(1500 * 1.25);
  });
});
