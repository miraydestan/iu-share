import { getConnectionTroubleshootingHint } from '@/config/api';
import type { ProblemDetails } from '@/types/api';

export type ApiErrorCode =
  | 'NETWORK_ERROR'
  | 'TIMEOUT_ERROR'
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'SERVICE_UNAVAILABLE'
  | 'SERVER_ERROR'
  | 'UNKNOWN_ERROR';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: ApiErrorCode;
  public readonly title?: string;
  public readonly detail?: string;
  public readonly fieldErrors: Record<string, string[]>;
  public readonly traceId?: string;

  constructor(params: {
    message: string;
    status: number;
    code: ApiErrorCode;
    title?: string;
    detail?: string;
    fieldErrors?: Record<string, string[]>;
    traceId?: string;
  }) {
    super(params.message);
    this.name = 'ApiError';
    this.status = params.status;
    this.code = params.code;
    this.title = params.title;
    this.detail = params.detail;
    this.fieldErrors = params.fieldErrors ?? {};
    this.traceId = params.traceId;
  }

  public getFirstFieldError(): string | null {
    for (const messages of Object.values(this.fieldErrors)) {
      if (Array.isArray(messages) && messages.length > 0 && messages[0]) {
        return messages[0];
      }
    }
    return null;
  }
}

export function mapStatusToErrorCode(status: number): ApiErrorCode {
  switch (status) {
    case 400:
      return 'VALIDATION_ERROR';
    case 401:
      return 'UNAUTHORIZED';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return 'NOT_FOUND';
    case 409:
      return 'CONFLICT';
    case 429:
      return 'RATE_LIMITED';
    case 503:
      return 'SERVICE_UNAVAILABLE';
    default:
      return status >= 500 ? 'SERVER_ERROR' : 'UNKNOWN_ERROR';
  }
}

function translateKnownBackendMessage(rawMessage: string, status: number): string {
  const normalized = rawMessage.trim();

  if (normalized === 'Invalid email or password.') {
    return 'E-posta veya şifre hatalı. Hesabınız henüz doğrulanmamış veya geçici olarak kilitlenmiş de olabilir.';
  }
  if (normalized === 'An account with this email address already exists.') {
    return 'Bu üniversite e-posta adresi ile kayıtlı bir hesap zaten mevcut.';
  }
  if (normalized === 'Invalid or expired verification code.') {
    return 'Doğrulama kodu geçersiz veya süresi dolmuş. Yeni bir kod isteyebilirsiniz.';
  }
  if (normalized === 'Invalid or expired password reset code.') {
    return 'Şifre sıfırlama kodu geçersiz veya süresi dolmuş.';
  }
  if (normalized.includes('Only approved Istanbul University email domains are allowed')) {
    return 'Yalnızca onaylı İstanbul Üniversitesi e-posta alan adları (@ogr.iu.edu.tr veya @istanbul.edu.tr) kabul edilir.';
  }
  if (normalized.includes('must contain only standard ASCII characters')) {
    return 'E-posta adresi yalnızca standart ASCII karakterleri içermelidir.';
  }
  if (normalized.includes('subaddressing')) {
    return 'Kayıt için e-posta adresinde "+" karakteri kullanılamaz.';
  }
  if (normalized.includes('Unable to deliver the email right now')) {
    return 'E-posta şu anda gönderilemiyor. Lütfen kısa bir süre sonra tekrar deneyin.';
  }
  if (normalized.includes('Rate limit exceeded')) {
    return 'Çok fazla istek gönderdiniz. Lütfen kısa bir süre bekleyip tekrar deneyin.';
  }
  if (status === 401 && normalized.includes('Authentication is required')) {
    return 'Bu işlem için oturum açmanız gerekiyor.';
  }
  if (status === 403) {
    return 'Bu işlemi gerçekleştirme yetkiniz bulunmamaktadır.';
  }
  if (status === 404) {
    return 'Aradığınız kayıt bulunamadı veya silinmiş olabilir.';
  }
  if (status === 429) {
    return 'Çok fazla deneme yaptınız. Lütfen biraz bekleyip tekrar deneyin.';
  }
  if (status === 503) {
    return 'Hizmet geçici olarak kullanılamıyor. Lütfen kısa bir süre sonra tekrar deneyin.';
  }

  return normalized;
}

export function buildApiErrorFromProblem(
  status: number,
  problem: ProblemDetails | null,
  fallbackText?: string
): ApiError {
  const code = mapStatusToErrorCode(status);
  const fieldErrors: Record<string, string[]> = {};

  if (problem?.errors && typeof problem.errors === 'object') {
    for (const [key, value] of Object.entries(problem.errors)) {
      if (Array.isArray(value)) {
        fieldErrors[key] = value.map((v) => translateKnownBackendMessage(String(v), status));
      }
    }
  }

  const firstFieldMsg = Object.values(fieldErrors).flat()[0];
  const rawMessage =
    firstFieldMsg ||
    problem?.detail ||
    problem?.title ||
    (fallbackText && fallbackText.trim().length > 0 ? fallbackText.trim() : '') ||
    `İstek başarısız oldu (HTTP ${status}).`;

  const message = translateKnownBackendMessage(rawMessage, status);

  return new ApiError({
    message,
    status,
    code,
    title: problem?.title,
    detail: problem?.detail,
    fieldErrors,
    traceId: problem?.traceId,
  });
}

export function buildNetworkApiError(error: unknown, isTimeout: boolean): ApiError {
  if (isTimeout) {
    return new ApiError({
      message: 'Sunucu yanıt vermedi (zaman aşımı). Lütfen bağlantınızı kontrol edip tekrar deneyin.',
      status: 0,
      code: 'TIMEOUT_ERROR',
    });
  }

  const hint = getConnectionTroubleshootingHint();
  const detail = error instanceof Error ? error.message : undefined;

  return new ApiError({
    message: hint,
    status: 0,
    code: 'NETWORK_ERROR',
    detail,
  });
}

export function getErrorMessage(error: unknown, fallback = 'Beklenmeyen bir hata oluştu.'): string {
  if (error instanceof ApiError) {
    return error.message;
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}
