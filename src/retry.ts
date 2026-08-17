/** Retry policy with exponential backoff, jitter, and a retryable/fatal error distinction. */

export interface RetryOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  /** Decides whether an error is worth retrying. Defaults to retrying network errors and 429/5xx. */
  isRetryable?: (error: unknown) => boolean;
  /** Injectable clock/sleep and RNG so tests run instantly and deterministically. */
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
  onRetry?: (attempt: number, delayMs: number, error: unknown) => void;
}

export class HttpError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export function defaultIsRetryable(error: unknown): boolean {
  if (error instanceof HttpError) {
    return error.statusCode === 429 || error.statusCode >= 500;
  }
  // Network-level failures (fetch throws a plain TypeError on connection failure).
  return error instanceof TypeError;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Retries `fn` with exponential backoff and +/-25% jitter. Jitter avoids a
 * thundering herd when many callers back off on the same schedule after a
 * shared dependency (e.g. the LLM provider) returns 429s simultaneously.
 */
export async function withRetry<T>(fn: () => Promise<T>, options: RetryOptions = {}): Promise<T> {
  const {
    maxAttempts = 3,
    baseDelayMs = 500,
    maxDelayMs = 8_000,
    isRetryable = defaultIsRetryable,
    sleep = defaultSleep,
    random = Math.random,
    onRetry,
  } = options;

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (attempt === maxAttempts || !isRetryable(error)) throw error;

      const exponential = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
      const jitterFactor = 0.75 + random() * 0.5; // 0.75x - 1.25x
      const delayMs = Math.round(exponential * jitterFactor);

      onRetry?.(attempt, delayMs, error);
      await sleep(delayMs);
    }
  }
  throw lastError;
}
