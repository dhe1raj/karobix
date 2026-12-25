/**
 * Bounded in-memory fixed-window rate limiter.
 *
 * Entries expire at the end of their window. Expired entries are swept
 * periodically and when capacity is reached; the map never grows past maxKeys.
 * This is intentionally per-process (Hostinger runs one application instance).
 */
export interface RateLimitResult {
  allowed: boolean;
  count: number;
  limit: number;
  remaining: number;
  retryAfterMs: number;
  resetAt: number;
}

export interface BoundedRateLimiterOptions {
  limit: number;
  windowMs: number;
  maxKeys?: number;
}

type Entry = { count: number; resetAt: number };

export class BoundedRateLimiter {
  private entries = new Map<string, Entry>();
  private nextSweepAt = 0;
  private readonly limit: number;
  private readonly windowMs: number;
  private readonly maxKeys: number;

  constructor(options: BoundedRateLimiterOptions) {
    if (!Number.isFinite(options.limit) || options.limit < 1) throw new Error("Rate limit must be at least 1");
    if (!Number.isFinite(options.windowMs) || options.windowMs < 1) throw new Error("Rate window must be positive");
    this.limit = Math.floor(options.limit);
    this.windowMs = Math.floor(options.windowMs);
    this.maxKeys = Math.max(1, Math.floor(options.maxKeys ?? 10_000));
  }

  consume(key: string, nowMs = Date.now()): RateLimitResult {
    this.maybeSweep(nowMs);
    let entry = this.entries.get(key);
    if (!entry || entry.resetAt <= nowMs) {
      if (!entry && this.entries.size >= this.maxKeys) {
        // Still full after pruning expired entries: evict the oldest live key.
        const oldest = this.entries.keys().next().value;
        if (oldest !== undefined) this.entries.delete(oldest);
      }
      entry = { count: 0, resetAt: nowMs + this.windowMs };
      this.entries.set(key, entry);
    }
    entry.count++;
    const allowed = entry.count <= this.limit;
    return {
      allowed,
      count: entry.count,
      limit: this.limit,
      remaining: Math.max(0, this.limit - entry.count),
      retryAfterMs: allowed ? 0 : Math.max(1, entry.resetAt - nowMs),
      resetAt: entry.resetAt,
    };
  }

  reset(key: string): void {
    this.entries.delete(key);
  }

  /** Remove expired entries and return how many were removed. */
  pruneExpired(nowMs = Date.now()): number {
    let removed = 0;
    for (const [key, entry] of this.entries) {
      if (entry.resetAt <= nowMs) {
        this.entries.delete(key);
        removed++;
      }
    }
    const sweepEvery = Math.max(1000, Math.min(60_000, this.windowMs));
    this.nextSweepAt = nowMs + sweepEvery;
    return removed;
  }

  get size(): number {
    return this.entries.size;
  }

  clear(): void {
    this.entries.clear();
    this.nextSweepAt = 0;
  }

  private maybeSweep(nowMs: number): void {
    if (nowMs >= this.nextSweepAt || this.entries.size >= this.maxKeys) {
      let removed = 0;
      for (const [key, entry] of this.entries) {
        if (entry.resetAt <= nowMs) {
          this.entries.delete(key);
          removed++;
        }
      }
      if (removed > 0 || nowMs >= this.nextSweepAt) {
        const sweepEvery = Math.max(1000, Math.min(60_000, this.windowMs));
        this.nextSweepAt = nowMs + sweepEvery;
      }
    }
  }
}

export function positiveIntEnv(env: Record<string, string | undefined>, name: string, fallback: number, max = 1_000_000): number {
  const n = Number(env[name]);
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.min(max, Math.floor(n));
}
