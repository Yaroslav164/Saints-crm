import { describe, expect, it } from "vitest";
import { clientIp, rateLimit } from "@/lib/rate-limit";

describe("rateLimit", () => {
  it("lets requests through up to the limit", () => {
    for (let attempt = 0; attempt < 5; attempt++) {
      expect(rateLimit("up-to-limit", 5, 60_000, 1_000).ok).toBe(true);
    }
  });

  it("rejects past the limit and reports whole seconds until the window resets", () => {
    for (let attempt = 0; attempt < 5; attempt++) rateLimit("over-limit", 5, 60_000, 1_000);
    const denied = rateLimit("over-limit", 5, 60_000, 31_000);
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect(denied.retryAfterSeconds).toBe(30);
  });

  it("opens a fresh window once the old one has expired", () => {
    for (let attempt = 0; attempt < 5; attempt++) rateLimit("expired-window", 5, 60_000, 1_000);
    expect(rateLimit("expired-window", 5, 60_000, 61_000).ok).toBe(true);
  });

  it("counts keys independently", () => {
    for (let attempt = 0; attempt < 5; attempt++) rateLimit("busy-key", 5, 60_000, 1_000);
    expect(rateLimit("quiet-key", 5, 60_000, 1_000).ok).toBe(true);
  });
});

describe("clientIp", () => {
  it("takes the first address from X-Forwarded-For", () => {
    const request = new Request("http://localhost/api/auth/register", {
      headers: { "x-forwarded-for": "203.0.113.7, 10.0.0.1" },
    });
    expect(clientIp(request)).toBe("203.0.113.7");
  });

  it("falls back to a shared bucket when no proxy header is present", () => {
    expect(clientIp(new Request("http://localhost/api/auth/register"))).toBe("local");
  });
});