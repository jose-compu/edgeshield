import { describe, expect, it, vi } from "vitest";
import { csrfGuard } from "../../src/csrf";

const SECRET = "super-secret-csrf-key-123";

describe("csrfGuard", () => {
  it("requires secure secret length", () => {
    expect(() => csrfGuard({ secret: "short" })).toThrow("at least 16");
  });

  it("generates token and validates double-submit flow", async () => {
    const guard = csrfGuard({
      secret: SECRET,
      mode: "double-submit",
      cookie: { name: "__csrf" }
    });
    const token = await guard.generate(new Request("https://example.com/form"));
    const request = new Request("https://example.com/form", {
      method: "POST",
      headers: {
        cookie: `__csrf=${token}`,
        "x-csrf-token": token
      }
    });
    const result = await guard.verify(request);
    expect(result.valid).toBe(true);
    expect(result.reason).toBe("valid");
  });

  it("detects missing and mismatch token", async () => {
    const guard = csrfGuard({
      secret: SECRET,
      mode: "double-submit",
      cookie: { name: "__csrf" }
    });
    const missing = await guard.verify(
      new Request("https://example.com/form", {
        method: "POST"
      })
    );
    expect(missing.valid).toBe(false);
    expect(missing.reason).toBe("missing_token");

    const mismatch = await guard.verify(
      new Request("https://example.com/form", {
        method: "POST",
        headers: {
          cookie: "__csrf=a.b.c.d",
          "x-csrf-token": "a.b.c.e"
        }
      })
    );
    expect(mismatch.valid).toBe(false);
    expect(mismatch.reason).toBe("mismatch");
  });

  it("detects expired token", async () => {
    const now = vi.spyOn(Date, "now");
    now.mockReturnValue(1_000);

    const guard = csrfGuard({
      secret: SECRET,
      mode: "double-submit",
      ttl: "1s",
      cookie: { name: "__csrf" }
    });
    const token = await guard.generate(new Request("https://example.com/form"));

    now.mockReturnValue(3_000);
    const result = await guard.verify(
      new Request("https://example.com/form", {
        method: "POST",
        headers: {
          cookie: `__csrf=${token}`,
          "x-csrf-token": token
        }
      })
    );
    expect(result.valid).toBe(false);
    expect(result.reason).toBe("expired");
  });

  it("validates origin-check mode", async () => {
    const guard = csrfGuard({
      secret: SECRET,
      mode: "origin-check"
    });
    const valid = await guard.verify(
      new Request("https://example.com/form", {
        method: "POST",
        headers: {
          host: "example.com",
          origin: "https://example.com"
        }
      })
    );
    expect(valid.valid).toBe(true);

    const invalid = await guard.verify(
      new Request("https://example.com/form", {
        method: "POST",
        headers: {
          host: "example.com",
          origin: "https://evil.com"
        }
      })
    );
    expect(invalid.valid).toBe(false);
    expect(invalid.reason).toBe("origin_mismatch");

    const malformed = await guard.verify(
      new Request("https://example.com/form", {
        method: "POST",
        headers: {
          host: "example.com",
          referer: "not-a-url"
        }
      })
    );
    expect(malformed.valid).toBe(false);
    expect(malformed.reason).toBe("origin_mismatch");
  });

  it("honors ignorePaths and safe methods", async () => {
    const guard = csrfGuard({
      secret: SECRET,
      ignorePaths: ["/api/webhooks/**"]
    });

    const ignored = await guard.verify(
      new Request("https://example.com/api/webhooks/stripe", { method: "POST" })
    );
    expect(ignored.valid).toBe(true);

    const safeMethod = await guard.verify(
      new Request("https://example.com/form", { method: "GET" })
    );
    expect(safeMethod.valid).toBe(true);
  });

  it("honors exact ignorePaths matches", async () => {
    const guard = csrfGuard({
      secret: SECRET,
      ignorePaths: ["/health"]
    });

    const ignored = await guard.verify(
      new Request("https://example.com/health", { method: "POST" })
    );
    expect(ignored.valid).toBe(true);
  });

  it("ignorePaths /** matches nested paths but not siblings", async () => {
    const guard = csrfGuard({
      secret: SECRET,
      ignorePaths: ["/hooks/**"]
    });

    const nested = await guard.verify(
      new Request("https://example.com/hooks/a/b", { method: "POST" })
    );
    expect(nested.valid).toBe(true);

    const prefixOnly = await guard.verify(
      new Request("https://example.com/hooks", { method: "POST" })
    );
    expect(prefixOnly.valid).toBe(true);

    const sibling = await guard.verify(
      new Request("https://example.com/hooks-extra", { method: "POST" })
    );
    expect(sibling.valid).toBe(false);

    const other = await guard.verify(
      new Request("https://example.com/api", { method: "POST" })
    );
    expect(other.valid).toBe(false);
  });

  it("ignorePaths supports multiple patterns", async () => {
    const guard = csrfGuard({
      secret: SECRET,
      ignorePaths: ["/health", "/ready", "/webhooks/**"]
    });

    await expect(
      guard.verify(new Request("https://example.com/ready", { method: "DELETE" }))
    ).resolves.toMatchObject({ valid: true });
    await expect(
      guard.verify(new Request("https://example.com/webhooks/x", { method: "PUT" }))
    ).resolves.toMatchObject({ valid: true });
    await expect(
      guard.verify(new Request("https://example.com/form", { method: "POST" }))
    ).resolves.toMatchObject({ valid: false });
  });

  it("returns success from check() for valid requests", async () => {
    const guard = csrfGuard({ secret: SECRET });
    const token = await guard.generate(new Request("https://example.com/form"));
    const allowed = await guard.check(
      new Request("https://example.com/form", {
        method: "POST",
        headers: {
          cookie: `__csrf=${token}`,
          "x-csrf-token": token
        }
      })
    );
    expect(allowed.success).toBe(true);
    expect(allowed.reason).toBe("valid");
  });

  it("rejects origin-check requests without host header", async () => {
    const guard = csrfGuard({
      secret: SECRET,
      mode: "origin-check"
    });
    const result = await guard.verify(
      new Request("https://example.com/form", {
        method: "POST"
      })
    );
    expect(result.valid).toBe(false);
    expect(result.reason).toBe("origin_mismatch");
  });

  it("rejects origin-check requests with mismatched referer", async () => {
    const guard = csrfGuard({
      secret: SECRET,
      mode: "origin-check"
    });
    const result = await guard.verify(
      new Request("https://example.com/form", {
        method: "POST",
        headers: {
          host: "example.com",
          referer: "https://evil.com/form"
        }
      })
    );
    expect(result.valid).toBe(false);
    expect(result.reason).toBe("origin_mismatch");
  });

  it("invokes onDecision for verify() and check()", async () => {
    const events: string[] = [];
    const guard = csrfGuard({
      secret: SECRET,
      onDecision: ({ result }) => {
        events.push(`${result.success}:${result.reason}`);
      }
    });

    await guard.verify(new Request("https://example.com/form", { method: "GET" }));
    await guard.check(new Request("https://example.com/form", { method: "POST" }));
    expect(events).toEqual(["true:valid", "false:missing_token"]);
  });

  it("check() returns middleware-compatible result", async () => {
    const guard = csrfGuard({ secret: SECRET });
    const blocked = await guard.check(
      new Request("https://example.com/form", {
        method: "POST"
      })
    );
    expect(blocked.success).toBe(false);
    expect(blocked.status).toBe(403);

    const token = await guard.generate(new Request("https://example.com/form"));
    const cookie = guard.buildCookie(token);
    expect(cookie).toContain("__csrf=");
  });
});
