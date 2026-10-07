import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import {
  Alert,
  Dimensions,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  CATEGORIES,
  MOCK_LISTINGS,
  getFavorites,
  subscribeFavorites,
  toggleFavorite,
} from '@/constants/mock-data';

export default function BorrowRequestsScreen() {
  const insets = useSafeAreaInsets();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [favorites, setFavorites] = useState<Record<string, boolean>>(getFavorites());

  useEffect(() => {
    const unsubscribe = subscribeFavorites(() => {
      setFavorites(getFavorites());
    });
    return unsubscribe;
  }, []);

  // Sadece ODUNC_TALEBI tipindeki ilanlar
  const borrowListings = MOCK_LISTINGS.filter((item) => {
    if (item.type !== 'ODUNC_TALEBI') return false;

    const matchesCategory =
      selectedCategory === 'all' ||
      item.category.toLowerCase() ===
        CATEGORIES.find((c) => c.id === selectedCategory)?.label.toLowerCase();
    if (!matchesCategory) return false;

    const matchesSearch =
      searchQuery.trim() === '' ||
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.location.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.borrowNotice &&
        item.borrowNotice.toLowerCase().includes(searchQuery.toLowerCase()));

    return matchesSearch;
  });

  const handleContactStudent = (studentName: string, title: string) => {
    Alert.alert(
      'İletişime Geç',
      `${studentName} adlı öğrenciye "${title}" talebi için mesaj gönderme özelliği yakında eklenecektir.`
    );
  };

  const handleCreateRequest = () => {
    router.push('/create-borrow-request');
  };

  const handleBack = () => {
    router.replace('/home');
  };

  return (
    <View style={styles.screenContainer}>
      <StatusBar style="dark" />

      {/* Kaydırılabilir İçerik */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top + 8, 16),
            paddingBottom: Math.max(insets.bottom + 24, 32),
          },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        {/* 1. Üst Başlık & Geri Butonu & Talep Oluştur Butonu */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={handleBack}
            activeOpacity={0.7}
            accessibilityLabel="Geri Dön">
            <Text style={styles.backButtonIcon}>←</Text>
          </TouchableOpacity>

          <View style={styles.headerTitleContainer}>
            <View style={styles.headerTitleRow}>
              <Text style={styles.headerTitle}>Ödünç Talepleri</Text>
              <View style={styles.badgeCount}>
                <Text style={styles.badgeCountText}>
                  {borrowListings.length} Talep
                </Text>
              </View>
            </View>
            <Text style={styles.headerSubtitle}>
              İÜ öğrencilerinin ihtiyaç duyduğu ürünleri keşfet.
            </Text>
          </View>

          <TouchableOpacity
            style={styles.headerAddButton}
            onPress={handleCreateRequest}
            activeOpacity={0.85}
            accessibilityLabel="Talep Oluştur">
            <Text style={styles.headerAddButtonText}>+ Talep</Text>
          </TouchableOpacity>
        </View>

        {/* 2. Bilgilendirme Kutusu */}
        <View style={styles.infoBanner}>
          <View style={styles.infoIconWrapper}>
            <Text style={styles.infoIconText}>🤝</Text>
          </View>
          <View style={styles.infoTextWrapper}>
            <Text style={styles.infoTitle}>Yardımlaşma & Paylaşım</Text>
            <Text style={styles.infoDescription}>
              Bu sayfadaki ilanlar, öğrencilerin geçici süreyle ihtiyaç duyduğu
              eşya talepleridir. Destek olmak istediğin öğrenciyle iletişime
              geçebilirsin.
            </Text>
          </View>
        </View>

        {/* 3. Arama Çubuğu */}
        <View style={styles.searchContainer}>
          <Text style={styles.searchIcon}>🔍</Text>
          <TextInput
            style={styles.searchInput}
            placeholder="Taleplerde ara..."
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={setSearchQuery}
            returnKeyType="search"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              onPress={() => setSearchQuery('')}
              style={styles.clearSearchButton}>
              <Text style={styles.clearSearchText}>✕</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* 4. Kategoriler */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoriesScrollContent}
          style={styles.categoriesScrollView}>
          {CATEGORIES.map((cat) => {
            const isSelected = selectedCategory === cat.id;
            return (
              <TouchableOpacity
                key={cat.id}
                style={[
                  styles.categoryChip,
                  isSelected && styles.categoryChipSelected,
                ]}
                onPress={() => setSelectedCategory(cat.id)}
                activeOpacity={0.75}>
                <Text style={styles.categoryIcon}>{cat.icon}</Text>
                <Text
                  style={[
                    styles.categoryLabel,
                    isSelected && styles.categoryLabelSelected,
                  ]}>
                  {cat.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* 5. Ödünç Talep Kartları (2-Sütunlu Grid) */}
        <View style={styles.listingsGrid}>
          {borrowListings.length === 0 ? (
            <View style={styles.emptyStateContainer}>
              <Text style={styles.emptyStateIcon}>🔎</Text>
              <Text style={styles.emptyStateTitle}>Talep Bulunamadı</Text>
              <Text style={styles.emptyStateSubtext}>
                Bu kategoride veya arama kriterinde henüz bir ödünç talebi
                bulunmuyor.
              </Text>
              <TouchableOpacity
                style={styles.createRequestButton}
                activeOpacity={0.85}
                onPress={handleCreateRequest}>
                <Text style={styles.createRequestButtonText}>
                  + Yeni Talep Oluştur
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            borrowListings.map((listing) => {
              const isFavorite = !!favorites[listing.id];

              return (
                <View key={listing.id} style={styles.cardWrapper}>
                  <View style={styles.cardContainer}>
                    {/* Görsel / İkon Placeholder Alanı */}
                    <View
                      style={[
                        styles.imagePlaceholder,
                        { backgroundColor: listing.cardColor },
                      ]}>
                      {/* Sol Üst: ÖDÜNÇ TALEBİ Badge */}
                      <View style={styles.borrowBadge}>
                        <Text style={styles.borrowBadgeText}>ÖDÜNÇ TALEBİ</Text>
                      </View>

                      {/* Sağ Üst: Favori Butonu */}
                      <TouchableOpacity
                        style={styles.favoriteButton}
                        activeOpacity={0.7}
                        onPress={() => toggleFavorite(listing.id)}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        accessibilityLabel="Favoriye Ekle">
                        <Text style={styles.favoriteIconText}>
                          {isFavorite ? '❤️' : '🤍'}
                        </Text>
                      </TouchableOpacity>

                      {/* Büyük İkon */}
                      <Text style={styles.imageIconLarge}>{listing.icon}</Text>

                      {/* Kategori Etiketi */}
                      <View style={styles.categoryBadge}>
                        <Text style={styles.categoryBadgeText}>
                          {listing.category}
                        </Text>
                      </View>
                    </View>

                    {/* Kart İçeriği */}
                    <View style={styles.cardContent}>
                      {/* Başlık */}
                      <Text
                        style={styles.cardTitle}
                        numberOfLines={2}
                        ellipsizeMode="tail">
                        {listing.title}
                      </Text>

                      {/* Fiyat Gösterilmez - Bunun Yerine Ödünç Bilgisi */}
                      <View style={styles.borrowNoticeBox}>
                        <Text style={styles.borrowNoticeTitle}>
                          Ödünç Talebi
                        </Text>
                        <Text style={styles.borrowNoticeDescription}>
                          {listing.borrowNotice ??
                            'Bir öğrencinin ürüne ihtiyacı var'}
                        </Text>
                      </View>

                      {/* Süre Bilgisi Varsa */}
                      {listing.duration && (
                        <View style={styles.durationBadge}>
                          <Text style={styles.durationText}>
                            ⏱️ Süre: {listing.duration}
                          </Text>
                        </View>
                      )}

                      {/* Ayırıcı */}
                      <View style={styles.cardDivider} />

                      {/* Alt Bilgiler: Konum ve Öğrenci Bilgisi */}
                      <View style={styles.cardFooter}>
                        <View style={styles.footerRow}>
                          <Text style={styles.metaIcon}>📍</Text>
                          <Text
                            style={styles.metaLocation}
                            numberOfLines={1}>
                            {listing.location}
                          </Text>
                        </View>
                        <View style={styles.footerRow}>
                          <Text style={styles.metaIcon}>👤</Text>
                          <Text
                            style={styles.metaUser}
                            numberOfLines={1}>
                            {listing.userName}
                          </Text>
                        </View>
                      </View>

                      {/* Destek Ol / İletişim Butonu */}
                      <TouchableOpacity
                        style={styles.contactButton}
                        activeOpacity={0.8}
                        onPress={() =>
                          handleContactStudent(listing.userName, listing.title)
                        }>
                        <Text style={styles.contactButtonText}>Destek Ol</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CARD_GAP = 12;
const HORIZONTAL_PADDING = 18;
const CARD_WIDTH = (SCREEN_WIDTH - HORIZONTAL_PADDING * 2 - CARD_GAP) / 2;

const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },

  /* Header */
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: HORIZONTAL_PADDING,
    marginBottom: 14,
    gap: 10,
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  backButtonIcon: {
    fontSize: 20,
    color: '#0A2540',
    fontWeight: '700',
  },
  headerTitleContainer: {
    flex: 1,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0A2540',
    letterSpacing: -0.4,
  },
  badgeCount: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  badgeCountText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B45309',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    lineHeight: 16,
  },
  headerAddButton: {
    backgroundColor: '#0A2540',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
  },
  headerAddButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },

  /* Bilgilendirme Kutusu */
  infoBanner: {
    flexDirection: 'row',
    backgroundColor: '#FFFBEB',
    marginHorizontal: HORIZONTAL_PADDING,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
    marginBottom: 16,
    alignItems: 'center',
    gap: 10,
  },
  infoIconWrapper: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FEF3C7',
    justifyContent: 'center',
    alignItems: 'center',
  },
  infoIconText: {
    fontSize: 18,
  },
  infoTextWrapper: {
    flex: 1,
  },
  infoTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#92400E',
  },
  infoDescription: {
    fontSize: 11,
    color: '#B45309',
    marginTop: 2,
    lineHeight: 15,
  },

  /* Arama */
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    marginHorizontal: HORIZONTAL_PADDING,
    paddingHorizontal: 14,
    height: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    marginBottom: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  searchIcon: {
    fontSize: 15,
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
    paddingVertical: 0,
  },
  clearSearchButton: {
    padding: 6,
  },
  clearSearchText: {
    color: '#94A3B8',
    fontSize: 14,
    fontWeight: '600',
  },

  /* Kategoriler (Ölçüleri Sabitlenmiş) */
  categoriesScrollView: {
    marginBottom: 16,
  },
  categoriesScrollContent: {
    paddingHorizontal: HORIZONTAL_PADDING,
    gap: 8,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 12,
    gap: 6,
  },
  categoryChipSelected: {
    backgroundColor: '#0A2540',
    borderColor: '#0A2540',
  },
  categoryIcon: {
    fontSize: 14,
  },
  categoryLabel: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    color: '#334155',
  },
  categoryLabelSelected: {
    color: '#FFFFFF',
  },

  /* Grid & Kartlar */
  listingsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: HORIZONTAL_PADDING,
    justifyContent: 'space-between',
  },
  cardWrapper: {
    width: CARD_WIDTH,
    marginBottom: CARD_GAP,
  },
  cardContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  imagePlaceholder: {
    height: 126,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  imageIconLarge: {
    fontSize: 42,
  },
  borrowBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    zIndex: 2,
  },
  borrowBadgeText: {
    color: '#B45309',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  favoriteButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 2,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 2,
  },
  favoriteIconText: {
    fontSize: 14,
  },
  categoryBadge: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  categoryBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '600',
  },
  cardContent: {
    padding: 10,
  },
  cardTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    lineHeight: 18,
    minHeight: 36,
  },
  borrowNoticeBox: {
    marginTop: 6,
    marginBottom: 4,
    backgroundColor: '#FFFBEB',
    paddingHorizontal: 6,
    paddingVertical: 5,
    borderRadius: 6,
    borderLeftWidth: 2.5,
    borderLeftColor: '#F59E0B',
  },
  borrowNoticeTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B45309',
  },
  borrowNoticeDescription: {
    fontSize: 10,
    color: '#78350F',
    marginTop: 2,
    lineHeight: 14,
  },
  durationBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: 'flex-start',
    marginBottom: 4,
  },
  durationText: {
    fontSize: 10,
    color: '#475569',
    fontWeight: '600',
  },
  cardDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 6,
  },
  cardFooter: {
    gap: 3,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaIcon: {
    fontSize: 10,
  },
  metaLocation: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
    flex: 1,
  },
  metaUser: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '600',
    flex: 1,
  },
  contactButton: {
    backgroundColor: '#0A2540',
    borderRadius: 8,
    paddingVertical: 6,
    alignItems: 'center',
    marginTop: 8,
  },
  contactButtonText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },

  /* Empty State */
  emptyStateContainer: {
    width: '100%',
    paddingVertical: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyStateIcon: {
    fontSize: 40,
    marginBottom: 10,
  },
  emptyStateTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  emptyStateSubtext: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
    paddingHorizontal: 20,
    lineHeight: 18,
    marginBottom: 16,
  },
  createRequestButton: {
    backgroundColor: '#0A2540',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  createRequestButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
