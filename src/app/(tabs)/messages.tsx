import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/ui/app-icon';
import { resolveMediaUrl } from '@/config/api';
import { BrandColors, BrandFonts } from '@/constants/theme';
import { useMessaging } from '@/context/messaging-context';
import { getErrorMessage } from '@/services/api-error';
import {
  formatListingPrice,
  getInitials,
  LISTING_TYPE_SHORT_LABELS,
} from '@/services/listing-mapper';
import type { ConversationDto } from '@/types/api';

function formatConversationTime(isoDate?: string | null): string {
  if (!isoDate) return '';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (isSameDay) {
    return date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();

  if (isYesterday) {
    return 'Dün';
  }

  return date.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit' });
}

export default function MessagesScreen() {
  const insets = useSafeAreaInsets();
  const {
    conversations,
    totalUnreadCount,
    isLoadingConversations,
    conversationsError,
    connectionState,
    refreshConversations,
    deleteConversation,
    isDeletingConversation,
    ensureRealtimeConnected,
  } = useMessaging();

  const [searchQuery, setSearchQuery] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ConversationDto | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const normalizedQuery = searchQuery.trim().toLocaleLowerCase('tr-TR');

  const filteredConversations = useMemo(() => {
    if (!normalizedQuery) return conversations;
    return conversations.filter((conv) => {
      const nameMatch = conv.otherParticipant.fullName
        .toLocaleLowerCase('tr-TR')
        .includes(normalizedQuery);
      const listingMatch = conv.listing.title
        .toLocaleLowerCase('tr-TR')
        .includes(normalizedQuery);
      const msgMatch = (conv.lastMessagePreview ?? '')
        .toLocaleLowerCase('tr-TR')
        .includes(normalizedQuery);
      return nameMatch || listingMatch || msgMatch;
    });
  }, [conversations, normalizedQuery]);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([refreshConversations(), ensureRealtimeConnected()]);
    } finally {
      setIsRefreshing(false);
    }
  }, [refreshConversations, ensureRealtimeConnected]);

  const handleOpenChat = (conversationId: string) => {
    router.push({
      pathname: '/chat/[id]',
      params: { id: conversationId },
    });
  };

  const isDeletingTarget = deleteTarget ? isDeletingConversation(deleteTarget.id) : false;

  const handleConversationLongPress = (conversation: ConversationDto) => {
    setDeleteError(null);
    setDeleteTarget(conversation);
  };

  const handleCloseDeleteModal = () => {
    if (isDeletingTarget) return;
    setDeleteTarget(null);
    setDeleteError(null);
  };

  const handleConfirmDeleteConversation = async () => {
    if (!deleteTarget || isDeletingTarget) return;
    setDeleteError(null);
    try {
      await deleteConversation(deleteTarget.id);
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(getErrorMessage(err, 'Sohbet silinirken bir sorun oluştu.'));
    }
  };

  const renderConversationItem = ({ item }: { item: ConversationDto }) => {
    const hasUnread = item.unreadCount > 0;
    const initials = getInitials(item.otherParticipant.fullName);
    const avatarUri = resolveMediaUrl(item.otherParticipant.avatarUrl);
    const timeLabel = formatConversationTime(item.lastMessageAtUtc ?? item.createdAtUtc);

    const isBorrow = item.listing.type === 'BorrowNeed';
    const isRental = item.listing.type === 'Rent';
    const typeLabel = LISTING_TYPE_SHORT_LABELS[item.listing.type];
    const metaInfo = item.listing.isDeleted
      ? 'İlan kaldırılmış'
      : isBorrow
      ? item.listing.durationText
        ? `• ${item.listing.durationText}`
        : `• ${typeLabel}`
      : `• ${formatListingPrice({
          type: item.listing.type,
          price: item.listing.price,
          currency: item.listing.currency,
          isFree: item.listing.isFree,
          rentalPeriod: null,
        })}`;

    return (
      <TouchableOpacity
        style={[styles.conversationCard, hasUnread && styles.conversationCardUnread]}
        activeOpacity={0.78}
        onPress={() => handleOpenChat(item.id)}
        onLongPress={() => handleConversationLongPress(item)}
        delayLongPress={320}
        accessibilityLabel={`${item.otherParticipant.fullName} ile sohbet`}
        accessibilityHint="Sohbeti açmak için dokunun, silmek için basılı tutun">
        {/* Sol Avatar */}
        <View style={styles.avatarContainer}>
          {avatarUri ? (
            <Image source={{ uri: avatarUri }} style={styles.avatarImage} contentFit="cover" />
          ) : (
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarText}>{initials}</Text>
            </View>
          )}
          {hasUnread && <View style={styles.avatarUnreadBadge} />}
        </View>

        {/* Orta Bilgi */}
        <View style={styles.infoContainer}>
          <View style={styles.topRow}>
            <Text style={[styles.userName, hasUnread && styles.userNameBold]} numberOfLines={1}>
              {item.otherParticipant.fullName}
            </Text>
            <Text style={[styles.timeText, hasUnread && styles.timeTextBold]}>{timeLabel}</Text>
          </View>

          <View style={styles.listingTagRow}>
            <View
              style={[
                styles.listingPill,
                isBorrow && styles.listingPillOdunc,
                isRental && styles.listingPillKiralik,
              ]}>
              <AppIcon
                name={isBorrow ? 'clock' : isRental ? 'key' : 'tag'}
                size={11}
                color={isBorrow ? '#B45309' : isRental ? '#0F4C81' : '#0A2540'}
              />
              <Text
                style={[
                  styles.listingPillText,
                  isBorrow && styles.listingPillTextOdunc,
                  isRental && styles.listingPillTextKiralik,
                ]}
                numberOfLines={1}>
                {item.listing.title}
              </Text>
              <Text
                style={[styles.listingPillPrice, isBorrow && styles.listingPillPriceOdunc]}
                numberOfLines={1}>
                {metaInfo}
              </Text>
            </View>
          </View>

          <View style={styles.bottomRow}>
            <Text
              style={[
                styles.lastMessageText,
                hasUnread && styles.lastMessageUnread,
                !item.lastMessagePreview && styles.lastMessageEmpty,
              ]}
              numberOfLines={1}>
              {item.lastMessagePreview || 'Henüz mesaj yok'}
            </Text>
            {hasUnread && (
              <View style={styles.unreadCountBadge}>
                <Text style={styles.unreadCountText}>
                  {item.unreadCount > 99 ? '99+' : item.unreadCount}
                </Text>
              </View>
            )}
          </View>
        </View>

        <View style={styles.chevronContainer}>
          <AppIcon name="chevron.right" size={14} color="#94A3B8" />
        </View>
      </TouchableOpacity>
    );
  };

  const renderEmptyState = () => {
    if (isLoadingConversations && conversations.length === 0) {
      return (
        <View style={styles.emptyContainer}>
          <ActivityIndicator size="large" color="#0A2540" />
          <Text style={styles.loadingText}>Konuşmalarınız yükleniyor...</Text>
        </View>
      );
    }

    if (conversationsError && conversations.length === 0) {
      return (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconCircle}>
            <AppIcon name="info" size={30} color="#DC2626" />
          </View>
          <Text style={styles.emptyTitle}>Konuşmalar yüklenemedi</Text>
          <Text style={styles.emptySubtitle}>{conversationsError}</Text>
          <TouchableOpacity
            style={styles.emptyExploreButton}
            activeOpacity={0.85}
            onPress={() => void refreshConversations()}>
            <Text style={styles.emptyExploreButtonText}>Tekrar Dene</Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (normalizedQuery) {
      return (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconCircle}>
            <AppIcon name="search" size={30} color="#94A3B8" />
          </View>
          <Text style={styles.emptyTitle}>Sonuç bulunamadı</Text>
          <Text style={styles.emptySubtitle}>
            &ldquo;{searchQuery}&rdquo; aramasıyla eşleşen sohbet veya ilan bulunamadı.
          </Text>
          <TouchableOpacity
            style={styles.emptyClearSearchButton}
            activeOpacity={0.8}
            onPress={() => setSearchQuery('')}>
            <Text style={styles.emptyClearSearchText}>Aramayı Temizle</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return (
      <View style={styles.emptyContainer}>
        <View style={styles.emptyIconCircle}>
          <AppIcon name="chat" size={34} color="#94A3B8" />
        </View>
        <Text style={styles.emptyTitle}>Henüz mesajınız yok</Text>
        <Text style={styles.emptySubtitle}>
          İlan detay sayfasından satıcıyla veya ödünç talebi sahibiyle iletişime geçtiğinizde
          konuşmalarınız burada gerçek zamanlı olarak listelenecektir.
        </Text>
        <TouchableOpacity
          style={styles.emptyExploreButton}
          activeOpacity={0.85}
          onPress={() => router.navigate('/home')}>
          <AppIcon name="search" size={16} color="#FFFFFF" />
          <Text style={styles.emptyExploreButtonText}>İlanları Keşfet</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.screenContainer}>
      <StatusBar style="light" />

      {/* Header */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top + 8, 16) }]}>
        <View style={styles.headerTitleRow}>
          <Text style={styles.headerTitle}>Mesajlar</Text>
          {totalUnreadCount > 0 ? (
            <View style={styles.headerUnreadBadge}>
              <Text style={styles.headerUnreadBadgeText}>{totalUnreadCount} yeni</Text>
            </View>
          ) : (
            <View style={styles.headerCountBadge}>
              <Text style={styles.headerCountBadgeText}>
                {normalizedQuery
                  ? `${filteredConversations.length} sonuç`
                  : `${conversations.length} sohbet`}
              </Text>
            </View>
          )}

          {connectionState === 'reconnecting' || connectionState === 'connecting' ? (
            <View style={styles.reconnectingPill}>
              <Text style={styles.reconnectingPillText}>Bağlanıyor...</Text>
            </View>
          ) : null}
        </View>

        {/* Sohbet Arama */}
        <View style={styles.searchBar}>
          <AppIcon name="search" size={16} color="#64748B" />
          <TextInput
            style={styles.searchInput}
            placeholder="Sohbetlerde veya ilanlarda ara..."
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={setSearchQuery}
            returnKeyType="search"
            clearButtonMode="while-editing"
            selectionColor="#0A2540"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              onPress={() => setSearchQuery('')}
              style={styles.searchClearButton}
              accessibilityLabel="Aramayı Temizle">
              <AppIcon name="close" size={14} color="#64748B" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {conversationsError && conversations.length > 0 && (
        <View style={styles.inlineErrorBanner}>
          <Text style={styles.inlineErrorText}>{conversationsError}</Text>
          <TouchableOpacity onPress={() => void refreshConversations()}>
            <Text style={styles.inlineRetryText}>Yenile</Text>
          </TouchableOpacity>
        </View>
      )}

      <FlatList
        data={filteredConversations}
        keyExtractor={(item) => item.id}
        renderItem={renderConversationItem}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: Math.max(insets.bottom + 92, 108) },
          filteredConversations.length === 0 && styles.listContentEmpty,
        ]}
        ListEmptyComponent={renderEmptyState}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void handleRefresh()}
            tintColor="#0A2540"
            colors={['#0A2540']}
          />
        }
        showsVerticalScrollIndicator={false}
      />

      {/* Sohbet Silme Onay Penceresi */}
      <Modal
        visible={deleteTarget !== null}
        animationType="fade"
        transparent
        statusBarTranslucent
        onRequestClose={handleCloseDeleteModal}>
        <Pressable style={styles.deleteModalBackdrop} onPress={handleCloseDeleteModal}>
          <Pressable
            style={styles.deleteModalCard}
            onPress={() => {
              // Keep taps inside dialog from closing backdrop.
            }}>
            <View style={styles.deleteModalIconCircle}>
              <AppIcon name="trash" size={22} color={BrandColors.danger} />
            </View>

            <Text style={styles.deleteModalTitle}>Bu sohbeti silmek istediğine emin misin?</Text>

            {deleteTarget && (
              <View style={styles.deleteTargetSummary}>
                <Text style={styles.deleteTargetName} numberOfLines={1}>
                  {deleteTarget.otherParticipant.fullName}
                </Text>
                <Text style={styles.deleteTargetListing} numberOfLines={1}>
                  {deleteTarget.listing.title}
                </Text>
              </View>
            )}

            <Text style={styles.deleteModalDescription}>
              Sohbet kendi sohbet listenden kaldırılır. Karşı tarafın mesajları ve sohbeti etkilenmez.
            </Text>

            {deleteError && (
              <View style={styles.deleteErrorBanner}>
                <Text style={styles.deleteErrorText}>{deleteError}</Text>
              </View>
            )}

            <View style={styles.deleteModalActions}>
              <TouchableOpacity
                style={styles.deleteCancelButton}
                activeOpacity={0.78}
                disabled={isDeletingTarget}
                onPress={handleCloseDeleteModal}
                accessibilityRole="button"
                accessibilityLabel="Vazgeç">
                <Text style={styles.deleteCancelButtonText}>Vazgeç</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.deleteConfirmButton,
                  isDeletingTarget && styles.deleteConfirmButtonDisabled,
                ]}
                activeOpacity={0.85}
                disabled={isDeletingTarget}
                onPress={() => void handleConfirmDeleteConversation()}
                accessibilityRole="button"
                accessibilityLabel="Sohbeti Sil">
                {isDeletingTarget ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.deleteConfirmButtonText}>Sohbeti Sil</Text>
                )}
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
    backgroundColor: BrandColors.background,
  },
  header: {
    backgroundColor: BrandColors.primary,
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 22,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.onPrimary,
    letterSpacing: -0.3,
  },
  headerUnreadBadge: {
    backgroundColor: BrandColors.accent,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  headerUnreadBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontFamily: BrandFonts.semibold,
  },
  headerCountBadge: {
    backgroundColor: 'rgba(250, 246, 239, 0.16)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  headerCountBadgeText: {
    color: BrandColors.onPrimary,
    fontSize: 11,
    fontFamily: BrandFonts.medium,
  },
  reconnectingPill: {
    marginLeft: 'auto',
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  reconnectingPillText: {
    color: '#B45309',
    fontSize: 10,
    fontFamily: BrandFonts.semibold,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BrandColors.border,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 8 : 4,
    marginTop: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
    paddingVertical: 4,
    paddingHorizontal: 0,
  },
  searchClearButton: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  inlineErrorBanner: {
    marginHorizontal: 16,
    marginTop: 10,
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  inlineErrorText: {
    flex: 1,
    fontSize: 12,
    color: '#991B1B',
  },
  inlineRetryText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#DC2626',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 10,
  },
  listContentEmpty: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  conversationCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0A2540',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  conversationCardUnread: {
    backgroundColor: '#FFFFFF',
    borderColor: '#BFDBFE',
    borderLeftWidth: 3.5,
    borderLeftColor: '#0F4C81',
  },
  avatarContainer: {
    position: 'relative',
    marginRight: 12,
  },
  avatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#0A2540',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarImage: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#E2E8F0',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  avatarUnreadBadge: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#0F4C81',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  infoContainer: {
    flex: 1,
    marginRight: 8,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 4,
  },
  userName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0F172A',
    flex: 1,
    marginRight: 6,
  },
  userNameBold: {
    fontWeight: '700',
    color: '#0A2540',
  },
  timeText: {
    fontSize: 12,
    color: '#94A3B8',
    fontWeight: '500',
  },
  timeTextBold: {
    color: '#0F4C81',
    fontWeight: '600',
  },
  listingTagRow: {
    marginBottom: 6,
    flexDirection: 'row',
  },
  listingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    maxWidth: '96%',
  },
  listingPillOdunc: {
    backgroundColor: '#FEF3C7',
  },
  listingPillKiralik: {
    backgroundColor: '#EFF6FF',
  },
  listingPillText: {
    fontSize: 11,
    color: '#0A2540',
    fontWeight: '600',
    flexShrink: 1,
  },
  listingPillTextOdunc: {
    color: '#92400E',
  },
  listingPillTextKiralik: {
    color: '#0F4C81',
  },
  listingPillPrice: {
    fontSize: 11,
    color: '#059669',
    fontWeight: '700',
  },
  listingPillPriceOdunc: {
    color: '#B45309',
    fontWeight: '600',
  },
  bottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  lastMessageText: {
    fontSize: 13,
    color: '#64748B',
    flex: 1,
    marginRight: 8,
  },
  lastMessageUnread: {
    color: '#0F172A',
    fontWeight: '600',
  },
  lastMessageEmpty: {
    fontStyle: 'italic',
    color: '#94A3B8',
  },
  unreadCountBadge: {
    backgroundColor: '#0F4C81',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
    minWidth: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadCountText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  chevronContainer: {
    paddingLeft: 4,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingVertical: 48,
  },
  loadingText: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 12,
  },
  emptyIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0A2540',
    marginBottom: 8,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 20,
  },
  emptyExploreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#0A2540',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
  },
  emptyExploreButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  emptyClearSearchButton: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyClearSearchText: {
    color: '#0A2540',
    fontSize: 13,
    fontWeight: '600',
  },
  deleteModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.52)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  deleteModalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: BrandColors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: BrandColors.border,
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 20,
    alignItems: 'center',
    shadowColor: BrandColors.primary,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.16,
    shadowRadius: 20,
    elevation: 8,
  },
  deleteModalIconCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: BrandColors.dangerSoft,
    borderWidth: 1,
    borderColor: BrandColors.dangerBorder,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  deleteModalTitle: {
    fontSize: 17,
    lineHeight: 23,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
    textAlign: 'center',
  },
  deleteTargetSummary: {
    width: '100%',
    backgroundColor: BrandColors.background,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BrandColors.borderSubtle,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginTop: 12,
    alignItems: 'center',
    gap: 2,
  },
  deleteTargetName: {
    fontSize: 13.5,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
  deleteTargetListing: {
    fontSize: 12,
    fontFamily: BrandFonts.medium,
    color: BrandColors.textMuted,
  },
  deleteModalDescription: {
    fontSize: 13,
    lineHeight: 19,
    fontFamily: BrandFonts.medium,
    color: BrandColors.textMuted,
    textAlign: 'center',
    marginTop: 12,
  },
  deleteErrorBanner: {
    width: '100%',
    backgroundColor: BrandColors.dangerSoft,
    borderWidth: 1,
    borderColor: BrandColors.dangerBorder,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 12,
  },
  deleteErrorText: {
    fontSize: 12,
    fontFamily: BrandFonts.medium,
    color: BrandColors.danger,
    textAlign: 'center',
  },
  deleteModalActions: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
    marginTop: 20,
  },
  deleteCancelButton: {
    flex: 1,
    height: 46,
    borderRadius: 13,
    backgroundColor: BrandColors.background,
    borderWidth: 1,
    borderColor: BrandColors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteCancelButtonText: {
    fontSize: 14,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
  deleteConfirmButton: {
    flex: 1,
    height: 46,
    borderRadius: 13,
    backgroundColor: BrandColors.danger,
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteConfirmButtonDisabled: {
    opacity: 0.7,
  },
  deleteConfirmButtonText: {
    fontSize: 14,
    fontFamily: BrandFonts.semibold,
    color: '#FFFFFF',
  },
});
