// Exponential backoff retry for boot-time network requests, waking early when connectivity returns.
export interface RetryOptions {
  attempts?: number;
  delays?: number[];
  onRetry?: (attempt: number, total: number, error: unknown) => void;
}

export async function withRetry<T>(fn: () => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const delays = opts.delays ?? [600, 1200, 2400];
  const attempts = opts.attempts ?? delays.length + 1;
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (i + 1 >= attempts) break;
      opts.onRetry?.(i + 1, attempts - 1, error);
      const wait = delays[Math.min(i, delays.length - 1)] ?? 1000;
      await new Promise<void>((resolve) => {
        const done = () => {
          clearTimeout(timer);
          if (typeof window !== "undefined") window.removeEventListener("online", done);
          resolve();
        };
        const timer = setTimeout(done, wait);
        if (typeof window !== "undefined") window.addEventListener("online", done, { once: true });
      });
    }
  }
  throw lastError;
}
