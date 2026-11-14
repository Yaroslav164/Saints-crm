/**
 * In-memory fixed-window limiter for the auth surface (sign-in, registration,
 * password writes). One process keeps one Map, which is the right size for a
 * single-container internal CRM: no external service, and a restart clears it.
 *
 * The per-email sign-in bucket is the real brute-force defence; the per-IP one
 * is a backstop. `clientIp` reads the leftmost X-Forwarded-For entry, which is
 * only trustworthy behind a proxy that sets the header itself — see the README.
 */

import { ApiError } from "@/lib/http";

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
const SWEEP_THRESHOLD = 5_000;

export type RateLimitResult = { ok: true } | { ok: false; retryAfterSeconds: number };

export function rateLimit(key: string, limit: number, windowMs: number, now: number = Date.now()): RateLimitResult {
  // Expired buckets are only swept once the Map grows, so a quiet server does no
  // background work and a busy one cannot grow without bound.
  if (buckets.size > SWEEP_THRESHOLD) {
    for (const [bucketKey, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(bucketKey);
    }
  }

  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true };
  }

  bucket.count += 1;
  if (bucket.count > limit) {
    return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
  }
  return { ok: true };
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || "local";
}

/**
 * Throws the shared 429 envelope (with Retry-After) when the bucket is spent,
 * so routes can enforce a limit inside `toResponse` like any other rule.
 */
export function enforceRateLimit(key: string, limit: number, windowMs: number): void {
  const result = rateLimit(key, limit, windowMs);
  if (!result.ok) {
    throw new ApiError(429, "Too many attempts — try again later", undefined, {
      "Retry-After": String(result.retryAfterSeconds),
    });
  }
}