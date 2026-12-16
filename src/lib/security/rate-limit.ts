import { isSupabaseAdminConfigured } from "@/lib/env";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { logEvent } from "@/lib/utils/logger";

interface Bucket {
  timestamps: number[];
}

const store = new Map<string, Bucket>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * In-memory sliding-window rate limiter (used in unit tests and local unconfigured fallback).
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  const windowStart = now - windowMs;
  const bucket = store.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => t > windowStart);

  if (bucket.timestamps.length >= limit) {
    const oldest = bucket.timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000)
    );
    store.set(key, bucket);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  bucket.timestamps.push(now);
  store.set(key, bucket);

  if (store.size > 5000) {
    for (const [k, b] of store.entries()) {
      if (b.timestamps.every((t) => t <= windowStart)) {
        store.delete(k);
      }
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, limit - bucket.timestamps.length),
    retryAfterSeconds: 0,
  };
}

/**
 * Distributed rate limiter suitable for multi-instance serverless deployments:
 * 1. Uses Upstash Redis REST if configured.
 * 2. Otherwise uses shared Supabase PostgreSQL atomic `check_rate_limit` RPC.
 * 3. Falls back to in-memory limiter in unconfigured/test environments.
 */
export async function checkDistributedRateLimit(
  key: string,
  limit: number,
  windowMs: number
): Promise<RateLimitResult> {
  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL;
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (upstashUrl && upstashToken) {
    try {
      const ttlSeconds = Math.max(1, Math.ceil(windowMs / 1000));
      const res = await fetch(`${upstashUrl}/pipeline`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${upstashToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([
          ["INCR", `rl:${key}`],
          ["EXPIRE", `rl:${key}`, ttlSeconds, "NX"],
          ["TTL", `rl:${key}`],
        ]),
        signal: AbortSignal.timeout(3000),
      });

      if (res.ok) {
        const data = (await res.json()) as Array<{ result?: number }>;
        const count = Number(data[0]?.result ?? 1);
        const ttl = Math.max(1, Number(data[2]?.result ?? ttlSeconds));
        return {
          allowed: count <= limit,
          remaining: Math.max(0, limit - count),
          retryAfterSeconds: count <= limit ? 0 : ttl,
        };
      }
    } catch (err) {
      logEvent("warn", "rate_limit.upstash_fallback", {
        error: err instanceof Error ? err.message : "unknown",
      });
    }
  }

  if (isSupabaseAdminConfigured()) {
    try {
      const admin = createAdminSupabaseClient();
      const { data, error } = await admin.rpc("check_rate_limit", {
        p_key: key,
        p_limit: limit,
        p_window_ms: windowMs,
      });

      if (!error && data && typeof data === "object") {
        const d = data as {
          allowed?: boolean;
          remaining?: number;
          retry_after_seconds?: number;
        };
        if (typeof d.allowed === "boolean") {
          return {
            allowed: d.allowed,
            remaining: Number(d.remaining ?? 0),
            retryAfterSeconds: Number(d.retry_after_seconds ?? 0),
          };
        }
      }
    } catch (err) {
      logEvent("warn", "rate_limit.supabase_fallback", {
        error: err instanceof Error ? err.message : "unknown",
      });
    }
  }

  return checkRateLimit(key, limit, windowMs);
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return request.headers.get("x-real-ip") || "unknown";
}
