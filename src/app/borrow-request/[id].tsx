import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import {
  Alert,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/ui/app-icon';
import { getOrCreateConversationForListing } from '@/constants/messages-data';
import {
  getFavorites,
  isItemFavorite,
  MOCK_LISTINGS,
  subscribeFavorites,
  toggleFavorite,
} from '@/constants/mock-data';
import { isCurrentUser } from '@/constants/user';

export default function BorrowRequestDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string | string[] }>();
  const insets = useSafeAreaInsets();
  const requestId = Array.isArray(id) ? id[0] : id;

  const [favorites, setFavorites] = useState<Record<string, boolean>>(getFavorites());

  // Ödünç talebi verisini bul
  const request = requestId
    ? MOCK_LISTINGS.find(
        (item) => String(item.id) === String(requestId) && item.type === 'ODUNC_TALEBI'
      ) || MOCK_LISTINGS.find((item) => String(item.id) === String(requestId))
    : undefined;

  useEffect(() => {
    const unsubscribe = subscribeFavorites(() => {
      setFavorites(getFavorites());
    });
    return unsubscribe;
  }, []);

  const isFavorite = request ? isItemFavorite(request, favorites) : false;

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/borrow-requests');
    }
  };

  if (!request) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <StatusBar style="dark" />
        <View style={styles.notFoundCard}>
          <AppIcon name="close" size={32} color="#94A3B8" />
          <Text style={styles.notFoundTitle}>Talep Bulunamadı</Text>
          <Text style={styles.notFoundText}>
            Aradığınız ödünç talebi yayından kaldırılmış veya mevcut olmayabilir.
          </Text>
          <TouchableOpacity
            style={styles.backButton}
            onPress={handleBack}
            activeOpacity={0.8}
            accessibilityLabel="Geri Dön">
            <AppIcon name="arrow.left" size={16} color="#0A2540" />
            <Text style={styles.backButtonText}>Taleplere Dön</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const isOwnRequest = isCurrentUser(request.ownerId);

  const handleContactPress = () => {
    if (!request) return;
    if (isOwnRequest) {
      Alert.alert('Bilgi', 'Kendi ödünç talebinize mesaj gönderemezsiniz.');
      return;
    }
    const result = getOrCreateConversationForListing(request);
    if (!result.conversation) {
      Alert.alert('Bilgi', result.error || 'Bu talebe mesaj gönderilemiyor.');
      return;
    }
    router.push({
      pathname: '/chat/[id]',
      params: { id: result.conversation.id },
    });
  };

  const initials = request.userName
    ? request.userName
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : 'İÜ';

  return (
    <View style={styles.screenContainer}>
      <StatusBar style="dark" />

      {/* Üst Navigasyon */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top + 6, 14) }]}>
        <TouchableOpacity
          onPress={handleBack}
          style={styles.headerIconButton}
          activeOpacity={0.7}
          accessibilityLabel="Geri">
          <AppIcon name="arrow.left" size={18} color="#0A2540" />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>Talep Detayı</Text>

        <TouchableOpacity
          onPress={() => request && toggleFavorite(request.id, request.type)}
          style={styles.headerIconButton}
          activeOpacity={0.7}
          accessibilityLabel="Favori">
          <AppIcon
            name={isFavorite ? 'heart.fill' : 'heart'}
            size={18}
            color="#EF4444"
          />
        </TouchableOpacity>
      </View>

      {/* Kaydırılabilir İçerik */}
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 90, 110) },
        ]}
        showsVerticalScrollIndicator={false}
        style={styles.scrollView}>
        {/* Talep Sembol / Görsel Kartı */}
        <View style={[styles.photoCard, { backgroundColor: request.cardColor }]}>
          <View style={styles.typeBadge}>
            <Text style={styles.typeBadgeText}>ÖDÜNÇ TALEBİ</Text>
          </View>
          <AppIcon name={request.icon} size={64} color="#0A2540" />
          <View style={styles.categoryPhotoBadge}>
            <Text style={styles.categoryPhotoBadgeText}>{request.category}</Text>
          </View>
        </View>

        {/* Talep Başlık & Bilgi Özeti */}
        <View style={styles.summarySection}>
          <View style={styles.badgesRow}>
            <View style={styles.categoryBadge}>
              <Text style={styles.categoryBadgeText}>{request.category}</Text>
            </View>

            <View style={styles.statusBadge}>
              <View style={styles.statusDot} />
              <Text style={styles.statusBadgeText}>
                {request.status || 'Aktif Talep'}
              </Text>
            </View>
          </View>

          <Text style={styles.title}>{request.title}</Text>

          <View style={styles.metaRow}>
            {request.duration && (
              <View style={styles.metaItem}>
                <AppIcon name="clock" size={13} color="#0A2540" />
                <Text style={styles.metaTextHighlight}>
                  İhtiyaç Süresi: {request.duration}
                </Text>
              </View>
            )}

            <View style={styles.metaItem}>
              <AppIcon name="location" size={13} color="#64748B" />
              <Text style={styles.metaText}>{request.location}</Text>
            </View>
          </View>
        </View>

        <View style={styles.divider} />

        {/* Talep Açıklaması */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Talep Açıklaması</Text>
          <Text style={styles.descriptionText}>
            {request.borrowNotice ||
              'Bu ödünç talebi için öğrenci tarafından özel bir açıklama eklenmemiştir. Detaylı bilgi için öğrenciyle iletişime geçebilirsiniz.'}
          </Text>
        </View>

        <View style={styles.divider} />

        {/* Talep Detayları */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Talep Bilgileri</Text>
          <View style={styles.infoGrid}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Tür</Text>
              <Text style={styles.infoValue}>Ödünç Talebi (Ücretsiz Paylaşım)</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Kategori</Text>
              <Text style={styles.infoValue}>{request.category}</Text>
            </View>
            {request.duration && (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>İhtiyaç Süresi</Text>
                <Text style={styles.infoValue}>{request.duration}</Text>
              </View>
            )}
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Kampüs / Konum</Text>
              <Text style={styles.infoValue}>{request.location}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Durum</Text>
              <Text style={styles.infoValue}>{request.status || 'Aktif'}</Text>
            </View>
          </View>
        </View>

        <View style={styles.divider} />

        {/* Talep Sahibi Öğrenci */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Talep Sahibi</Text>
          <View style={styles.sellerCard}>
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarText}>{initials}</Text>
            </View>
            <View style={styles.sellerInfo}>
              <Text style={styles.sellerName}>{request.userName}</Text>
              <Text style={styles.sellerFaculty}>
                {request.userFaculty || 'İstanbul Üniversitesi'}
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Sabit Alt Buton (Öğrenciye Destek Ol veya Kendi Talebiniz) */}
      <View
        style={[
          styles.bottomBar,
          { paddingBottom: Math.max(insets.bottom + 8, 16) },
        ]}>
        {isOwnRequest ? (
          <View style={styles.ownRequestContainer}>
            <View style={styles.ownRequestBadge}>
              <AppIcon name="user" size={16} color="#0A2540" />
              <Text style={styles.ownRequestBadgeText}>Bu Sizin Ödünç Talebiniz</Text>
            </View>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.primaryActionButton}
            activeOpacity={0.85}
            onPress={handleContactPress}
            accessibilityLabel="Öğrenciye Destek Ol">
            <AppIcon name="handshake" size={18} color="#FFFFFF" />
            <Text style={styles.primaryActionButtonText}>Öğrenciye Destek Ol</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  centerContainer: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  notFoundCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    width: '100%',
    maxWidth: 340,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  notFoundTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 14,
    marginBottom: 8,
  },
  notFoundText: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  backButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0A2540',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerIconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0A2540',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
  },
  photoCard: {
    height: 200,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    marginBottom: 16,
  },
  typeBadge: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FCD34D',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  typeBadgeText: {
    color: '#92400E',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  categoryPhotoBadge: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  categoryPhotoBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '600',
  },
  summarySection: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  categoryBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
  },
  categoryBadgeText: {
    color: '#475569',
    fontSize: 11,
    fontWeight: '600',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#059669',
  },
  statusBadgeText: {
    color: '#047857',
    fontSize: 11,
    fontWeight: '700',
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    lineHeight: 26,
    letterSpacing: -0.3,
    marginBottom: 10,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 14,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  metaTextHighlight: {
    fontSize: 13,
    color: '#0A2540',
    fontWeight: '700',
  },
  metaText: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '500',
  },
  divider: {
    height: 1,
    backgroundColor: '#E2E8F0',
    marginVertical: 14,
  },
  section: {
    marginVertical: 2,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0A2540',
    marginBottom: 10,
  },
  descriptionText: {
    fontSize: 14,
    color: '#334155',
    lineHeight: 22,
    backgroundColor: '#FFFFFF',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  infoGrid: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  infoLabel: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '500',
  },
  infoValue: {
    fontSize: 13,
    color: '#0F172A',
    fontWeight: '600',
  },
  sellerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#0A2540',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  sellerInfo: {
    flex: 1,
  },
  sellerName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 2,
  },
  sellerFaculty: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingHorizontal: 16,
    paddingTop: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 8,
  },
  primaryActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0A2540',
    paddingVertical: 14,
    borderRadius: 14,
  },
  primaryActionButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  ownRequestContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
  },
  ownRequestBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  ownRequestBadgeText: {
    color: '#1D4ED8',
    fontSize: 14,
    fontWeight: '700',
  },
});
