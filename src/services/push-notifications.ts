import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import {
  AndroidImportance,
  IosAuthorizationStatus,
  SchedulableTriggerInputTypes,
} from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { BrandColors } from '@/constants/theme';
import { notificationService } from '@/services/notification-service';
import {
  type DevLocalNotificationInput,
  type DevLocalNotificationKind,
  type DevLocalNotificationPayload,
  ensurePushPermission,
  InstallationIdProvider,
  PushRegistrationCoordinator,
  type PushRegistrationResult,
  type PushRegistrationStatus,
  type PushRegistrationTrigger,
  scheduleDevLocalNotificationWithDeps,
} from '@/services/push-registration-core';
import type { PushPlatform } from '@/types/api';

export type {
  DevLocalNotificationInput,
  DevLocalNotificationKind,
  DevLocalNotificationPayload,
  PushRegistrationResult,
  PushRegistrationStatus,
  PushRegistrationTrigger,
};

const STORED_PUSH_TOKEN_KEY = 'vefalas_expo_push_token';
const STORED_INSTALLATION_ID_KEY = 'vefalas_push_installation_id';
const NATIVE_SECURE_STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

let activeChatConversationId: string | null = null;
let handlerConfigured = false;
let channelsConfigured = false;

async function setStoredPushTokenAsync(token: string): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await SecureStore.setItemAsync(STORED_PUSH_TOKEN_KEY, token, NATIVE_SECURE_STORE_OPTIONS);
  } catch {
    // Ignore secure store persistence errors; in-memory token remains available.
  }
}

async function getStoredPushTokenAsync(): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  try {
    return await SecureStore.getItemAsync(STORED_PUSH_TOKEN_KEY, NATIVE_SECURE_STORE_OPTIONS);
  } catch {
    return null;
  }
}

async function deleteStoredPushTokenAsync(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await SecureStore.deleteItemAsync(STORED_PUSH_TOKEN_KEY, NATIVE_SECURE_STORE_OPTIONS);
  } catch {
    // Ignore secure store cleanup errors.
  }
}

const installationIdProvider = new InstallationIdProvider({
  getStoredId: async () => {
    if (Platform.OS === 'web') return null;
    try {
      return await SecureStore.getItemAsync(STORED_INSTALLATION_ID_KEY, NATIVE_SECURE_STORE_OPTIONS);
    } catch {
      return null;
    }
  },
  setStoredId: async (id: string) => {
    if (Platform.OS === 'web') return;
    try {
      await SecureStore.setItemAsync(STORED_INSTALLATION_ID_KEY, id, NATIVE_SECURE_STORE_OPTIONS);
    } catch {
      // Ignore secure store persistence errors; in-memory installation ID remains active for this session.
    }
  },
});

async function resolveDeviceIdAsync(): Promise<string | null> {
  // On iOS, osInternalBuildId is the OS build number and modelId is the hardware model; neither is unique per device.
  // Use a persistent SecureStore installation UUID on iOS while keeping Android's existing deviceId behavior intact.
  if (Platform.OS === 'ios') {
    return installationIdProvider.getOrCreateId();
  }
  return Device.osInternalBuildId ?? Device.modelId ?? null;
}

async function ensureNotificationPermissionAsync(): Promise<boolean> {
  return ensurePushPermission({
    platform: Platform.OS,
    getPermissions: async () => {
      const res = await Notifications.getPermissionsAsync();
      return {
        status: res.status,
        granted: res.granted,
        canAskAgain: res.canAskAgain,
        isProvisionalIos: res.ios?.status === IosAuthorizationStatus.PROVISIONAL,
      };
    },
    requestPermissions: async (options) => {
      const res = await Notifications.requestPermissionsAsync(options);
      return {
        status: res.status,
        granted: res.granted,
        canAskAgain: res.canAskAgain,
        isProvisionalIos: res.ios?.status === IosAuthorizationStatus.PROVISIONAL,
      };
    },
  });
}

const coordinator = new PushRegistrationCoordinator({
  isSupportedEnvironment: () => {
    if (Platform.OS === 'web' || !Device.isDevice) {
      return 'simulator_or_web';
    }
    // Starting from Expo SDK 53, remote push notifications are not supported in Android Expo Go.
    if (Platform.OS === 'android' && Constants.executionEnvironment === 'storeClient') {
      return 'expo_go_android_unsupported';
    }
    return null;
  },
  ensureChannels: ensureAndroidNotificationChannelsAsync,
  ensurePermission: ensureNotificationPermissionAsync,
  getProjectId: resolveEasProjectId,
  fetchExpoPushToken: async (projectId) => {
    const tokenResult = await Notifications.getExpoPushTokenAsync({ projectId });
    return tokenResult.data?.trim() ?? null;
  },
  registerTokenWithBackend: async (expoPushToken) => {
    const appVersion = Constants.expoConfig?.version ?? null;
    const deviceName = Device.deviceName ?? Device.modelName ?? null;
    const deviceId = await resolveDeviceIdAsync();

    await notificationService.registerPushToken({
      expoPushToken,
      platform: getPushPlatform(),
      deviceId,
      deviceName,
      appVersion,
    });
  },
  unregisterTokenWithBackend: async (expoPushToken) => {
    if (Platform.OS === 'web') return;
    await notificationService.unregisterPushToken({ expoPushToken });
  },
  getStoredToken: getStoredPushTokenAsync,
  setStoredToken: setStoredPushTokenAsync,
  deleteStoredToken: deleteStoredPushTokenAsync,
  onErrorLog: (context, err, nextRetryMs) => {
    if (__DEV__) {
      const message = err instanceof Error ? err.message : 'Bilinmeyen hata';
      const label =
        context === 'fetch'
          ? '[Push] Expo push token alınamadı:'
          : '[Push] Token backend kaydı başarısız:';
      console.warn(`${label} ${message} (sonraki deneme ~${Math.ceil(nextRetryMs / 1000)}sn)`);
    }
  },
});

export function isPushTokenRegisteredForUser(userId: string): boolean {
  return coordinator.isRegisteredForUser(userId);
}

export function setForegroundActiveConversationId(conversationId: string | null): void {
  activeChatConversationId = conversationId;
}

export function configureForegroundNotificationHandler(): void {
  if (handlerConfigured || Platform.OS === 'web') {
    return;
  }
  handlerConfigured = true;

  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const data = notification.request.content.data as Record<string, unknown> | undefined;
      const type = typeof data?.type === 'string' ? data.type : null;
      const referenceType = typeof data?.referenceType === 'string' ? data.referenceType : null;
      const referenceId = typeof data?.referenceId === 'string' ? data.referenceId : null;

      // Suppress foreground banner when the user is already inside the exact same chat room.
      const isActiveConversationMessage =
        type === 'NewMessage' &&
        referenceType === 'Conversation' &&
        referenceId !== null &&
        activeChatConversationId === referenceId;

      if (isActiveConversationMessage) {
        return {
          shouldShowBanner: false,
          shouldShowList: false,
          shouldPlaySound: false,
          shouldSetBadge: false,
        };
      }

      return {
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
      };
    },
  });
}

export async function ensureAndroidNotificationChannelsAsync(): Promise<void> {
  if (Platform.OS !== 'android' || channelsConfigured) {
    return;
  }
  channelsConfigured = true;

  await Promise.all([
    Notifications.setNotificationChannelAsync('default', {
      name: 'Genel Bildirimler',
      importance: AndroidImportance.DEFAULT,
      vibrationPattern: [0, 200, 150, 200],
      lightColor: BrandColors.primary,
    }),
    Notifications.setNotificationChannelAsync('messages', {
      name: 'Mesajlar',
      importance: AndroidImportance.MAX,
      vibrationPattern: [0, 250, 150, 250],
      lightColor: BrandColors.accent,
    }),
    Notifications.setNotificationChannelAsync('borrow', {
      name: 'Ödünç İşlemleri',
      importance: AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 150, 250],
      lightColor: BrandColors.primary,
    }),
    Notifications.setNotificationChannelAsync('listings', {
      name: 'Yeni İlanlar ve Favoriler',
      importance: AndroidImportance.DEFAULT,
      lightColor: BrandColors.accent,
    }),
  ]);
}

function getPushPlatform(): PushPlatform {
  if (Platform.OS === 'ios') return 'Ios';
  if (Platform.OS === 'android') return 'Android';
  return 'Web';
}

function resolveEasProjectId(): string | undefined {
  const fromExpoConfig = (
    Constants.expoConfig?.extra as { eas?: { projectId?: unknown } } | undefined
  )?.eas?.projectId;
  if (typeof fromExpoConfig === 'string' && fromExpoConfig.trim().length > 0) {
    return fromExpoConfig.trim();
  }

  const fromEasConfig = (Constants as unknown as { easConfig?: { projectId?: unknown } }).easConfig
    ?.projectId;
  if (typeof fromEasConfig === 'string' && fromEasConfig.trim().length > 0) {
    return fromEasConfig.trim();
  }

  return undefined;
}

export async function registerDevicePushTokenForUserAsync(
  userId: string,
  trigger: PushRegistrationTrigger = 'initial'
): Promise<PushRegistrationResult> {
  return coordinator.registerForUser(userId, trigger);
}

export async function syncExpoPushTokenWithBackendAsync(
  userId: string,
  expoPushToken: string
): Promise<PushRegistrationResult> {
  return coordinator.syncTokenForUser(userId, expoPushToken);
}

export async function unregisterDevicePushTokenAsync(): Promise<void> {
  await coordinator.unregister();
}

export function clearCachedPushRegistration(): void {
  coordinator.clearCache();
}

export function subscribeToPushTokenUpdates(
  onNewToken: (expoPushToken: string) => void
): () => void {
  if (Platform.OS === 'web') {
    return () => {};
  }

  let lastNativeToken: string | null = null;
  let refreshInFlight: Promise<void> | null = null;

  // Note: addPushTokenListener emits native device token; re-fetch ExpoPushToken when OS rotates it.
  const sub = Notifications.addPushTokenListener((deviceToken) => {
    const rawNative =
      typeof deviceToken?.data === 'string' ? deviceToken.data.trim() : null;
    if (rawNative && rawNative === lastNativeToken) {
      return;
    }
    if (rawNative) {
      lastNativeToken = rawNative;
    }
    if (refreshInFlight) {
      return;
    }

    refreshInFlight = (async () => {
      try {
        const projectId = resolveEasProjectId();
        if (!projectId) return;
        const refreshed = await Notifications.getExpoPushTokenAsync({ projectId });
        if (refreshed.data) {
          onNewToken(refreshed.data);
        }
      } catch {
        // Ignore transient token refresh failures.
      } finally {
        refreshInFlight = null;
      }
    })();
  });

  return () => {
    sub.remove();
  };
}

/**
 * Schedules a 3-second delayed local notification for iOS deep-link testing.
 * Strictly guarded by `__DEV__` and `Platform.OS === 'ios'`; never schedules in production.
 */
export async function scheduleDevTestLocalNotificationAsync(
  input: DevLocalNotificationInput
): Promise<{ identifier: string; payload: DevLocalNotificationPayload }> {
  if (!__DEV__) {
    throw new Error('Yerel test bildirimi yalnızca geliştirme (__DEV__) ortamında kullanılabilir.');
  }

  return scheduleDevLocalNotificationWithDeps(input, {
    isDev: __DEV__,
    platform: Platform.OS,
    ensurePermission: ensureNotificationPermissionAsync,
    schedule: (payload) =>
      Notifications.scheduleNotificationAsync({
        content: {
          title: payload.title,
          body: payload.body,
          sound: payload.sound,
          data: payload.data,
        },
        trigger: {
          type: SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: payload.delaySeconds,
        },
      }),
  });
}
