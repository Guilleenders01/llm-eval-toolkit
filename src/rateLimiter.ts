/**
 * Token-bucket rate limiter for outbound API calls. Distinct from a
 * sliding-window *inbound* abuse guard (rejecting too many requests from
 * one user): this shapes *outbound* traffic to stay under a provider's
 * rate limit, smoothing bursts instead of just counting and cutting off.
 */

export interface TokenBucketOptions {
  /** Maximum tokens the bucket can hold (i.e. the largest burst allowed). */
  capacity: number;
  /** Tokens refilled per second. */
  refillPerSecond: number;
  now?: () => number;
}

export class TokenBucket {
  private tokens: number;
  private lastRefillMs: number;
  private readonly capacity: number;
  private readonly refillPerSecond: number;
  private readonly now: () => number;

  constructor(options: TokenBucketOptions) {
    this.capacity = options.capacity;
    this.refillPerSecond = options.refillPerSecond;
    this.now = options.now ?? Date.now;
    this.tokens = options.capacity;
    this.lastRefillMs = this.now();
  }

  private refill(): void {
    const nowMs = this.now();
    const elapsedSeconds = (nowMs - this.lastRefillMs) / 1000;
    if (elapsedSeconds <= 0) return;

    this.tokens = Math.min(this.capacity, this.tokens + elapsedSeconds * this.refillPerSecond);
    this.lastRefillMs = nowMs;
  }

  /** Attempts to consume `cost` tokens immediately. Returns false without waiting if unavailable. */
  tryConsume(cost = 1): boolean {
    this.refill();
    if (this.tokens < cost) return false;
    this.tokens -= cost;
    return true;
  }

  /** Milliseconds until `cost` tokens will be available, or 0 if available now. */
  msUntilAvailable(cost = 1): number {
    this.refill();
    if (this.tokens >= cost) return 0;
    const deficit = cost - this.tokens;
    return Math.ceil((deficit / this.refillPerSecond) * 1000);
  }
}

export interface RateLimitedOptions {
  bucket: TokenBucket;
  cost?: number;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Waits (if needed) for the bucket to have capacity, then runs `fn`. */
export async function runRateLimited<T>(fn: () => Promise<T>, options: RateLimitedOptions): Promise<T> {
  const { bucket, cost = 1, sleep = defaultSleep } = options;

  while (!bucket.tryConsume(cost)) {
    await sleep(bucket.msUntilAvailable(cost));
  }
  return fn();
}
