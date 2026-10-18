import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import {
  FlatList,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AppTabs from '@/components/app-tabs';
import { AppIcon } from '@/components/ui/app-icon';
import {
  ChatConversation,
  CURRENT_USER_NAME,
  formatMessageTime,
  getConversations,
  subscribeConversations,
} from '@/constants/mock-data';

export default function MessagesScreen() {
  const insets = useSafeAreaInsets();
  const [conversations, setConversations] = useState<ChatConversation[]>(getConversations());
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const unsubscribe = subscribeConversations(() => {
      setConversations(getConversations());
    });
    return () => {
      unsubscribe();
    };
  }, []);

  const totalUnread = conversations.reduce((acc, conv) => acc + (conv.unreadCount || 0), 0);

  const normalizedQuery = searchQuery.trim().toLocaleLowerCase('tr-TR');
  const filteredConversations = conversations.filter((c) => {
    if (!normalizedQuery) return true;
    const nameMatch = c.otherUserName.toLocaleLowerCase('tr-TR').includes(normalizedQuery);
    const msgMatch = (c.lastMessage || '').toLocaleLowerCase('tr-TR').includes(normalizedQuery);
    const titleMatch = (c.listingTitle || '').toLocaleLowerCase('tr-TR').includes(normalizedQuery);
    return nameMatch || msgMatch || titleMatch;
  });

  const handleOpenChat = (conversationId: string) => {
    router.push({
      pathname: '/chat/[id]',
      params: { id: conversationId },
    });
  };

  const renderConversationItem = ({ item }: { item: ChatConversation }) => {
    const initials = item.otherUserName
      ? item.otherUserName
          .split(' ')
          .map((n) => n[0])
          .join('')
          .toUpperCase()
          .slice(0, 2)
      : 'İÜ';

    const hasUnread = item.unreadCount > 0;
    const formattedTime = formatMessageTime(item.lastMessageAt);

    return (
      <TouchableOpacity
        style={[styles.conversationCard, hasUnread && styles.conversationCardUnread]}
        activeOpacity={0.75}
        onPress={() => handleOpenChat(item.id)}
        accessibilityLabel={`${item.otherUserName} ile sohbet`}>
        {/* Sol Avatar */}
        <View style={styles.avatarContainer}>
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          {hasUnread && <View style={styles.avatarUnreadBadge} />}
        </View>

        {/* Orta Bilgi Alanı */}
        <View style={styles.infoContainer}>
          <View style={styles.topRow}>
            <Text style={[styles.userName, hasUnread && styles.userNameBold]} numberOfLines={1}>
              {item.otherUserName}
            </Text>
            <Text style={[styles.timeText, hasUnread && styles.timeTextBold]}>
              {formattedTime}
            </Text>
          </View>

          {/* İlgili İlan / Talep Etiketi */}
          {item.listingTitle && (() => {
            const isBorrow = item.listingType === 'ODUNC_TALEBI';
            const isRental = item.listingType === 'KIRALIK';
            const typeLabel = isBorrow ? 'Ödünç Talebi' : isRental ? 'Kiralık' : 'Satılık';
            const metaInfo = isBorrow
              ? item.listingDuration
                ? `• ${item.listingDuration}`
                : `• ${typeLabel}`
              : item.listingPrice
              ? `• ${item.listingPrice}`
              : `• ${typeLabel}`;

            return (
              <View style={styles.listingTagRow}>
                <View
                  style={[
                    styles.listingPill,
                    isBorrow && styles.listingPillOdunc,
                    isRental && styles.listingPillKiralik,
                  ]}>
                  <AppIcon
                    name={item.listingIcon || (isBorrow ? 'clock' : 'tag')}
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
                    {item.listingTitle}
                  </Text>
                  <Text
                    style={[
                      styles.listingPillPrice,
                      isBorrow && styles.listingPillPriceOdunc,
                    ]}>
                    {metaInfo}
                  </Text>
                </View>
              </View>
            );
          })()}

          {/* Son Mesaj ve Okunmamış Rozeti */}
          <View style={styles.bottomRow}>
            <Text
              style={[
                styles.lastMessageText,
                hasUnread && styles.lastMessageUnread,
                item.lastMessage === 'Henüz mesaj yok' && styles.lastMessageEmpty,
              ]}
              numberOfLines={1}>
              {item.lastMessage}
            </Text>
            {hasUnread && (
              <View style={styles.unreadCountBadge}>
                <Text style={styles.unreadCountText}>{item.unreadCount}</Text>
              </View>
            )}
          </View>
        </View>

        {/* Sağ Ok */}
        <View style={styles.chevronContainer}>
          <AppIcon name="chevron.right" size={14} color="#94A3B8" />
        </View>
      </TouchableOpacity>
    );
  };

  const renderEmptyState = () => {
    if (normalizedQuery) {
      return (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconCircle}>
            <AppIcon name="search" size={32} color="#94A3B8" />
          </View>
          <Text style={styles.emptyTitle}>Sonuç bulunamadı</Text>
          <Text style={styles.emptySubtitle}>
            "{searchQuery}" aramasıyla eşleşen herhangi bir sohbet veya ilan mesajı bulunamadı.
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
          <AppIcon name="chat" size={36} color="#94A3B8" />
        </View>
        <Text style={styles.emptyTitle}>Henüz mesajınız yok</Text>
        <Text style={styles.emptySubtitle}>
          Kampüsteki satıcılarla iletişime geçtiğinizde veya ilanlarınıza soru geldiğinde
          konuşmalarınız burada listelenecektir.
        </Text>
        <TouchableOpacity
          style={styles.emptyExploreButton}
          activeOpacity={0.85}
          onPress={() => router.push('/home')}>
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
          {totalUnread > 0 ? (
            <View style={styles.headerUnreadBadge}>
              <Text style={styles.headerUnreadBadgeText}>{totalUnread} yeni</Text>
            </View>
          ) : (
            <View style={styles.headerCountBadge}>
              <Text style={styles.headerCountBadgeText}>
                {normalizedQuery ? `${filteredConversations.length} sonuç` : `${conversations.length} sohbet`}
              </Text>
            </View>
          )}
        </View>
        <Text style={styles.headerSubtitle}>
          İstanbul Üniversitesi içi güvenli mesajlaşma
        </Text>

        {/* Sohbet Arama Çubuğu */}
        <View style={styles.searchBar}>
          <AppIcon name="search" size={16} color="#64748B" />
          <TextInput
            style={[
              styles.searchInput,
              Platform.OS === 'web' && ({ outlineStyle: 'none' } as any),
            ]}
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

      {/* Konuşmalar Listesi */}
      <FlatList
        data={filteredConversations}
        keyExtractor={(item) => item.id}
        renderItem={renderConversationItem}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: Math.max(insets.bottom + 84, 100) },
          filteredConversations.length === 0 && styles.listContentEmpty,
        ]}
        ListEmptyComponent={renderEmptyState}
        showsVerticalScrollIndicator={false}
      />

      {/* Alt Navigasyon Çubuğu */}
      <AppTabs activeTab="messages" />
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
    maxWidth: '92%',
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

  /* Boş Durum */
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingVertical: 48,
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
    shadowColor: '#0A2540',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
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
