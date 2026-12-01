import { apiClient } from '@/services/api-client';
import type {
  AuthMessageResponseDto,
  AuthTokenResponseDto,
  ForgotPasswordRequest,
  LoginRequest,
  LogoutRequest,
  RefreshTokenRequest,
  RegisterRequest,
  RegisterResponseDto,
  ResendVerificationRequest,
  ResetPasswordRequest,
  UserProfileDto,
  VerifyEmailRequest,
} from '@/types/api';

export const authService = {
  register(payload: RegisterRequest): Promise<RegisterResponseDto> {
    return apiClient.post<RegisterResponseDto>('/api/auth/register', payload, {
      attachAuth: false,
      allowRefresh: false,
    });
  },

  verifyEmail(payload: VerifyEmailRequest): Promise<AuthMessageResponseDto> {
    return apiClient.post<AuthMessageResponseDto>('/api/auth/verify-email', payload, {
      attachAuth: false,
      allowRefresh: false,
    });
  },

  resendVerification(payload: ResendVerificationRequest): Promise<AuthMessageResponseDto> {
    return apiClient.post<AuthMessageResponseDto>('/api/auth/resend-verification', payload, {
      attachAuth: false,
      allowRefresh: false,
    });
  },

  login(payload: LoginRequest): Promise<AuthTokenResponseDto> {
    return apiClient.post<AuthTokenResponseDto>('/api/auth/login', payload, {
      attachAuth: false,
      allowRefresh: false,
    });
  },

  refresh(payload: RefreshTokenRequest): Promise<AuthTokenResponseDto> {
    return apiClient.post<AuthTokenResponseDto>('/api/auth/refresh', payload, {
      attachAuth: false,
      allowRefresh: false,
    });
  },

  logout(payload: LogoutRequest): Promise<void> {
    return apiClient.post<void>('/api/auth/logout', payload, {
      attachAuth: true,
      allowRefresh: false,
    });
  },

  logoutAll(): Promise<void> {
    return apiClient.post<void>('/api/auth/logout-all', undefined, {
      attachAuth: true,
      allowRefresh: false,
    });
  },

  forgotPassword(payload: ForgotPasswordRequest): Promise<AuthMessageResponseDto> {
    return apiClient.post<AuthMessageResponseDto>('/api/auth/forgot-password', payload, {
      attachAuth: false,
      allowRefresh: false,
    });
  },

  resetPassword(payload: ResetPasswordRequest): Promise<AuthMessageResponseDto> {
    return apiClient.post<AuthMessageResponseDto>('/api/auth/reset-password', payload, {
      attachAuth: false,
      allowRefresh: false,
    });
  },

  getCurrentUser(): Promise<UserProfileDto> {
    return apiClient.get<UserProfileDto>('/api/auth/me');
  },
};
