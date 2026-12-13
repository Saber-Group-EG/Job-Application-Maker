// services/authService.ts
import { tokenStorage } from "../config/api";
import { refreshAccessToken } from "../config/tokenRefresh";
import type {
  LoginRequest,
  RegisterRequest,
  User,
  AuthResponse,
  UserProfileResponse,
  ChangePasswordRequest,
  ForgotPasswordRequest,
  ResetPasswordRequest,
  Setup2FAResponse,
  Verify2FASetupRequest,
  Disable2FARequest,
  Verify2FALoginRequest,
  LoginResult,
} from "../types/auth";
import { ApiError } from "../types/auth";
import { describeError, rememberError } from "../lib/userErrors";

// ===== API Client (reusable, clean) =====
class ApiClient {
  private async request<T>(
    endpoint: string,
    options: RequestInit = {},
    requiresAuth: boolean = false
  ): Promise<T> {
    const url = `${import.meta.env.VITE_API_BASE_URL}${endpoint}`;
    
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };

    // Add auth header if required
    if (requiresAuth) {
      const token = tokenStorage.getAccessToken();
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
    }

    // Merge with any custom headers from options
    if (options.headers) {
      const customHeaders = options.headers as Record<string, string>;
      Object.assign(headers, customHeaders);
    }

    const config: RequestInit = {
      ...options,
      headers,
    };

    const fail = (raw: ApiError) => {
      // Keep the raw body on the error, but show the user a readable message.
      (raw as any).config = { method: options.method, url: endpoint };
      const userError = describeError(raw);
      raw.message = userError.message;
      (raw as any).__userError = userError;
      if (raw.statusCode !== 401) rememberError(userError);
      return raw;
    };
    // A proxy or crash page can answer with HTML instead of JSON.
    const readBody = (res: Response) => res.json().catch(() => null);

    let response: Response;
    let data: any;
    try {
      response = await fetch(url, config);
      data = await readBody(response);

      // Expired access token — refresh once and retry the request
      if (
        response.status === 401 &&
        requiresAuth &&
        !endpoint.includes("/auth/")
      ) {
        const newToken = await refreshAccessToken();
        if (newToken) {
          headers["Authorization"] = `Bearer ${newToken}`;
          response = await fetch(url, { ...config, headers });
          data = await readBody(response);
        }
      }
    } catch (error) {
      throw fail(new ApiError(error instanceof Error ? error.message : "Failed to fetch"));
    }

    if (!response.ok) {
      throw fail(
        new ApiError(
          data?.message || "An error occurred",
          response.status,
          data,
          data?.code,
          data?.featurePath
        )
      );
    }

    return data;
  }

  get<T>(endpoint: string, requiresAuth: boolean = true): Promise<T> {
    return this.request<T>(endpoint, { method: "GET" }, requiresAuth);
  }

  post<T>(endpoint: string, data?: any, requiresAuth: boolean = true): Promise<T> {
    return this.request<T>(
      endpoint,
      {
        method: "POST",
        body: data ? JSON.stringify(data) : undefined,
      },
      requiresAuth
    );
  }

  put<T>(endpoint: string, data?: any, requiresAuth: boolean = true): Promise<T> {
    return this.request<T>(
      endpoint,
      {
        method: "PUT",
        body: data ? JSON.stringify(data) : undefined,
      },
      requiresAuth
    );
  }

  delete<T>(endpoint: string, requiresAuth: boolean = true): Promise<T> {
    return this.request<T>(endpoint, { method: "DELETE" }, requiresAuth);
  }
}

// ===== Auth Service =====
class AuthService {
  private api = new ApiClient();

  private extractTokens(response: AuthResponse): { accessToken?: string; refreshToken?: string } {
    const accessToken = response.data?.accessToken || (response as any).accessToken;
    const refreshToken = response.data?.refreshToken || (response as any).refreshToken;
    
    if (!accessToken && !refreshToken) {
    }
    
    return { accessToken, refreshToken };
  }

  async login(credentials: LoginRequest): Promise<LoginResult> {
    try {
      const response = await this.api.post<any>("/auth/login", credentials, false);

      const body = response.data || response;
      const deepBody = body.data || body;

      if (deepBody.twoFactorRequired) {
        return { type: '2fa', tempToken: deepBody.tempToken, channel: deepBody.channel };
      }

      const { accessToken, refreshToken } = this.extractTokens(response);
      if (!accessToken) {
        return { type: '2fa', tempToken: deepBody.tempToken || body.tempToken || (response as any).tempToken };
      }

      tokenStorage.setTokens(accessToken, refreshToken);
      return { type: 'success', user: response.data?.user || response.user };
    } catch (error) {
      if (error instanceof ApiError) {
        const errBody = (error.data as any)?.data || error.data;
        const deepErr = (errBody as any)?.data || errBody;
        if (deepErr?.twoFactorRequired || deepErr?.tempToken) {
          return { type: '2fa', tempToken: deepErr.tempToken || (error.data as any).tempToken };
        }
      }
      throw error;
    }
  }

  async register(userData: RegisterRequest): Promise<User> {
    const response = await this.api.post<AuthResponse>("/auth/register", userData, false);
    const { accessToken, refreshToken } = this.extractTokens(response);
    
    tokenStorage.setTokens(accessToken, refreshToken);
    
    return response.data.user;
  }

  async getCurrentUser(): Promise<User> {
    const response = await this.api.get<UserProfileResponse>(
      "/auth/me?populate=roleId.permissions.permission",
      true
    );
    return response.data;
  }

  async refreshToken(): Promise<void> {
    const newToken = await refreshAccessToken();
    if (!newToken) {
      throw new ApiError("Token refresh failed", 401);
    }
  }

  async changePassword(passwords: ChangePasswordRequest): Promise<void> {
    await this.api.put("/auth/change-password", passwords, true);
  }

  async forgotPassword(data: ForgotPasswordRequest): Promise<void> {
    await this.api.post("/auth/forgot-password", data, false);
  }

  async resetPassword(data: ResetPasswordRequest): Promise<void> {
    await this.api.post("/auth/reset-password", data, false);
  }

  async setup2FA(): Promise<Setup2FAResponse> {
    return this.api.post<Setup2FAResponse>("/auth/2fa/setup", {}, true);
  }

  async verify2FASetup(data: Verify2FASetupRequest): Promise<void> {
    await this.api.post("/auth/2fa/verify-setup", data, true);
  }

  async disable2FA(data: Disable2FARequest): Promise<void> {
    await this.api.post("/auth/2fa/disable", data, true);
  }

  async verify2FALogin(data: Verify2FALoginRequest): Promise<User> {
    const response = await this.api.post<any>("/auth/2fa/verify-login", data, false);
    const { accessToken, refreshToken } = this.extractTokens(response);
    tokenStorage.setTokens(accessToken, refreshToken);
    return response.data?.user || response.user;
  }

  // ── WhatsApp (platform number) ──────────────────────────────
  async requestWhatsAppLoginCode(phone: string): Promise<void> {
    await this.api.post("/auth/whatsapp/request-code", { phone }, false);
  }

  async verifyWhatsAppLogin(phone: string, code: string): Promise<void> {
    const response = await this.api.post<any>("/auth/whatsapp/verify", { phone, code }, false);
    const { accessToken, refreshToken } = this.extractTokens(response);
    tokenStorage.setTokens(accessToken, refreshToken);
  }

  async forgotPasswordWhatsApp(phone: string): Promise<void> {
    await this.api.post("/auth/forgot-password/whatsapp", { phone }, false);
  }

  async resetPasswordWhatsApp(data: { phone: string; code: string; newPassword: string }): Promise<void> {
    await this.api.post("/auth/reset-password/whatsapp", data, false);
  }

  async sendPhoneCode(phone?: string): Promise<{ to: string; sent: boolean }> {
    const res = await this.api.post<any>("/auth/phone/send-code", phone ? { phone } : {}, true);
    return res.data;
  }

  async verifyPhone(code: string): Promise<User> {
    const res = await this.api.post<any>("/auth/phone/verify", { code }, true);
    return res.data;
  }

  // Unlinks the WhatsApp number: no more sign-in, reset or 2FA codes there.
  async disconnectPhone(): Promise<User> {
    const res = await this.api.delete<any>("/auth/phone", true);
    return res.data;
  }

  async setTwoFactorMethod(method: 'email' | 'whatsapp'): Promise<void> {
    await this.api.put("/auth/2fa/method", { method }, true);
  }

  logout(): void {
    tokenStorage.clearTokens();
  }
}

// ===== Singleton Export =====
export const authService = new AuthService();