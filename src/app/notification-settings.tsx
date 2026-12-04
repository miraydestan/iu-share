import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/ui/app-icon';
import { BrandColors, BrandFonts } from '@/constants/theme';
import { useNotifications } from '@/context/notifications-context';
import { getErrorMessage } from '@/services/api-error';
import { notificationService } from '@/services/notification-service';
import type {
  NotificationPreferencesDto,
  UpdateNotificationPreferencesRequest,
} from '@/types/api';

type PreferenceKey = keyof UpdateNotificationPreferencesRequest;

const PREFERENCE_ITEMS: {
  key: PreferenceKey;
  title: string;
  description: string;
}[] = [
  {
    key: 'pushEnabled',
    title: 'Anlık Push Bildirimleri',
    description: 'Kapalıysa telefonuna push bildirimi gönderilmez; uygulama içi geçmiş korunur.',
  },
  {
    key: 'newMessageEnabled',
    title: 'Yeni Mesajlar',
    description: 'Bir kullanıcı sana mesaj gönderdiğinde bildirim al.',
  },
  {
    key: 'borrowRequestEnabled',
    title: 'Ödünç Talepleri ve Süreçleri',
    description: 'Yeni ödünç ihtiyaçları, talepler, onaylar ve iade adımları için bildirim al.',
  },
  {
    key: 'newListingEnabled',
    title: 'Yeni İlanlar',
    description: 'Kampüste yeni bir satılık veya kiralık ilan yayınlandığında haberdar ol.',
  },
  {
    key: 'listingFavoritedEnabled',
    title: 'Favori Bildirimleri',
    description: 'Bir öğrenci ilanını favorilerine eklediğinde bildirim al.',
  },
  {
    key: 'systemEnabled',
    title: 'Sistem Bildirimleri',
    description: 'Anlaşmazlık ve önemli hesap/sistem duyuruları için bildirim al.',
  },
];

export default function NotificationSettingsScreen() {
  const insets = useSafeAreaInsets();
  const { pushRegistrationStatus } = useNotifications();

  const [prefs, setPrefs] = useState<NotificationPreferencesDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadPreferences = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const data = await notificationService.getPreferences();
      setPrefs(data);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Bildirim tercihleri yüklenemedi.'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void loadPreferences();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [loadPreferences]);

  const handleToggle = async (key: PreferenceKey, nextValue: boolean) => {
    if (!prefs || isSaving) return;

    const previous = prefs;
    const optimistic: NotificationPreferencesDto = {
      ...prefs,
      [key]: nextValue,
    };
    setPrefs(optimistic);
    setIsSaving(true);

    try {
      const updated = await notificationService.updatePreferences({
        pushEnabled: optimistic.pushEnabled,
        newMessageEnabled: optimistic.newMessageEnabled,
        borrowRequestEnabled: optimistic.borrowRequestEnabled,
        newListingEnabled: optimistic.newListingEnabled,
        listingFavoritedEnabled: optimistic.listingFavoritedEnabled,
        systemEnabled: optimistic.systemEnabled,
      });
      setPrefs(updated);
    } catch (err) {
      setPrefs(previous);
      Alert.alert(
        'Kaydedilemedi',
        getErrorMessage(err, 'Bildirim tercihi güncellenirken bir hata oluştu.')
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/notifications');
    }
  };

  const statusNote =
    pushRegistrationStatus === 'permission_denied'
      ? 'Cihaz bildirim izni kapalı. Push bildirimleri için cihaz ayarlarından Vefalaş bildirimlerine izin ver.'
      : pushRegistrationStatus === 'expo_go_android_unsupported'
      ? 'Android Expo Go içinde uzak push bildirimleri desteklenmez; push testleri için Development Build kullanmalısın.'
      : pushRegistrationStatus === 'simulator_or_web'
      ? 'Push bildirimleri yalnızca fiziksel iOS/Android cihazlarda alınabilir.'
      : null;

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      <View style={[styles.header, { paddingTop: Math.max(insets.top + 10, 18) }]}>
        <TouchableOpacity style={styles.headerBtn} onPress={handleBack} accessibilityLabel="Geri">
          <AppIcon name="arrowLeft" size={18} color={BrandColors.onPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Bildirim Ayarları</Text>
        <View style={styles.headerSpacer} />
      </View>

      {isLoading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={BrandColors.primary} />
          <Text style={styles.mutedText}>Tercihler yükleniyor...</Text>
        </View>
      ) : errorMessage && !prefs ? (
        <View style={styles.centerBox}>
          <Text style={styles.errorText}>{errorMessage}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => void loadPreferences()}>
            <Text style={styles.retryBtnText}>Tekrar Dene</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom + 24, 32) },
          ]}>
          {statusNote && (
            <View style={styles.noticeCard}>
              <AppIcon name="bell" size={18} color={BrandColors.accentText} />
              <Text style={styles.noticeText}>{statusNote}</Text>
            </View>
          )}

          <View style={styles.cardGroup}>
            {PREFERENCE_ITEMS.map((item, idx) => {
              const value = prefs ? prefs[item.key] : true;
              const isMaster = item.key === 'pushEnabled';
              return (
                <View
                  key={item.key}
                  style={[
                    styles.row,
                    idx < PREFERENCE_ITEMS.length - 1 && styles.rowBorder,
                    isMaster && styles.masterRow,
                  ]}>
                  <View style={styles.rowText}>
                    <Text style={styles.rowTitle}>{item.title}</Text>
                    <Text style={styles.rowDescription}>{item.description}</Text>
                  </View>

                  <Switch
                    value={value}
                    onValueChange={(next) => void handleToggle(item.key, next)}
                    disabled={isSaving}
                    trackColor={{ false: '#CBD5E1', true: BrandColors.accent }}
                    thumbColor="#FFFFFF"
                  />
                </View>
              );
            })}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BrandColors.background,
  },
  header: {
    backgroundColor: BrandColors.primary,
    paddingHorizontal: 16,
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSpacer: {
    width: 38,
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.onPrimary,
  },
  scrollContent: {
    padding: 16,
    gap: 14,
  },
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: BrandColors.accentSoft,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#F7D7B5',
  },
  noticeText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    color: BrandColors.accentText,
  },
  cardGroup: {
    backgroundColor: BrandColors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BrandColors.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
    padding: 16,
  },
  masterRow: {
    backgroundColor: '#FFFDF9',
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: BrandColors.borderSubtle,
  },
  rowText: {
    flex: 1,
    gap: 3,
  },
  rowTitle: {
    fontSize: 15,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.text,
  },
  rowDescription: {
    fontSize: 12,
    lineHeight: 17,
    color: BrandColors.textMuted,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  mutedText: {
    fontSize: 14,
    fontFamily: BrandFonts.medium,
    color: BrandColors.textMuted,
  },
  errorText: {
    fontSize: 14,
    textAlign: 'center',
    color: BrandColors.danger,
  },
  retryBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: BrandColors.primary,
  },
  retryBtnText: {
    fontSize: 13,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.onPrimary,
  },
});
