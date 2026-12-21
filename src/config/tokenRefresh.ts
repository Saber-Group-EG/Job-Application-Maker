import { tokenStorage } from "./api";

let refreshPromise: Promise<string | null> | null = null;

function extractTokens(data: any): {
  accessToken?: string;
  refreshToken?: string;
} {
  const body = data?.data || data;
  return {
    accessToken: body?.accessToken || data?.accessToken,
    refreshToken: body?.refreshToken || data?.refreshToken,
  };
}

// Single-flight token refresh: concurrent callers share the same request.
// Across tabs (which share the stored tokens) refreshes take turns through a
// Web Lock, and a tab that finds the token already renewed by another tab
// uses that one instead of signing out.
export async function refreshAccessToken(): Promise<string | null> {
  if (!tokenStorage.getRefreshToken()) return null;
  if (refreshPromise) return refreshPromise;

  const startedWith = tokenStorage.getRefreshToken();
  const run = async (): Promise<string | null> => {
    const refreshToken = tokenStorage.getRefreshToken();
    if (!refreshToken) return null;
    // Another tab renewed while this one waited for its turn.
    if (refreshToken !== startedWith && !isAccessTokenExpired(5000)) return tokenStorage.getAccessToken();
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/auth/refresh-token`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken }),
        }
      );

      if (!response.ok) {
        // Renewed by another tab in the meantime: not a dead session.
        if (tokenStorage.getRefreshToken() !== refreshToken && !isAccessTokenExpired(5000)) return tokenStorage.getAccessToken();
        // Refresh token was rejected (expired/invalid) — session is dead
        tokenStorage.clearTokens();
        return null;
      }

      const data = await response.json();
      const { accessToken, refreshToken: newRefreshToken } =
        extractTokens(data);

      if (!accessToken) return null;

      tokenStorage.setTokens(accessToken, newRefreshToken);
      return accessToken;
    } catch {
      // Network error — keep tokens, retry later
      return null;
    }
  };

  const locks = typeof navigator !== "undefined" ? (navigator as any).locks : undefined;
  refreshPromise = (locks?.request ? (locks.request("auth-token-refresh", run) as Promise<string | null>) : run()).finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
}

function decodeTokenPayload(token: string): Record<string, any> | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  try {
    let base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    base64 = base64.padEnd(
      base64.length + ((4 - (base64.length % 4)) % 4),
      "="
    );
    return JSON.parse(atob(base64));
  } catch {
    return null;
  }
}

// Returns the access token expiry timestamp (ms), or null if it's not a JWT
export function getAccessTokenExpiry(): number | null {
  const token = tokenStorage.getAccessToken();
  if (!token) return null;

  const payload = decodeTokenPayload(token);
  if (!payload || typeof payload.exp !== "number") return null;

  return payload.exp * 1000;
}

export function isAccessTokenExpired(marginMs = 0): boolean {
  const expiry = getAccessTokenExpiry();
  if (expiry === null) return false;
  return Date.now() + marginMs >= expiry;
}
