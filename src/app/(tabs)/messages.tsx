import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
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
import { useMessaging } from '@/context/messaging-context';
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
    ensureRealtimeConnected,
  } = useMessaging();

  const [searchQuery, setSearchQuery] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);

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
        accessibilityLabel={`${item.otherParticipant.fullName} ile sohbet`}>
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
      <StatusBar style="dark" />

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

          {connectionState === 'connected' ? (
            <View style={styles.livePill}>
              <View style={styles.liveDot} />
              <Text style={styles.livePillText}>Canlı</Text>
            </View>
          ) : connectionState === 'reconnecting' || connectionState === 'connecting' ? (
            <View style={styles.reconnectingPill}>
              <Text style={styles.reconnectingPillText}>Bağlanıyor...</Text>
            </View>
          ) : null}
        </View>

        <Text style={styles.headerSubtitle}>
          İstanbul Üniversitesi içi gerçek zamanlı mesajlaşma
        </Text>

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
    </View>
  );
}

const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0A2540',
    letterSpacing: -0.4,
  },
  headerUnreadBadge: {
    backgroundColor: '#0F4C81',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  headerUnreadBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  headerCountBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  headerCountBadgeText: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '600',
  },
  livePill: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
  },
  livePillText: {
    color: '#047857',
    fontSize: 10,
    fontWeight: '700',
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
    fontWeight: '700',
  },
  headerSubtitle: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 4,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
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
});
