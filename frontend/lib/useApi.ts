"use client";
import { useAuth } from "./useAuth";
import { useCallback, useRef } from "react";

/** A failed request. `body` is the server's JSON, so a caller can read a `code` as well as the message. */
export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly body: Record<string, unknown>) { super(message); }
}

/** fetch wrapper that attaches the Privy access token. The returned function never changes identity. */
export function useApi() {
  const { getAccessToken, login } = useAuth();
  const ref = useRef(getAccessToken);
  ref.current = getAccessToken;
  const loginRef = useRef(login);
  loginRef.current = login;
  return useCallback(async <T,>(path: string, init?: RequestInit): Promise<T> => {
    const call = (token: string) => fetch(path, {
      ...init,
      headers: { "content-type": "application/json", ...(init?.headers ?? {}), authorization: `Bearer ${token}` },
    });
    // No token means the session has ended (the refresh token ran out, or a wallet dropped). Ask the person to connect again
    // instead of sending "Bearer null" and showing them "Invalid token".
    const expired = () => { loginRef.current(); return new ApiError("Your session ended. Connect again to continue.", 401, {}); };
    const first = await ref.current();
    if (!first) throw expired();
    let res = await call(first);
    if (res.status === 401) {
      // The token may have lapsed between reading it and the server checking it. Read it again (the SDK refreshes it) and try once more.
      const next = await ref.current();
      if (!next) throw expired();
      res = await call(next);
      if (res.status === 401) throw expired();
    }
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      // No JSON message means our code never answered: the host (Cloudflare) refused or cut the request, for example a Worker over its CPU limit (503).
      const fallback = res.status >= 500 ? "Our server is busy right now. Try again in a moment." : `HTTP ${res.status}`;
      throw new ApiError((body as { error?: string }).error ?? fallback, res.status, body);
    }
    return res.json() as Promise<T>;
  }, []);
}
