# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [0.9.0] - 2026-12-18

### Added

- CSRF `onDecision` analytics hook on `verify()` and `check()`, matching rate-limit and bot guards
- Public exports for `CsrfGuardResult` and `CsrfDecisionHook`

### Changed

- README and changelog aligned with the 0.7–0.9 public API (middleware, presets, adapters, hooks)

## [0.8.0] - 2026-11-09

### Added

- Miniflare / workerd CI job and `npm run test:miniflare` for Cloudflare KV adapter smoke + rate-limit integration

## [0.7.0] - 2026-11-09

### Added

- `multiTier()` helper and `onDecision` analytics hooks on rate limit / bot guards
- `presets.strict` / `presets.lenient`
- SvelteKit and Astro middleware helpers
- Cloudflare Rate Limiting binding adapter
- Algorithm cheat sheet, expanded troubleshooting, `security.txt`, GitHub issue/PR templates
- `examples/rate-limit-only` sample

### Changed

- Upstash `increment` uses REST pipeline (INCR + PEXPIRE) without Lua EVAL
- CSRF `ignorePaths` `/**` matching uses path-segment boundaries
- Bot fingerprint flags common crawler and CLI user-agents

## [0.6.0] - 2026-10-10

### Added

- `retryAfterSeconds(result)` helper for 429 handling
- Public export of `blockedResponse` for JSON 429/403 bodies

### Changed

- `npm run security:audit` audits production dependencies only (`--omit=dev`)

## [0.5.0] - 2026-07-21

### Added

- Token bucket rate-limit algorithm (`tokenBucket(capacity, refillRate)`) ([#5](https://github.com/jose-compu/edgeshield/issues/5))
- Leaky bucket rate-limit algorithm (`leakyBucket(capacity, drainRate)`) ([#5](https://github.com/jose-compu/edgeshield/issues/5))
- Rate string parser for `"1/s"`, `"10/m"`, and `"100/h"` formats

## [0.4.0] - 2026-05-22

### Added

- Bot challenge mode with default HTML renderer and custom `ChallengeRenderer` override ([#6](https://github.com/jose-compu/edgeshield/issues/6))
- Generic middleware helper at `edgeshield/middleware/generic` ([#4](https://github.com/jose-compu/edgeshield/issues/4))
- Composite presets: `apiShield`, `authShield`, `pageShield` ([#13](https://github.com/jose-compu/edgeshield/issues/13))
- Dedicated `edgeshield/presets` subpath export ([#20](https://github.com/jose-compu/edgeshield/issues/20))
- Bundle size CI check via `npm run size:check` ([#14](https://github.com/jose-compu/edgeshield/issues/14))
- Storage adapter cookbook in README ([#19](https://github.com/jose-compu/edgeshield/issues/19))
- GitHub Actions release workflow ([#18](https://github.com/jose-compu/edgeshield/issues/18))
- Deno KV storage adapter ([#2](https://github.com/jose-compu/edgeshield/issues/2))
- Shared storage adapter conformance suite ([#8](https://github.com/jose-compu/edgeshield/issues/8))
- Bun and Deno runtime CI jobs ([#11](https://github.com/jose-compu/edgeshield/issues/11))

## [0.3.0] - 2026-04-01

### Added

- CSRF protection (`double-submit` and `origin-check` modes)
- Hono middleware helper
- Vercel KV storage adapter
- Sloth VDF bot challenge headers for block mode

## [0.2.0] - 2026-03-01

### Added

- Bot detection module (`detect` and `block` modes)
- Header fingerprinting and user-agent rules
- Cloudflare KV storage adapter

## [0.1.0] - 2026-02-01

### Added

- Core rate limiting (sliding and fixed window)
- Multi-tier rate limit policies
- Memory and Upstash storage adapters
- Next.js middleware helper

[Unreleased]: https://github.com/jose-compu/edgeshield/compare/v0.9.0...HEAD
[0.9.0]: https://github.com/jose-compu/edgeshield/compare/v0.8.0...v0.9.0
[0.8.0]: https://github.com/jose-compu/edgeshield/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/jose-compu/edgeshield/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/jose-compu/edgeshield/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/jose-compu/edgeshield/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/jose-compu/edgeshield/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/jose-compu/edgeshield/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/jose-compu/edgeshield/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/jose-compu/edgeshield/releases/tag/v0.1.0
