import { Platform } from 'react-native';

const DEFAULT_TIMEOUT_MS = 15_000;
const MIN_TIMEOUT_MS = 3_000;
const MAX_TIMEOUT_MS = 60_000;

export interface ApiConfig {
  baseUrl: string;
  timeoutMs: number;
  isConfiguredFromEnv: boolean;
}

function normalizeBaseUrl(rawUrl: string): string {
  return rawUrl.trim().replace(/\/+$/, '');
}

function validateBaseUrl(url: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(
      `Geçersiz EXPO_PUBLIC_API_BASE_URL yapılandırması: "${url}". Geçerli bir http:// veya https:// adresi girin.`
    );
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(
      `EXPO_PUBLIC_API_BASE_URL yalnızca http:// veya https:// protokolünü destekler (alınan: "${parsed.protocol}").`
    );
  }

  if (!__DEV__ && parsed.protocol !== 'https:') {
    throw new Error(
      'Üretim (production) ortamında EXPO_PUBLIC_API_BASE_URL mutlaka https:// kullanmalıdır.'
    );
  }
}

function resolveDefaultDevBaseUrl(): string {
  // Android emulator routes host loopback through 10.0.2.2; iOS simulator & web use localhost.
  // Physical devices MUST configure EXPO_PUBLIC_API_BASE_URL=http://<LAN_IP>:5177 in .env.local.
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:5177';
  }
  return 'http://localhost:5177';
}

function resolveTimeoutMs(): number {
  const rawTimeout = process.env.EXPO_PUBLIC_API_TIMEOUT_MS;
  if (!rawTimeout) {
    return DEFAULT_TIMEOUT_MS;
  }

  const parsed = Number(rawTimeout);
  if (!Number.isFinite(parsed) || parsed < MIN_TIMEOUT_MS || parsed > MAX_TIMEOUT_MS) {
    return DEFAULT_TIMEOUT_MS;
  }

  return Math.floor(parsed);
}

export function getApiConfig(): ApiConfig {
  const envBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
  const timeoutMs = resolveTimeoutMs();

  if (envBaseUrl && envBaseUrl.trim().length > 0) {
    const normalized = normalizeBaseUrl(envBaseUrl);
    validateBaseUrl(normalized);
    return {
      baseUrl: normalized,
      timeoutMs,
      isConfiguredFromEnv: true,
    };
  }

  if (!__DEV__) {
    throw new Error(
      'EXPO_PUBLIC_API_BASE_URL ortam değişkeni üretim ortamı için tanımlanmalıdır.'
    );
  }

  return {
    baseUrl: resolveDefaultDevBaseUrl(),
    timeoutMs,
    isConfiguredFromEnv: false,
  };
}

export function getConnectionTroubleshootingHint(): string {
  if (!__DEV__) {
    return 'İnternet bağlantınızı kontrol edip tekrar deneyin.';
  }

  if (Platform.OS === 'android') {
    return 'Sunucuya ulaşılamıyor. Emülatörde backend 5177 portunda çalışıyor olmalı; fiziksel cihazdaysanız .env.local içinde EXPO_PUBLIC_API_BASE_URL=http://<BILGISAYAR_LAN_IP>:5177 ayarlayın.';
  }

  return 'Sunucuya ulaşılamıyor. Backend sunucusunun 5177 portunda çalıştığını ve fiziksel cihazda LAN IP adresinin .env.local dosyasında tanımlı olduğunu kontrol edin.';
}

export function getSignalRHubUrl(): string {
  return `${getApiConfig().baseUrl}/hubs/chat`;
}

export function resolveMediaUrl(urlOrPath?: string | null): string | null {
  if (!urlOrPath) {
    return null;
  }

  const trimmed = urlOrPath.trim();
  if (trimmed.length === 0) {
    return null;
  }

  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${getApiConfig().baseUrl}${normalizedPath}`;
}

export function isFirstPartyApiUrl(resolvedUrl: string): boolean {
  const baseUrl = getApiConfig().baseUrl;
  return resolvedUrl === baseUrl || resolvedUrl.startsWith(`${baseUrl}/`);
}

export function buildAuthorizedImageSource(
  urlOrPath: string | null | undefined,
  authToken: string | null | undefined
): { uri: string; headers?: Record<string, string> } | null {
  const resolved = resolveMediaUrl(urlOrPath);
  if (!resolved) {
    return null;
  }

  if (authToken && isFirstPartyApiUrl(resolved)) {
    return {
      uri: resolved,
      headers: { Authorization: `Bearer ${authToken}` },
    };
  }

  return { uri: resolved };
}
