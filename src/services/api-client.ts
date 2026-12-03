import { Platform } from 'react-native';

import { getApiConfig } from '@/config/api';
import {
  ApiError,
  buildApiErrorFromProblem,
  buildNetworkApiError,
} from '@/services/api-error';
import { tokenStorage } from '@/services/token-storage';
import type {
  AuthTokenResponseDto,
  ProblemDetails,
  RefreshTokenRequest,
} from '@/types/api';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiRequestOptions {
  method?: HttpMethod;
  body?: unknown;
  query?: Record<string, string | number | boolean | null | undefined>;
  headers?: Record<string, string>;
  /**
   * When false, Authorization header is omitted and 401 never triggers refresh.
   * Defaults to true so authenticated sessions transparently authorize endpoints.
   */
  attachAuth?: boolean;
  /**
   * When false, a 401 response will NOT attempt token refresh (used by login/refresh/etc.).
   */
  allowRefresh?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface RequestInterceptorContext {
  url: string;
  method: HttpMethod;
  headers: Record<string, string>;
}

export type RequestInterceptor = (
  ctx: RequestInterceptorContext
) => Promise<void> | void;

export type SessionExpiredListener = () => void;
export type TokensRefreshedListener = (response: AuthTokenResponseDto) => void;

const AUTH_NO_REFRESH_PATHS = new Set<string>([
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/verify-email',
  '/api/auth/resend-verification',
  '/api/auth/refresh',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
]);

function buildUrl(
  baseUrl: string,
  path: string,
  query?: Record<string, string | number | boolean | null | undefined>
): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${baseUrl}${normalizedPath}`);

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null) {
        continue;
      }
      const stringValue = String(value).trim();
      if (stringValue.length === 0) {
        continue;
      }
      url.searchParams.set(key, stringValue);
    }
  }

  return url.toString();
}

function parseJsonSafe(rawText: string): unknown {
  if (!rawText || rawText.trim().length === 0) {
    return null;
  }

  try {
    return JSON.parse(rawText);
  } catch {
    return null;
  }
}

function getDeviceLabel(): string {
  return Platform.OS === 'ios'
    ? 'Vefalaş iOS'
    : Platform.OS === 'android'
    ? 'Vefalaş Android'
    : 'Vefalaş Web';
}

interface HttpTransportResponse {
  status: number;
  ok: boolean;
  text(): Promise<string>;
}

/**
 * Sends multipart FormData requests through React Native's native XMLHttpRequest
 * transport on iOS/Android so `{ uri, name, type }` file parts stream cleanly
 * without relying on Expo SDK 58's `expo/fetch` FormData serializer or
 * `EXPO_PUBLIC_USE_RN_FETCH`.
 */
function sendMultipartViaXhr(params: {
  url: string;
  method: HttpMethod;
  headers: Record<string, string>;
  body: FormData;
  timeoutMs: number;
  signal?: AbortSignal;
}): Promise<HttpTransportResponse> {
  return new Promise<HttpTransportResponse>((resolve, reject) => {
    const { url, method, headers, body, timeoutMs, signal } = params;

    if (signal?.aborted) {
      reject(buildNetworkApiError(new Error('Request aborted'), false));
      return;
    }

    const xhr = new XMLHttpRequest();
    let settled = false;
    let timedOut = false;

    const cleanup = () => {
      clearTimeout(timeoutId);
      if (signal) {
        signal.removeEventListener('abort', onExternalAbort);
      }
    };

    const settleResolve = (result: HttpTransportResponse) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };

    const settleReject = (error: unknown, isTimeout: boolean) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(buildNetworkApiError(error, isTimeout));
    };

    const onExternalAbort = () => {
      try {
        xhr.abort();
      } catch {
        // Ignore underlying XHR abort errors.
      }
      settleReject(new Error('Request aborted'), false);
    };

    const timeoutId = setTimeout(() => {
      timedOut = true;
      try {
        xhr.abort();
      } catch {
        // Ignore underlying XHR abort errors on timeout.
      }
      settleReject(new Error('Request timed out'), true);
    }, timeoutMs);

    if (signal) {
      signal.addEventListener('abort', onExternalAbort, { once: true });
    }

    xhr.onload = () => {
      if (xhr.status === 0) {
        settleReject(new Error(xhr.statusText || 'Network request failed'), timedOut);
        return;
      }

      const rawText = typeof xhr.responseText === 'string' ? xhr.responseText : '';
      settleResolve({
        status: xhr.status,
        ok: xhr.status >= 200 && xhr.status < 300,
        text: async () => rawText,
      });
    };

    xhr.onerror = () => {
      settleReject(new Error(xhr.statusText || 'Network request failed'), timedOut);
    };

    xhr.ontimeout = () => {
      timedOut = true;
      settleReject(new Error('Request timed out'), true);
    };

    xhr.onabort = () => {
      settleReject(
        new Error(timedOut ? 'Request timed out' : 'Request aborted'),
        timedOut
      );
    };

    try {
      xhr.open(method, url, true);
      xhr.timeout = timeoutMs;
      for (const [key, value] of Object.entries(headers)) {
        // Omit manual Content-Type so native XHR generates the multipart boundary.
        if (key.toLowerCase() === 'content-type') {
          continue;
        }
        xhr.setRequestHeader(key, value);
      }
      xhr.send(body);
    } catch (error) {
      settleReject(error, timedOut);
    }
  });
}

export class ApiClient {
  private readonly requestInterceptors: RequestInterceptor[] = [];
  private readonly sessionExpiredListeners = new Set<SessionExpiredListener>();
  private readonly tokensRefreshedListeners = new Set<TokensRefreshedListener>();
  private activeRefreshPromise: Promise<string | null> | null = null;

  public addRequestInterceptor(interceptor: RequestInterceptor): () => void {
    this.requestInterceptors.push(interceptor);
    return () => {
      const idx = this.requestInterceptors.indexOf(interceptor);
      if (idx >= 0) {
        this.requestInterceptors.splice(idx, 1);
      }
    };
  }

  public onSessionExpired(listener: SessionExpiredListener): () => void {
    this.sessionExpiredListeners.add(listener);
    return () => {
      this.sessionExpiredListeners.delete(listener);
    };
  }

  public onTokensRefreshed(listener: TokensRefreshedListener): () => void {
    this.tokensRefreshedListeners.add(listener);
    return () => {
      this.tokensRefreshedListeners.delete(listener);
    };
  }

  public async request<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
    return this.executeRequest<T>(path, options, false);
  }

  public get<T>(
    path: string,
    query?: ApiRequestOptions['query'],
    options: Omit<ApiRequestOptions, 'method' | 'query' | 'body'> = {}
  ): Promise<T> {
    return this.request<T>(path, { ...options, method: 'GET', query });
  }

  public post<T>(
    path: string,
    body?: unknown,
    options: Omit<ApiRequestOptions, 'method' | 'body'> = {}
  ): Promise<T> {
    return this.request<T>(path, { ...options, method: 'POST', body });
  }

  public postFormData<T>(
    path: string,
    formData: FormData,
    options: Omit<ApiRequestOptions, 'method' | 'body'> = {}
  ): Promise<T> {
    return this.request<T>(path, {
      timeoutMs: 45_000,
      ...options,
      method: 'POST',
      body: formData,
    });
  }

  public put<T>(
    path: string,
    body?: unknown,
    options: Omit<ApiRequestOptions, 'method' | 'body'> = {}
  ): Promise<T> {
    return this.request<T>(path, { ...options, method: 'PUT', body });
  }

  public patch<T>(
    path: string,
    body?: unknown,
    options: Omit<ApiRequestOptions, 'method' | 'body'> = {}
  ): Promise<T> {
    return this.request<T>(path, { ...options, method: 'PATCH', body });
  }

  public delete<T = void>(
    path: string,
    options: Omit<ApiRequestOptions, 'method'> = {}
  ): Promise<T> {
    return this.request<T>(path, { ...options, method: 'DELETE' });
  }

  /**
   * Single-flight refresh lock: ensures parallel 401 responses share one refresh call
   * so rotating refresh tokens are never replayed concurrently.
   */
  public async refreshSessionSingleFlight(): Promise<string | null> {
    if (this.activeRefreshPromise) {
      return this.activeRefreshPromise;
    }

    this.activeRefreshPromise = this.performTokenRefresh().finally(() => {
      this.activeRefreshPromise = null;
    });

    return this.activeRefreshPromise;
  }

  private async performTokenRefresh(): Promise<string | null> {
    const refreshToken = await tokenStorage.getRefreshToken();
    if (!refreshToken) {
      await tokenStorage.clearTokens();
      this.notifySessionExpired();
      return null;
    }

    try {
      const payload: RefreshTokenRequest = {
        refreshToken,
        deviceName: getDeviceLabel(),
      };

      const refreshed = await this.executeRequest<AuthTokenResponseDto>(
        '/api/auth/refresh',
        {
          method: 'POST',
          body: payload,
          attachAuth: false,
          allowRefresh: false,
        },
        true
      );

      await tokenStorage.saveTokens(refreshed.accessToken, refreshed.refreshToken);
      for (const listener of this.tokensRefreshedListeners) {
        listener(refreshed);
      }

      return refreshed.accessToken;
    } catch (error) {
      // Only wipe tokens and terminate the session when the server explicitly rejects auth.
      // Preserve stored tokens on transient network, timeout, or 5xx errors.
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        await tokenStorage.clearTokens();
        this.notifySessionExpired();
      }
      return null;
    }
  }

  private notifySessionExpired(): void {
    for (const listener of this.sessionExpiredListeners) {
      listener();
    }
  }

  private async executeRequest<T>(
    path: string,
    options: ApiRequestOptions,
    hasRetriedAfterRefresh: boolean
  ): Promise<T> {
    const config = getApiConfig();
    const method: HttpMethod = options.method ?? 'GET';
    const attachAuth = options.attachAuth ?? true;
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    const allowRefresh =
      (options.allowRefresh ?? true) &&
      attachAuth &&
      !AUTH_NO_REFRESH_PATHS.has(normalizedPath);

    const url = buildUrl(config.baseUrl, normalizedPath, options.query);
    const headers: Record<string, string> = {
      Accept: 'application/json, application/problem+json',
      ...(options.headers ?? {}),
    };

    const isFormDataBody =
      typeof FormData !== 'undefined' && options.body instanceof FormData;

    if (options.body !== undefined && !isFormDataBody) {
      headers['Content-Type'] = 'application/json';
    }

    let hadAuthHeader = false;
    if (attachAuth) {
      const accessToken = await tokenStorage.getAccessToken();
      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
        hadAuthHeader = true;
      }
    }

    for (const interceptor of this.requestInterceptors) {
      await interceptor({ url, method, headers });
    }

    const timeoutMs = options.timeoutMs ?? config.timeoutMs;
    const useNativeXhrMultipart =
      isFormDataBody &&
      Platform.OS !== 'web' &&
      typeof XMLHttpRequest !== 'undefined';

    let response: HttpTransportResponse;
    if (useNativeXhrMultipart) {
      response = await sendMultipartViaXhr({
        url,
        method,
        headers,
        body: options.body as FormData,
        timeoutMs,
        signal: options.signal,
      });
    } else {
      const controller = new AbortController();
      let timedOut = false;

      const timeoutId = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, timeoutMs);

      const externalSignal = options.signal;
      const onExternalAbort = () => controller.abort();
      if (externalSignal) {
        if (externalSignal.aborted) {
          clearTimeout(timeoutId);
          controller.abort();
        } else {
          externalSignal.addEventListener('abort', onExternalAbort, { once: true });
        }
      }

      try {
        const serializedBody =
          options.body === undefined
            ? undefined
            : isFormDataBody
            ? (options.body as FormData)
            : JSON.stringify(options.body);

        response = await fetch(url, {
          method,
          headers,
          body: serializedBody,
          signal: controller.signal,
        });
      } catch (error) {
        clearTimeout(timeoutId);
        if (externalSignal) {
          externalSignal.removeEventListener('abort', onExternalAbort);
        }
        throw buildNetworkApiError(error, timedOut);
      }

      clearTimeout(timeoutId);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    }

    // Attempt single-flight refresh once on 401 when request carried or expected auth.
    if (
      response.status === 401 &&
      allowRefresh &&
      !hasRetriedAfterRefresh &&
      (hadAuthHeader || (await tokenStorage.getRefreshToken()) !== null)
    ) {
      const newAccessToken = await this.refreshSessionSingleFlight();
      if (newAccessToken) {
        return this.executeRequest<T>(path, options, true);
      }
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const rawText = await response.text();
    const parsedBody = parseJsonSafe(rawText);

    if (!response.ok) {
      const problem =
        parsedBody && typeof parsedBody === 'object'
          ? (parsedBody as ProblemDetails)
          : null;
      throw buildApiErrorFromProblem(response.status, problem, rawText);
    }

    return parsedBody as T;
  }
}

export const apiClient = new ApiClient();
