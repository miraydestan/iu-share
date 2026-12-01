import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const ACCESS_TOKEN_KEY = 'iushare_access_token';
const REFRESH_TOKEN_KEY = 'iushare_refresh_token';

// On web (where expo-secure-store is unavailable), keep tokens strictly in memory
// rather than persisting them in unencrypted localStorage/AsyncStorage.
const memoryFallbackStore = new Map<string, string>();

const NATIVE_SECURE_STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

export interface StoredAuthTokens {
  accessToken: string | null;
  refreshToken: string | null;
}

async function setSecureItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    memoryFallbackStore.set(key, value);
    return;
  }

  await SecureStore.setItemAsync(key, value, NATIVE_SECURE_STORE_OPTIONS);
}

async function getSecureItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return memoryFallbackStore.get(key) ?? null;
  }

  return SecureStore.getItemAsync(key, NATIVE_SECURE_STORE_OPTIONS);
}

async function deleteSecureItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    memoryFallbackStore.delete(key);
    return;
  }

  await SecureStore.deleteItemAsync(key, NATIVE_SECURE_STORE_OPTIONS);
}

export const tokenStorage = {
  async saveTokens(accessToken: string, refreshToken: string): Promise<void> {
    await Promise.all([
      setSecureItem(ACCESS_TOKEN_KEY, accessToken),
      setSecureItem(REFRESH_TOKEN_KEY, refreshToken),
    ]);
  },

  async getAccessToken(): Promise<string | null> {
    return getSecureItem(ACCESS_TOKEN_KEY);
  },

  async getRefreshToken(): Promise<string | null> {
    return getSecureItem(REFRESH_TOKEN_KEY);
  },

  async getTokens(): Promise<StoredAuthTokens> {
    const [accessToken, refreshToken] = await Promise.all([
      getSecureItem(ACCESS_TOKEN_KEY),
      getSecureItem(REFRESH_TOKEN_KEY),
    ]);
    return { accessToken, refreshToken };
  },

  async clearTokens(): Promise<void> {
    await Promise.all([
      deleteSecureItem(ACCESS_TOKEN_KEY),
      deleteSecureItem(REFRESH_TOKEN_KEY),
    ]);
  },
};
