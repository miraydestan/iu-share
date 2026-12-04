import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon, type AppIconName } from '@/components/ui/app-icon';
import { BrandColors, BrandFonts } from '@/constants/theme';
import { useNotifications } from '@/context/notifications-context';
import { getErrorMessage } from '@/services/api-error';
import type { NotificationDto, NotificationType } from '@/types/api';
import { requestDeleteAllNotifications } from '@/utils/notification-delete-all';
import { resolveNotificationNavigationTarget } from '@/utils/notification-navigation';

function formatRelativeTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';

  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60_000);
  if (diffMins < 1) return 'Az önce';
  if (diffMins < 60) return `${diffMins} dk önce`;

  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours} sa önce`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays} gün önce`;

  return date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
}

function getNotificationIcon(type: NotificationType): {
  name: AppIconName;
  color: string;
  bg: string;
} {
  switch (type) {
    case 'NewMessage':
      return { name: 'chat', color: BrandColors.primary, bg: BrandColors.primarySoft };
    case 'NewListing':
      return { name: 'tag', color: BrandColors.accentText, bg: BrandColors.accentSoft };
    case 'ListingFavorited':
      return { name: 'heart.fill', color: BrandColors.accent, bg: BrandColors.accentSoft };
    case 'BorrowNeedCreated':
    case 'BorrowRequestReceived':
    case 'BorrowRequestApproved':
    case 'BorrowHandedOver':
    case 'BorrowReturnRequested':
    case 'BorrowReturned':
      return { name: 'handshake', color: BrandColors.success, bg: BrandColors.successSoft };
    case 'BorrowRequestRejected':
    case 'BorrowRequestCancelled':
    case 'BorrowOverdue':
      return { name: 'close', color: BrandColors.danger, bg: BrandColors.dangerSoft };
    default:
      return { name: 'bell', color: BrandColors.primary, bg: BrandColors.primarySoft };
  }
}

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const {
    notifications,
    unreadCount,
    isLoading,
    isLoadingMore,
    isRefreshing,
    hasNextPage,
    errorMessage,
    refreshNotifications,
    loadMoreNotifications,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    deleteAllNotifications,
  } = useNotifications();

  const [isMarkingAll, setIsMarkingAll] = useState(false);
  const [isDeletingAll, setIsDeletingAll] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/home');
    }
  };

  const handleMarkAll = async () => {
    if (isMarkingAll || isDeletingAll || unreadCount === 0) return;
    setIsMarkingAll(true);
    try {
      await markAllAsRead();
    } catch (err) {
      Alert.alert('İşlem Başarısız', getErrorMessage(err, 'Bildirimler okundu işaretlenemedi.'));
    } finally {
      setIsMarkingAll(false);
    }
  };

  const handleDeleteAll = () => {
    requestDeleteAllNotifications({
      hasNotifications: notifications.length > 0,
      isBusy: isDeletingAll || isMarkingAll,
      showConfirm: (title, message, buttons) => {
        Alert.alert(title, message, buttons);
      },
      executeDeleteAll: deleteAllNotifications,
      setBusy: setIsDeletingAll,
      onSuccess: (message) => {
        Alert.alert('Başarılı', message);
      },
      onError: (err) => {
        Alert.alert('Silinemedi', getErrorMessage(err, 'Bildirimler silinemedi.'));
      },
    });
  };

  const handleOpenNotification = async (item: NotificationDto) => {
    if (!item.isRead) {
      void markAsRead(item.id).catch(() => {});
    }

    const target = resolveNotificationNavigationTarget({
      type: item.type,
      referenceType: item.referenceType,
      referenceId: item.referenceId,
    });

    if (target.pathname === '/notifications') {
      return;
    }

    router.push(target as Parameters<typeof router.push>[0]);
  };

  const handleDelete = (item: NotificationDto) => {
    if (busyId) return;
    setBusyId(item.id);
    void deleteNotification(item.id)
      .catch((err) => {
        Alert.alert('Silinemedi', getErrorMessage(err, 'Bildirim silinemedi.'));
      })
      .finally(() => {
        setBusyId(null);
      });
  };

  const renderItem = ({ item }: { item: NotificationDto }) => {
    const icon = getNotificationIcon(item.type);
    const isDeleting = busyId === item.id;

    return (
      <TouchableOpacity
        style={[styles.card, !item.isRead && styles.cardUnread]}
        activeOpacity={0.78}
        onPress={() => void handleOpenNotification(item)}
        accessibilityRole="button"
        accessibilityLabel={item.title}>
        <View style={[styles.iconCircle, { backgroundColor: icon.bg }]}>
          <AppIcon name={icon.name} size={18} color={icon.color} />
        </View>

        <View style={styles.cardBody}>
          <View style={styles.cardTitleRow}>
            <Text style={[styles.cardTitle, !item.isRead && styles.cardTitleUnread]} numberOfLines={1}>
              {item.title}
            </Text>
            {!item.isRead && <View style={styles.unreadDot} />}
          </View>

          <Text style={styles.cardMessage} numberOfLines={3}>
            {item.body}
          </Text>

          <Text style={styles.cardTime}>{formatRelativeTime(item.createdAtUtc)}</Text>
        </View>

        <TouchableOpacity
          style={styles.deleteButton}
          onPress={() => handleDelete(item)}
          disabled={isDeleting}
          hitSlop={8}
          accessibilityLabel="Bildirimi sil">
          {isDeleting ? (
            <ActivityIndicator size="small" color={BrandColors.textMuted} />
          ) : (
            <AppIcon name="trash" size={16} color={BrandColors.textMuted} />
          )}
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      <View style={[styles.header, { paddingTop: Math.max(insets.top + 10, 18) }]}>
        <TouchableOpacity style={styles.headerBtn} onPress={handleBack} accessibilityLabel="Geri">
          <AppIcon name="arrowLeft" size={18} color={BrandColors.onPrimary} />
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>Bildirimler</Text>
          {unreadCount > 0 && (
            <View style={styles.headerBadge}>
              <Text style={styles.headerBadgeText}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
            </View>
          )}
        </View>

        <TouchableOpacity
          style={styles.headerBtn}
          onPress={() => router.push('/notification-settings')}
          accessibilityLabel="Bildirim Ayarları">
          <AppIcon name="sliders" size={18} color={BrandColors.onPrimary} />
        </TouchableOpacity>
      </View>

      {notifications.length > 0 && (
        <View style={styles.toolbar}>
          <Text style={styles.toolbarText}>
            {unreadCount > 0 ? `${unreadCount} okunmamış bildirim` : `${notifications.length} bildirim`}
          </Text>
          <View style={styles.toolbarActions}>
            {unreadCount > 0 && (
              <TouchableOpacity
                style={styles.markAllBtn}
                onPress={() => void handleMarkAll()}
                disabled={isMarkingAll || isDeletingAll}
                activeOpacity={0.75}>
                {isMarkingAll ? (
                  <ActivityIndicator size="small" color={BrandColors.primary} />
                ) : (
                  <Text style={styles.markAllText}>Tümünü Okundu İşaretle</Text>
                )}
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.deleteAllBtn}
              onPress={handleDeleteAll}
              disabled={isDeletingAll || isMarkingAll}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Tümünü Sil">
              {isDeletingAll ? (
                <ActivityIndicator size="small" color={BrandColors.danger} />
              ) : (
                <Text style={styles.deleteAllText}>Tümünü Sil</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      )}

      {isLoading && notifications.length === 0 ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={BrandColors.primary} />
          <Text style={styles.mutedText}>Bildirimler yükleniyor...</Text>
        </View>
      ) : errorMessage && notifications.length === 0 ? (
        <View style={styles.centerBox}>
          <Text style={styles.errorText}>{errorMessage}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => void refreshNotifications()}>
            <Text style={styles.retryBtnText}>Tekrar Dene</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={[
            styles.listContent,
            notifications.length === 0 && styles.emptyListContent,
            { paddingBottom: Math.max(insets.bottom + 24, 32) },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => void refreshNotifications()}
              tintColor={BrandColors.primary}
            />
          }
          onEndReached={() => {
            if (hasNextPage && !isLoadingMore) {
              void loadMoreNotifications();
            }
          }}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            isLoadingMore ? (
              <View style={styles.footerLoader}>
                <ActivityIndicator size="small" color={BrandColors.primary} />
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <View style={styles.emptyIconCircle}>
                <AppIcon name="bell" size={28} color={BrandColors.primary} />
              </View>
              <Text style={styles.emptyTitle}>Henüz bildirimin yok</Text>
              <Text style={styles.emptySubtitle}>
                Yeni mesajlar, ödünç talepleri ve kampüsteki yeni paylaşımlar burada görünecek.
              </Text>
            </View>
          }
        />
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
  headerCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.onPrimary,
  },
  headerBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: BrandColors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBadgeText: {
    fontSize: 11,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.onAccent,
  },
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: BrandColors.surface,
    borderBottomWidth: 1,
    borderBottomColor: BrandColors.border,
  },
  toolbarText: {
    fontSize: 13,
    fontFamily: BrandFonts.medium,
    color: BrandColors.textMuted,
    flexShrink: 1,
  },
  toolbarActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    maxWidth: '100%',
  },
  markAllBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: BrandColors.primarySoft,
    maxWidth: '100%',
  },
  markAllText: {
    fontSize: 12,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
  deleteAllBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: BrandColors.dangerSoft,
    maxWidth: '100%',
  },
  deleteAllText: {
    fontSize: 12,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.danger,
  },
  listContent: {
    padding: 16,
    gap: 10,
  },
  emptyListContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: BrandColors.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: BrandColors.border,
  },
  cardUnread: {
    backgroundColor: '#FFFDF9',
    borderColor: BrandColors.accent,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: {
    flex: 1,
    gap: 4,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: {
    flex: 1,
    fontSize: 14,
    fontFamily: BrandFonts.medium,
    color: BrandColors.text,
  },
  cardTitleUnread: {
    fontFamily: BrandFonts.semibold,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: BrandColors.accent,
  },
  cardMessage: {
    fontSize: 13,
    lineHeight: 18,
    color: BrandColors.textBody,
  },
  cardTime: {
    fontSize: 11,
    color: BrandColors.textMuted,
    marginTop: 2,
  },
  deleteButton: {
    padding: 6,
    borderRadius: 8,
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
  footerLoader: {
    paddingVertical: 16,
    alignItems: 'center',
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    gap: 10,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: BrandColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 17,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.text,
  },
  emptySubtitle: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    color: BrandColors.textMuted,
  },
});
