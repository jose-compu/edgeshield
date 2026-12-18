# EdgeShield

![EdgeShield logo](./assets/logo.svg)

[![npm version](https://img.shields.io/npm/v/edgeshield.svg)](https://www.npmjs.com/package/edgeshield)
[![Docs](https://img.shields.io/badge/docs-GitHub%20Pages-0ea5d9.svg)](https://jose-compu.github.io/edgeshield/)
[![CI](https://github.com/jose-compu/edgeshield/actions/workflows/ci.yml/badge.svg)](https://github.com/jose-compu/edgeshield/actions/workflows/ci.yml)
[![Coverage](https://img.shields.io/badge/coverage-97%25-brightgreen)](https://github.com/jose-compu/edgeshield)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6.svg)](https://www.typescriptlang.org/)

Edge-native security toolkit for modern TypeScript runtimes.

Current release scope: `v0.9.0` adds CSRF `onDecision` analytics hooks and completes the pre-1.0 public API surface.

**Documentation:** [jose-compu.github.io/edgeshield](https://jose-compu.github.io/edgeshield/) (source on the [`docs`](https://github.com/jose-compu/edgeshield/tree/docs/docs) branch)

## Install

```bash
npm install edgeshield
```

## Quick Start

```ts
import { rateLimit, slidingWindow, blockedResponse } from "edgeshield/ratelimit";
import { memory } from "edgeshield/storage/memory";

const limiter = rateLimit({
  storage: memory(),
  algorithm: slidingWindow(100, "15m")
});

const result = await limiter.check(request);
if (!result.success) {
  return blockedResponse(429, "rate_limited", result.headers);
}
```

## Rate Limit Algorithms

```ts
import {
  rateLimit,
  slidingWindow,
  fixedWindow,
  tokenBucket,
  leakyBucket
} from "edgeshield/ratelimit";
import { memory } from "edgeshield/storage/memory";

const storage = memory();

// Window counters — duration strings: "10s" | "5m" | "1h" | "1d"
rateLimit({ storage, algorithm: slidingWindow(100, "15m") });
rateLimit({ storage, algorithm: fixedWindow(1000, "1h") });

// Bucket algorithms — rate strings: "1/s" | "10/m" | "100/h"
rateLimit({ storage, algorithm: tokenBucket(10, "1/s") });
rateLimit({ storage, algorithm: leakyBucket(50, "10/m") });
```

| Algorithm | Signature | Best for |
|---|---|---|
| `slidingWindow` | `(limit, window)` | Smooth burst control over a rolling window |
| `fixedWindow` | `(limit, window)` | Simple counters with lower storage cost |
| `tokenBucket` | `(capacity, refillRate)` | Sustained rate with short bursts up to capacity |
| `leakyBucket` | `(capacity, drainRate)` | Smooth outbound pacing; rejects when the queue is full |

## Bot Guard (v0.2.0)

```ts
import { botGuard } from "edgeshield/bot";

const guard = botGuard({
  mode: "block",
  threshold: 60,
  rules: {
    allow: [/googlebot/i, /bingbot/i],
    block: [/curl/i, /python-requests/i, /scrapy/i]
  }
});

const bot = await guard.check(request);
if (!bot.success) {
  return new Response("Forbidden", { status: 403, headers: bot.headers });
}
```

## Sloth VDF Challenge

```ts
import { botGuard, VDF } from "edgeshield/bot";

const guard = botGuard({
  mode: "block",
  threshold: 40,
  vdf: { enabled: true, steps: 20, maxAgeMs: 300000 }
});

const first = await guard.check(request);
if (first.reason === "vdf_challenge_required") {
  const challenge = first.headers.get("x-edgeshield-vdf-challenge");
  const steps = Number(first.headers.get("x-edgeshield-vdf-steps"));
  const challengeHex = challenge?.split(".")[0] ?? "";
  const proof = await VDF.compute(challengeHex, steps);
  // Send challenge + proof headers in the next request:
  // x-edgeshield-vdf-challenge: <challenge>
  // x-edgeshield-vdf-solution: <proof>
}
```

## Bot Challenge Mode

Use `mode: "challenge"` for browser traffic. Suspicious clients receive a self-contained HTML page that runs the Sloth VDF check client-side and retries automatically.

```ts
import { botGuard } from "edgeshield/bot";
import { memory } from "edgeshield/storage/memory";

const guard = botGuard({
  mode: "challenge",
  threshold: 60,
  storage: memory(), // optional: one-time solution anti-replay
  vdf: { steps: 20, maxAgeMs: 300_000 },
  challenge: {
    renderer: (context) => `<html>...</html>` // optional custom HTML override
  }
});

const result = await guard.check(request);
if (!result.success && result.body) {
  return new Response(result.body, {
    status: 403,
    headers: result.headers
  });
}
```

Next.js and Hono middleware return the HTML challenge page automatically when `body` is present on the guard result.

Sloth VDF core is adapted from [dignity.js](https://github.com/jose-compu/dignity.js) (Apache-2.0).

## Cloudflare KV Adapter

```ts
import { cloudflareKV } from "edgeshield/storage/cloudflare-kv";
import { rateLimit, slidingWindow } from "edgeshield/ratelimit";

const storage = cloudflareKV({ binding: env.EDGE_KV, prefix: "edgeshield" });
const limiter = rateLimit({
  storage,
  algorithm: slidingWindow(100, "15m")
});
```

## CSRF Guard (v0.3.0)

```ts
import { csrfGuard } from "edgeshield/csrf";

const csrf = csrfGuard({
  mode: "double-submit",
  secret: process.env.CSRF_SECRET!,
  ttl: "1h",
  ignorePaths: ["/api/webhooks/**"],
  onDecision: ({ result }) => {
    // analytics: result.success, result.reason
  }
});

const token = await csrf.generate(request);
const cookie = csrf.buildCookie(token);

const verify = await csrf.verify(request);
if (!verify.valid) {
  return new Response("Forbidden", { status: 403 });
}

const check = await csrf.check(request);
if (!check.success) {
  return new Response("Forbidden", { status: check.status, headers: check.headers });
}
```

## Vercel KV Adapter

```ts
import { vercelKV } from "edgeshield/storage/vercel-kv";

const storage = vercelKV({
  client: kv,
  prefix: "edgeshield"
});
```

## Deno KV Adapter

```ts
import { denoKV } from "edgeshield/storage/deno-kv";

const kv = await Deno.openKv();
const storage = denoKV({ kv, prefix: "edgeshield" });
```

Requires Deno 1.32+ or Deno Deploy with the `Deno.openKv()` API available.

## Cloudflare Rate Limiting Adapter

```ts
import { cloudflareRateLimit } from "edgeshield/storage/cloudflare-rate-limit";
import { rateLimit, slidingWindow } from "edgeshield/ratelimit";

const storage = cloudflareRateLimit(env.EDGE_RATE_LIMITER, {
  limit: 100,
  windowMs: 60_000
});
const limiter = rateLimit({
  storage,
  algorithm: slidingWindow(100, "1m")
});
```

## SvelteKit And Astro Middleware

```ts
import { createSvelteKitHandle } from "edgeshield/middleware/sveltekit";
import { createAstroMiddleware } from "edgeshield/middleware/astro";

export const handle = createSvelteKitHandle(
  rateLimit({ storage, algorithm: slidingWindow(100, "15m") })
);

export const onRequest = createAstroMiddleware(
  rateLimit({ storage, algorithm: slidingWindow(100, "15m") })
);
```

## Hono Middleware

```ts
import { Hono } from "hono";
import { edgeshield } from "edgeshield/middleware/hono";
import { rateLimit, slidingWindow } from "edgeshield/ratelimit";
import { botGuard } from "edgeshield/bot";

const app = new Hono();

app.use(
  "/api/*",
  edgeshield(
    rateLimit({ storage, algorithm: slidingWindow(100, "15m") }),
    botGuard({ mode: "block", threshold: 60 })
  )
);
```

## Generic Middleware

Works with any framework that uses Web Standard `Request` / `Response`:

```ts
import { shield } from "edgeshield/middleware/generic";
import { rateLimit, slidingWindow } from "edgeshield/ratelimit";
import { botGuard } from "edgeshield/bot";

const protect = shield(
  rateLimit({ storage, algorithm: slidingWindow(100, "15m") }),
  botGuard({ mode: "block", threshold: 60 })
);

const blocked = await protect(request);
if (blocked) return blocked;
```

## Presets

```ts
import { presets } from "edgeshield/presets";
import { memory } from "edgeshield/storage/memory";

const storage = memory();

// Rate-limit-only presets
const apiLimiter = presets.api({ storage, limit: 100, window: "15m" });
const authLimiter = presets.auth({ storage });
const pageLimiter = presets.page({ storage });
const strictLimiter = presets.strict({ storage }); // 20 / 15m
const lenientLimiter = presets.lenient({ storage }); // 1000 / 1m

// Composite shields (rate limit + bot + optional CSRF)
const apiShield = presets.apiShield({
  storage,
  csrfSecret: process.env.CSRF_SECRET
});
const authShield = presets.authShield({
  storage,
  csrfSecret: process.env.CSRF_SECRET!
});
const pageShield = presets.pageShield({ storage });
```

## Custom Storage Adapter

Every adapter implements four methods against the shared contract:

```ts
import type { StorageAdapter } from "edgeshield";

export function createMyAdapter(client: MyKVClient): StorageAdapter {
  return {
    get: (key) => client.get(key),
    set: (key, value, ttlMs) => client.set(key, value, { px: ttlMs }),
    increment: async (key, ttlMs) => {
      const next = await client.incr(key);
      await client.pexpire(key, ttlMs);
      return next;
    },
    delete: (key) => client.del(key)
  };
}
```

Contract notes:

- Keys are namespaced by guards via `prefix` (for example `edgeshield:api:<identifier>`).
- `increment` must return the new counter value and honour TTL on first write.
- `set` TTL is in milliseconds; expired keys should behave as missing on `get`.
- Rate limiting fail-opens by default when storage throws (`failOpen: true`).

Reference implementations: `edgeshield/storage/memory`, `upstash`, `cloudflare-kv`, `cloudflare-rate-limit`, `vercel-kv`, `deno-kv`.

All adapters run through a shared conformance suite in CI (`test/storage/adapterConformance.test.ts`).

## Supported Runtimes

| Runtime | CI job | Notes |
|---|---|---|
| Node.js 20/22 | `test` | lint, typecheck, coverage, build, size check |
| Bun | `bun` | `bun run test` against source |
| Deno 2.x | `deno` | smoke tests against built `dist/` output |
| Miniflare / workerd | `miniflare` | Cloudflare KV adapter + rate-limit against real KV |

Local commands:

```bash
npm run test:bun
npm run build && npm run test:deno
npm run test:miniflare
```

## Algorithm cheat sheet

| Algorithm | Constructor | Best for | Notes |
|---|---|---|---|
| Sliding window | `slidingWindow(limit, window)` | API quotas with smooth edges | Counts events in a rolling window (`windowMs`). |
| Fixed window | `fixedWindow(limit, window)` | Simple counters, cheap storage | Resets on window boundaries; can burst at edges. |
| Token bucket | `tokenBucket(capacity, refillRate)` | Sustained rate + short bursts | `refillRate` is a rate string (`"10/s"`, `"100/m"`, …). |
| Leaky bucket | `leakyBucket(capacity, drainRate)` | Smoothing bursty traffic | Queue drains at `drainRate`; overflow rejects. |

Multi-tier policies (burst + sustained): use `multiTier(...)` so the first failing tier short-circuits:

```ts
import { rateLimit, multiTier, slidingWindow, memory } from "edgeshield";

const limiter = rateLimit({
  storage: memory(),
  tiers: multiTier(
    { name: "burst", algorithm: slidingWindow(10, "1s") },
    { name: "sustained", algorithm: slidingWindow(1000, "1h") }
  ),
  onDecision: ({ result }) => {
    // analytics: result.success, result.reason, result.meta.tier
  }
});
```

## Troubleshooting

### Storage adapters

- **Counters reset between requests:** `memory()` is per-isolate / per-process. Use Upstash, Cloudflare KV, Vercel KV, or Deno KV when instances do not share RAM.
- **Cold starts / multiple isolates:** in-process counters do not converge. Prefer durable storage for production limits.
- **Upstash / Redis errors:** ensure `increment` is atomic and TTL is set on first write. Fail-open (`failOpen: true`, default) allows traffic when storage throws; set `failOpen: false` to deny on errors.
- **KV eventual consistency:** Cloudflare/Vercel KV may lag across regions; limits are best-effort, not perfect global locks.

### Clock skew

- Window and bucket algorithms use the **runtime wall clock** (`Date.now()`).
- Large skew between edge regions can shorten or lengthen effective windows.
- Keep NTP healthy on self-hosted runtimes; on managed edge, prefer shorter windows and multi-tier limits rather than relying on perfect time sync.
- Token/leaky bucket refill math is time-based: a client jumping clocks forward can gain tokens; pair with identity binding and bot checks for abuse-sensitive routes.

### CSRF `ignorePaths`

- Exact paths: `"/health"` matches only that pathname.
- Prefix globs: `"/webhooks/**"` matches `/webhooks` and `/webhooks/...`, not `/webhooks-extra`.

## Features (current)

- Sliding window, fixed window, token bucket, and leaky bucket algorithms
- Multi-tier rate limiting (`multiTier` + `onDecision` analytics hooks)
- Bot detection (`detect`, `block`, and `challenge` modes) with crawler/CLI UA signals
- Sloth VDF challenge support for suspicious bot traffic
- CSRF protection (`double-submit` and `origin-check`) with `onDecision` analytics hooks
- Memory, Upstash (pipeline INCR+PEXPIRE), Cloudflare KV / Rate Limit binding, Vercel KV, Deno KV
- Next.js, Hono, SvelteKit, Astro, and generic middleware helpers
- Configuration presets (`api` / `auth` / `page` / `strict` / `lenient`) and composite shields
- Bundle size budget enforced in CI (`npm run size:check`)
- TypeScript-first API
- `retryAfterSeconds(result)` and `blockedResponse()` for 429 handling

## Comparison

Note: the table reflects the full product vision across roadmap versions.

| Feature | edgeshield | @upstash/ratelimit | rate-limiter-flexible | express-rate-limit |
|---|---|---|---|---|
| Edge-native (no Node APIs) | Yes | Yes | No | No |
| Storage-agnostic | Yes | Upstash only | Redis/Mongo/Postgres | Memory/Redis |
| Rate limiting | Yes (`v0.1.0`) | Yes | Yes | Yes |
| Bot detection | Yes (`v0.2.0`) | No | No | No |
| CSRF protection | Yes (`v0.3.0`) | No | No | No |
| Tree-shakeable subpaths | Yes | No | No | No |
| Zero dependencies | Yes | Needs @upstash/redis | 0 deps (core) | 0 deps |
| Bundle size target | < 4 KB (core ratelimit subpath, enforced in CI) | ~8 KB | ~15 KB | ~5 KB |

## Roadmap

- `v0.1.0` — Core rate limiting + memory + upstash adapters + Next.js middleware
- `v0.2.0` — Bot detection module + Cloudflare KV adapter
- `v0.3.0` — CSRF module + Hono middleware + Vercel KV adapter
- `v0.4.0` — Challenge mode, generic middleware, presets, Deno KV adapter, conformance suite, multi-runtime CI
- `v0.5.0` — Token bucket and leaky bucket algorithms
- `v0.6.0` — `retryAfterSeconds` and public `blockedResponse`
- `v0.7.0` — `multiTier`, analytics hooks, presets, SvelteKit/Astro middleware, Cloudflare Rate Limiting adapter
- `v0.8.0` — Miniflare / workerd CI for the Cloudflare KV adapter
- `v0.9.0` — CSRF `onDecision` hooks and pre-1.0 API/docs alignment
- `v1.0.0` — Stable API, full docs site, all adapters battle-tested

## Build And Test

```bash
npm run build
npm run size:check
npm run test:coverage
npm run security:audit
```

## Publish

Tag a release to trigger the GitHub Actions publish workflow (requires `NPM_TOKEN` secret):

```bash
npm run lint
npm run typecheck
npm run test:coverage
npm run build
npm run size:check
npm version minor
git push --follow-tags
```

Manual publish:

```bash
npm run prepublishOnly
npm publish --access public
```

## Community

- [Contributing Guidelines](./CONTRIBUTING.md) — how to set up the dev environment and submit PRs
- [Code of Conduct](./CODE_OF_CONDUCT.md) — our community standards
- [Security Policy](./SECURITY.md) — how to report vulnerabilities
- [Good First Issues](https://github.com/jose-compu/edgeshield/issues?q=is%3Aopen+is%3Aissue+label%3A%22good+first+issue%22) — starter tasks for new contributors

## Adopters

Using EdgeShield in production? We'd love to hear from you! To add your project to this list, open a PR adding a row to the table below:

| Project | URL | Use case |
|---------|-----|----------|
| <!-- Add your project here --> | | |

See [CONTRIBUTING.md](./CONTRIBUTING.md) for guidelines on how to submit your entry.

## Good First Issues

New to EdgeShield? We welcome first-time contributors! A good first contribution here usually involves:

- **Tests**: Adding unit test coverage for edge cases (Vitest)
- **Documentation**: Improving README, inline comments, or JSDoc annotations
- **Examples**: Creating small runnable demo apps under `examples/`

Browse all [good first issues](https://github.com/jose-compu/edgeshield/issues?q=is%3Aopen+is%3Aissue+label%3A%22good+first+issue%22) to find something to work on.

See [CONTRIBUTING.md](./CONTRIBUTING.md) for contribution guidelines.
