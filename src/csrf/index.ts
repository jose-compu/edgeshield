import { parseDuration } from "../core/time";
import type { DurationString } from "../core/types";
import {
  buildCsrfCookie,
  generateDoubleSubmitToken,
  type CsrfCookieOptions,
  verifyDoubleSubmitToken
} from "./double-submit";
import { verifyOrigin } from "./origin-check";

export type CsrfMode = "double-submit" | "origin-check";
export type CsrfReason = "missing_token" | "expired" | "mismatch" | "origin_mismatch" | "valid";

export interface CsrfGuardResult {
  success: boolean;
  status: 200 | 403;
  reason: CsrfReason;
  headers: Headers;
}

export type CsrfDecisionHook = (event: {
  request: Request;
  result: CsrfGuardResult;
}) => void | Promise<void>;

export interface CsrfGuardConfig {
  mode?: CsrfMode;
  secret: string;
  ttl?: DurationString;
  cookie?: CsrfCookieOptions;
  ignorePaths?: string[];
  /** Optional analytics hook invoked after every CSRF decision. */
  onDecision?: CsrfDecisionHook;
}

export interface CsrfVerifyResult {
  valid: boolean;
  reason: CsrfReason;
}

function methodNeedsCsrf(method: string): boolean {
  return ["POST", "PUT", "PATCH", "DELETE"].includes(method.toUpperCase());
}

function pathIgnored(pathname: string, patterns: string[]): boolean {
  return patterns.some((pattern) => {
    if (pattern.endsWith("/**")) {
      const prefix = pattern.slice(0, -3);
      return pathname === prefix || pathname.startsWith(`${prefix}/`);
    }
    return pathname === pattern;
  });
}

export function csrfGuard(config: CsrfGuardConfig) {
  if (!config.secret || config.secret.length < 16) {
    throw new Error("csrfGuard secret must be at least 16 characters");
  }
  const mode = config.mode ?? "double-submit";
  const ttlMs = parseDuration(config.ttl ?? "1h");
  const cookie: CsrfCookieOptions = {
    name: config.cookie?.name ?? "__csrf",
    sameSite: config.cookie?.sameSite ?? "strict",
    secure: config.cookie?.secure ?? true,
    httpOnly: config.cookie?.httpOnly ?? true,
    path: config.cookie?.path ?? "/"
  };
  const ignorePaths = config.ignorePaths ?? [];

  const toGuardResult = (verify: CsrfVerifyResult): CsrfGuardResult => {
    const headers = new Headers();
    if (!verify.valid) {
      return { success: false, status: 403, reason: verify.reason, headers };
    }
    return { success: true, status: 200, reason: "valid", headers };
  };

  const emit = async (request: Request, result: CsrfGuardResult): Promise<void> => {
    if (config.onDecision) {
      await config.onDecision({ request, result });
    }
  };

  const verifyRequest = async (request: Request): Promise<CsrfVerifyResult> => {
    const url = new URL(request.url);
    if (!methodNeedsCsrf(request.method) || pathIgnored(url.pathname, ignorePaths)) {
      return { valid: true, reason: "valid" };
    }
    if (mode === "origin-check") {
      const reason = verifyOrigin(request);
      return { valid: reason === "valid", reason };
    }
    const reason = await verifyDoubleSubmitToken(request, config.secret, cookie.name);
    return { valid: reason === "valid", reason };
  };

  return {
    async generate(request: Request): Promise<string> {
      void request;
      return generateDoubleSubmitToken(config.secret, ttlMs);
    },
    async verify(request: Request): Promise<CsrfVerifyResult> {
      const verify = await verifyRequest(request);
      await emit(request, toGuardResult(verify));
      return verify;
    },
    async check(request: Request): Promise<CsrfGuardResult> {
      const result = toGuardResult(await verifyRequest(request));
      await emit(request, result);
      return result;
    },
    buildCookie(token: string): string {
      return buildCsrfCookie(token, cookie, ttlMs);
    }
  };
}

export { verifyOrigin };
