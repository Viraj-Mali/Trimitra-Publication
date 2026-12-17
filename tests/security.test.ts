import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { verifySameOrigin } from "@/lib/security/csrf";
import { checkRateLimit } from "@/lib/security/rate-limit";
import {
  isSafeHttpOrRelativeUrl,
  isSafeHttpUrl,
  sanitizePlainText,
  sanitizeStorageFilename,
} from "@/lib/security/sanitize";

describe("Security Helpers", () => {
  it("strips HTML tags and control characters", () => {
    expect(sanitizePlainText('<script>alert("xss")</script>Hello')).toBe(
      'alert("xss")Hello'
    );
  });

  it("blocks dangerous schemes, control chars, backslashes, and protocol-relative URLs", () => {
    expect(isSafeHttpOrRelativeUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpOrRelativeUrl("data:text/html,<script>alert(1)</script>")).toBe(
      false
    );
    expect(isSafeHttpOrRelativeUrl("vbscript:msgbox(1)")).toBe(false);
    expect(isSafeHttpOrRelativeUrl("//evil.example.com")).toBe(false);
    expect(isSafeHttpOrRelativeUrl("/\\evil.example.com")).toBe(false);
    expect(isSafeHttpOrRelativeUrl("javascript\n:alert(1)")).toBe(false);
    expect(isSafeHttpOrRelativeUrl("https://trimitrapublication.in/books")).toBe(
      true
    );
    expect(isSafeHttpOrRelativeUrl("http://localhost:3000/books")).toBe(true);
    expect(isSafeHttpOrRelativeUrl("/books/samhita")).toBe(true);
    expect(isSafeHttpOrRelativeUrl("/images/books/padartha-vigyan.jpg")).toBe(true);

    // External-only http(s) helper must also reject relative paths
    expect(isSafeHttpUrl("https://track.shiprocket.in/123")).toBe(true);
    expect(isSafeHttpUrl("http://courier.example.com/track")).toBe(true);
    expect(isSafeHttpUrl("/relative/path")).toBe(false);
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("data:text/html,xss")).toBe(false);
    expect(isSafeHttpUrl("vbscript:msgbox(1)")).toBe(false);
    expect(isSafeHttpUrl("//evil.example.com")).toBe(false);
  });

  it("sanitizes uploaded storage filenames against path traversal", () => {
    expect(sanitizeStorageFilename("../../etc/passwd.pdf")).toBe(
      "....etcpasswd.pdf"
    );
  });

  it("enforces sliding-window rate limits", () => {
    const key = `test-rl-${Date.now()}`;
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(true);
    const blocked = checkRateLimit(key, 2, 10_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });

  it("validates same-origin headers on mutating requests", () => {
    const sameReq = new NextRequest("https://trimitra.in/api/contact", {
      method: "POST",
      headers: {
        origin: "https://trimitra.in",
        host: "trimitra.in",
      },
    });
    expect(verifySameOrigin(sameReq)).toBe(true);

    const crossReq = new NextRequest("https://trimitra.in/api/contact", {
      method: "POST",
      headers: {
        origin: "https://attacker.example",
        host: "trimitra.in",
      },
    });
    expect(verifySameOrigin(crossReq)).toBe(false);
  });
});
