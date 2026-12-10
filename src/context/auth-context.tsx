import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Platform } from 'react-native';

import { apiClient } from '@/services/api-client';
import { ApiError } from '@/services/api-error';
import { authService } from '@/services/auth-service';
import { listingsRefreshBus } from '@/services/listings-refresh-bus';
import {
  clearCachedPushRegistration,
  unregisterDevicePushTokenAsync,
} from '@/services/push-notifications';
import { tokenStorage } from '@/services/token-storage';
import { userService } from '@/services/user-service';
import type {
  AuthMessageResponseDto,
  RegisterRequest,
  RegisterResponseDto,
  UpdateUserProfileRequest,
  UserProfileDto,
} from '@/types/api';
import type { PickedImageFile } from '@/utils/media-picker';

interface AuthContextValue {
  user: UserProfileDto | null;
  isAuthenticated: boolean;
  isInitializing: boolean;
  login: (email: string, password: string) => Promise<UserProfileDto>;
  register: (payload: RegisterRequest) => Promise<RegisterResponseDto>;
  verifyEmail: (email: string, code: string) => Promise<AuthMessageResponseDto>;
  resendVerification: (email: string) => Promise<AuthMessageResponseDto>;
  forgotPassword: (email: string) => Promise<AuthMessageResponseDto>;
  resetPassword: (
    email: string,
    code: string,
    newPassword: string
  ) => Promise<AuthMessageResponseDto>;
  refreshProfile: () => Promise<UserProfileDto | null>;
  updateProfile: (payload: UpdateUserProfileRequest) => Promise<UserProfileDto>;
  uploadAvatar: (image: PickedImageFile) => Promise<UserProfileDto>;
  deleteAvatar: () => Promise<UserProfileDto>;
  deleteAccount: () => Promise<void>;
  logout: (allDevices?: boolean) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function getDeviceName(): string {
  return Platform.OS === 'ios'
    ? 'Vefalaş iOS'
    : Platform.OS === 'android'
    ? 'Vefalaş Android'
    : 'Vefalaş Web';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfileDto | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);

  useEffect(() => {
    const unsubExpired = apiClient.onSessionExpired(() => {
      clearCachedPushRegistration();
      setUser(null);
    });

    const unsubRefreshed = apiClient.onTokensRefreshed((response) => {
      setUser(response.user);
    });

    return () => {
      unsubExpired();
      unsubRefreshed();
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      try {
        const { accessToken, refreshToken } = await tokenStorage.getTokens();
        if (!accessToken && !refreshToken) {
          return;
        }

        // getCurrentUser automatically runs single-flight token refresh if access token expired.
        const currentUser = await authService.getCurrentUser();
        if (active) {
          setUser(currentUser);
        }
      } catch (error) {
        // Preserve stored tokens on transient network/timeout/5xx failures so a restart
        // when back online can still restore the session; wipe only on explicit auth rejection.
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
          await tokenStorage.clearTokens();
        }
        if (active) {
          setUser(null);
        }
      } finally {
        if (active) {
          setIsInitializing(false);
        }
      }
    }

    void restoreSession();

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<UserProfileDto> => {
    const response = await authService.login({
      email: email.trim(),
      password,
      deviceName: getDeviceName(),
    });
    await tokenStorage.saveTokens(response.accessToken, response.refreshToken);
    setUser(response.user);
    return response.user;
  }, []);

  const register = useCallback(async (payload: RegisterRequest): Promise<RegisterResponseDto> => {
    return authService.register({
      ...payload,
      fullName: payload.fullName.trim(),
      email: payload.email.trim(),
    });
  }, []);

  const verifyEmail = useCallback(
    async (email: string, code: string): Promise<AuthMessageResponseDto> => {
      return authService.verifyEmail({
        email: email.trim(),
        code: code.trim(),
      });
    },
    []
  );

  const resendVerification = useCallback(async (email: string): Promise<AuthMessageResponseDto> => {
    return authService.resendVerification({ email: email.trim() });
  }, []);

  const forgotPassword = useCallback(async (email: string): Promise<AuthMessageResponseDto> => {
    return authService.forgotPassword({ email: email.trim() });
  }, []);

  const resetPassword = useCallback(
    async (
      email: string,
      code: string,
      newPassword: string
    ): Promise<AuthMessageResponseDto> => {
      return authService.resetPassword({
        email: email.trim(),
        code: code.trim(),
        newPassword,
      });
    },
    []
  );

  const refreshProfile = useCallback(async (): Promise<UserProfileDto | null> => {
    const profile = await userService.getCurrentProfile();
    setUser(profile);
    return profile;
  }, []);

  const updateProfile = useCallback(
    async (payload: UpdateUserProfileRequest): Promise<UserProfileDto> => {
      const updated = await userService.updateCurrentProfile(payload);
      setUser(updated);
      return updated;
    },
    []
  );

  const uploadAvatar = useCallback(async (image: PickedImageFile): Promise<UserProfileDto> => {
    const updated = await userService.uploadAvatar(image);
    setUser(updated);
    listingsRefreshBus.notifyChanged();
    return updated;
  }, []);

  const deleteAvatar = useCallback(async (): Promise<UserProfileDto> => {
    const updated = await userService.deleteAvatar();
    setUser(updated);
    listingsRefreshBus.notifyChanged();
    return updated;
  }, []);

  const deleteAccount = useCallback(async (): Promise<void> => {
    await userService.deleteCurrentAccount();
    clearCachedPushRegistration();
    await tokenStorage.clearTokens();
    listingsRefreshBus.notifyChanged();
    setUser(null);
  }, []);

  const logout = useCallback(async (allDevices = false): Promise<void> => {
    try {
      await unregisterDevicePushTokenAsync();
      const { accessToken, refreshToken } = await tokenStorage.getTokens();
      if (allDevices && accessToken) {
        await authService.logoutAll();
      } else if (accessToken && refreshToken) {
        await authService.logout({ refreshToken });
      }
    } catch {
      // Always clear local session even if backend token was already expired/revoked or offline.
    } finally {
      clearCachedPushRegistration();
      await tokenStorage.clearTokens();
      setUser(null);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: user !== null,
      isInitializing,
      login,
      register,
      verifyEmail,
      resendVerification,
      forgotPassword,
      resetPassword,
      refreshProfile,
      updateProfile,
      uploadAvatar,
      deleteAvatar,
      deleteAccount,
      logout,
    }),
    [
      user,
      isInitializing,
      login,
      register,
      verifyEmail,
      resendVerification,
      forgotPassword,
      resetPassword,
      refreshProfile,
      updateProfile,
      uploadAvatar,
      deleteAvatar,
      deleteAccount,
      logout,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return ctx;
}
