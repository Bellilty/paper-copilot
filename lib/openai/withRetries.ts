const TRANSIENT_CODES = new Set([429, 500, 502, 503, 504]);
const MAX_RETRIES = 1;
const RETRY_DELAY_MS = 1000;

export async function withRetries<T>(
  fn: () => Promise<T>,
  options?: { timeoutMs?: number }
): Promise<T> {
  const timeoutMs = options?.timeoutMs ?? 60_000;
  let lastError: unknown;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      return await withTimeout(fn(), timeoutMs);
    } catch (e) {
      lastError = e;
      const isTransient =
        e instanceof Error &&
        ("status" in e
          ? TRANSIENT_CODES.has((e as { status?: number }).status as number)
          : e.message?.includes("ECONNRESET") || e.message?.includes("ETIMEDOUT"));
      if (!isTransient || attempt === MAX_RETRIES) throw e;
      await sleep(RETRY_DELAY_MS);
    }
  }
  throw lastError;
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`Timeout after ${ms}ms`)), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      }
    );
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
