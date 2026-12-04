import {
  Poppins_500Medium,
  Poppins_600SemiBold,
  useFonts,
} from '@expo-google-fonts/poppins';
import * as Notifications from 'expo-notifications';
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useRef } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, useColorScheme, View } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { BrandColors, BrandFonts } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/context/auth-context';
import { FavoritesProvider } from '@/context/favorites-context';
import { MessagingProvider } from '@/context/messaging-context';
import { NotificationsProvider, useNotifications } from '@/context/notifications-context';
import { configureForegroundNotificationHandler } from '@/services/push-notifications';
import { resolveNotificationNavigationTarget } from '@/utils/notification-navigation';

SplashScreen.preventAutoHideAsync();
configureForegroundNotificationHandler();

function RootNavigator() {
  const { isAuthenticated, isInitializing } = useAuth();
  const { markAsRead } = useNotifications();
  const handledNotificationIdsRef = useRef<Set<string>>(new Set());
  const pendingResponseRef = useRef<Notifications.NotificationResponse | null>(null);

  const navigateFromNotificationResponse = useCallback(
    (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const identifier = response.notification.request.identifier;
      if (handledNotificationIdsRef.current.has(identifier)) {
        return;
      }
      handledNotificationIdsRef.current.add(identifier);

      const data = response.notification.request.content.data as
        | Record<string, unknown>
        | undefined;
      const notificationId =
        typeof data?.notificationId === 'string' ? data.notificationId : null;
      if (notificationId) {
        void markAsRead(notificationId).catch(() => {});
      }

      const target = resolveNotificationNavigationTarget({
        type: typeof data?.type === 'string' ? data.type : null,
        referenceType: typeof data?.referenceType === 'string' ? data.referenceType : null,
        referenceId: typeof data?.referenceId === 'string' ? data.referenceId : null,
      });

      requestAnimationFrame(() => {
        router.push(target as Parameters<typeof router.push>[0]);
      });
    },
    [markAsRead]
  );

  useEffect(() => {
    if (Platform.OS === 'web') return;

    // Cold-start tap handling
    const lastResponse = Notifications.getLastNotificationResponse();
    if (lastResponse) {
      if (!isInitializing && isAuthenticated) {
        navigateFromNotificationResponse(lastResponse);
      } else {
        pendingResponseRef.current = lastResponse;
      }
    }

    // Foreground & background tap listener
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      if (!isInitializing && isAuthenticated) {
        navigateFromNotificationResponse(response);
      } else {
        pendingResponseRef.current = response;
      }
    });

    return () => {
      sub.remove();
    };
  }, [isAuthenticated, isInitializing, navigateFromNotificationResponse]);

  useEffect(() => {
    if (!isInitializing && isAuthenticated && pendingResponseRef.current) {
      const pending = pendingResponseRef.current;
      pendingResponseRef.current = null;
      navigateFromNotificationResponse(pending);
    }
  }, [isAuthenticated, isInitializing, navigateFromNotificationResponse]);

  if (isInitializing) {
    return (
      <View style={styles.initializingContainer}>
        <ActivityIndicator size="large" color={BrandColors.primary} />
        <Text style={styles.initializingText}>Oturum kontrol ediliyor...</Text>
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!isAuthenticated} redirectTo="/(tabs)/home">
        <Stack.Screen name="index" />
        <Stack.Screen
          name="register"
          options={{
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="verify-email"
          options={{
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="forgot-password"
          options={{
            animation: 'slide_from_right',
          }}
        />
      </Stack.Protected>

      <Stack.Protected guard={isAuthenticated} redirectTo="/">
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="create-borrow-request" />
        <Stack.Screen name="create-listing" />
        <Stack.Screen name="favorites" />
        <Stack.Screen
          name="notifications"
          options={{
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="notification-settings"
          options={{
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="borrow-activity/[id]"
          options={{
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="chat/[id]"
          options={{
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="listing/[id]"
          options={{
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="edit-listing/[id]"
          options={{
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="borrow-request/[id]"
          options={{
            animation: 'slide_from_right',
          }}
        />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [fontsLoaded, fontError] = useFonts({
    Poppins_500Medium,
    Poppins_600SemiBold,
  });

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AuthProvider>
        <FavoritesProvider>
          <MessagingProvider>
            <NotificationsProvider>
              <AnimatedSplashOverlay />
              <RootNavigator />
            </NotificationsProvider>
          </MessagingProvider>
        </FavoritesProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  initializingContainer: {
    flex: 1,
    backgroundColor: BrandColors.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  initializingText: {
    fontSize: 14,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.textMuted,
  },
});
