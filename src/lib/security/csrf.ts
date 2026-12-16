import { NextRequest } from "next/server";

function getExpectedHosts(request: NextRequest): Set<string> {
  const hosts = new Set<string>();
  const host = request.headers.get("host");
  const fwdHost = request.headers.get("x-forwarded-host");
  if (host) hosts.add(host.toLowerCase());
  if (fwdHost) {
    for (const part of fwdHost.split(",")) {
      const trimmed = part.trim().toLowerCase();
      if (trimmed) hosts.add(trimmed);
    }
  }
  return hosts;
}

/**
 * Verifies Origin / Referer alignment with Host / X-Forwarded-Host on
 * state-changing browser API requests as a strict CSRF defense alongside SameSite=Lax cookies.
 */
export function verifySameOrigin(request: NextRequest): boolean {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return true;
  }

  const expectedHosts = getExpectedHosts(request);
  if (expectedHosts.size === 0) return false;

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      return expectedHosts.has(originHost);
    } catch {
      return false;
    }
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      const refererHost = new URL(referer).host.toLowerCase();
      return expectedHosts.has(refererHost);
    } catch {
      return false;
    }
  }

  // Reject state-changing cookie-authenticated requests lacking both Origin and Referer
  return false;
}
