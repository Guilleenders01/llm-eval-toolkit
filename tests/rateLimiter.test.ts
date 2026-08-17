import { describe, expect, it } from "vitest";
import { runRateLimited, TokenBucket } from "../src/rateLimiter.js";

describe("TokenBucket", () => {
  it("starts full and allows an immediate burst up to capacity", () => {
    const bucket = new TokenBucket({ capacity: 3, refillPerSecond: 1, now: () => 0 });
    expect(bucket.tryConsume()).toBe(true);
    expect(bucket.tryConsume()).toBe(true);
    expect(bucket.tryConsume()).toBe(true);
    expect(bucket.tryConsume()).toBe(false);
  });

  it("refills over time", () => {
    let time = 0;
    const bucket = new TokenBucket({ capacity: 2, refillPerSecond: 1, now: () => time });
    expect(bucket.tryConsume()).toBe(true);
    expect(bucket.tryConsume()).toBe(true);
    expect(bucket.tryConsume()).toBe(false);

    time += 1000; // 1 token refilled after 1s
    expect(bucket.tryConsume()).toBe(true);
    expect(bucket.tryConsume()).toBe(false);
  });

  it("never refills past capacity", () => {
    let time = 0;
    const bucket = new TokenBucket({ capacity: 2, refillPerSecond: 10, now: () => time });
    time += 10_000; // would refill 100 tokens if uncapped
    expect(bucket.tryConsume(2)).toBe(true);
    expect(bucket.tryConsume()).toBe(false);
  });

  it("reports how long until enough tokens are available", () => {
    const bucket = new TokenBucket({ capacity: 1, refillPerSecond: 2, now: () => 0 });
    bucket.tryConsume();
    expect(bucket.msUntilAvailable()).toBe(500); // 1 token / 2 per second = 0.5s
  });

  it("reports 0ms when tokens are already available", () => {
    const bucket = new TokenBucket({ capacity: 1, refillPerSecond: 1, now: () => 0 });
    expect(bucket.msUntilAvailable()).toBe(0);
  });
});

describe("runRateLimited", () => {
  it("runs immediately when capacity is available", async () => {
    const bucket = new TokenBucket({ capacity: 1, refillPerSecond: 1, now: () => 0 });
    const sleep = async () => {
      throw new Error("should not sleep");
    };
    await expect(runRateLimited(async () => "ok", { bucket, sleep })).resolves.toBe("ok");
  });

  it("waits for capacity before running", async () => {
    let time = 0;
    const bucket = new TokenBucket({ capacity: 1, refillPerSecond: 1, now: () => time });
    bucket.tryConsume(); // drain the bucket

    const sleepCalls: number[] = [];
    const sleep = async (ms: number) => {
      sleepCalls.push(ms);
      time += ms; // simulate time passing
    };

    const result = await runRateLimited(async () => "ok", { bucket, sleep });
    expect(result).toBe("ok");
    expect(sleepCalls.length).toBeGreaterThan(0);
  });
});
