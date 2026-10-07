import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import {
  Alert,
  Dimensions,
  Platform,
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

type BottomTabKey = 'home' | 'explore' | 'create' | 'messages' | 'profile';

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [activeTab, setActiveTab] = useState<BottomTabKey>('home');
  const [favorites, setFavorites] = useState<Record<string, boolean>>(getFavorites());

  useEffect(() => {
    const unsubscribe = subscribeFavorites(() => {
      setFavorites(getFavorites());
    });
    return unsubscribe;
  }, []);

  // 1. Ana sayfada SADECE SATILIK ilanlar gösterilir
  // Filtreleme sırası: 1) type === 'SATILIK'  2) Kategori filtresi  3) Arama filtresi
  const filteredListings = MOCK_LISTINGS.filter((item) => {
    // 1. Önce SATILIK kontrolü
    if (item.type !== 'SATILIK') return false;

    // 2. Kategori filtresi
    const matchesCategory =
      selectedCategory === 'all' ||
      item.category.toLowerCase() ===
        CATEGORIES.find((c) => c.id === selectedCategory)?.label.toLowerCase();
    if (!matchesCategory) return false;

    // 3. Arama filtresi
    const matchesSearch =
      searchQuery.trim() === '' ||
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.location.toLowerCase().includes(searchQuery.toLowerCase());

    return matchesSearch;
  });

  const handleTabPress = (tab: BottomTabKey) => {
    setActiveTab(tab);
    if (tab !== 'home') {
      const tabNames: Record<BottomTabKey, string> = {
        home: 'Ana Sayfa',
        explore: 'Keşfet',
        create: 'İlan Ver',
        messages: 'Mesajlar',
        profile: 'Profil',
      };
      if (Platform.OS !== 'web') {
        // Expo Go mobil dokunma geri bildirimi
      }
    }
  };

  const handleNotificationPress = () => {
    Alert.alert('Bildirimler', 'Henüz yeni bir bildiriminiz yok.');
  };

  const handleCreateListing = () => {
    Alert.alert(
      'İlan Ver',
      'Satılık ürün ilanı oluşturma ekranı yakında eklenecektir.'
    );
  };

  const favoriteCount = Object.values(favorites).filter(Boolean).length;

  return (
    <View style={styles.screenContainer}>
      <StatusBar style="dark" />

      {/* Kaydırılabilir Ana İçerik */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top + 8, 16),
            paddingBottom: Math.max(insets.bottom + 88, 100),
          },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        {/* 1. Header (IUShare + Subtitle + Favoriler & Bildirim Butonları) */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <View style={styles.headerTitleRow}>
              <Text style={styles.brandTitle}>IUShare</Text>
            </View>
            <Text style={styles.brandSubtitle}>
              Al, sat, paylaş.Kampüste buluş.
            </Text>
          </View>

          {/* Sağ Üst İkon Butonları: Favoriler + Bildirimler */}
          <View style={styles.headerRightActions}>
            {/* Favoriler Butonu */}
            <TouchableOpacity
              style={styles.headerIconButton}
              onPress={() => router.push('/favorites')}
              activeOpacity={0.7}
              accessibilityLabel="Favorilerim">
              <Text style={styles.headerHeartIcon}>
                {favoriteCount > 0 ? '❤️' : '🤍'}
              </Text>
              {favoriteCount > 0 && (
                <View style={styles.favoriteBadge}>
                  <Text style={styles.favoriteBadgeText}>{favoriteCount}</Text>
                </View>
              )}
            </TouchableOpacity>

            {/* Bildirimler Butonu */}
            <TouchableOpacity
              style={styles.headerIconButton}
              onPress={handleNotificationPress}
              activeOpacity={0.7}
              accessibilityLabel="Bildirimler">
              <Text style={styles.notificationIcon}>🔔</Text>
              <View style={styles.notificationBadgeDot} />
            </TouchableOpacity>
          </View>
        </View>

        {/* 2. Karşılama Alanı */}
        <View style={styles.welcomeSection}>
          <Text style={styles.welcomeGreeting}>Merhaba Miray 👋</Text>
          <Text style={styles.welcomeSubtext}>
            Bugün kampüste neler arıyorsun?
          </Text>
        </View>

        {/* 3. Arama Çubuğu */}
        <View style={styles.searchContainer}>
          <TextInput
            style={styles.searchInput}
            placeholder="İlanlarda ara..."
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={setSearchQuery}
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              onPress={() => setSearchQuery('')}
              style={styles.clearSearchButton}>
              <Text style={styles.clearSearchText}>✕</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* 4. Kampüs Paylaşımı Alanı (+ İlan Ver kaldırıldı, iki ayrı buton eklendi) */}
        <View style={styles.bannerContainer}>
          <View style={styles.bannerContent}>
            <View style={styles.bannerBadge}>
              <Text style={styles.bannerBadgeText}>KAMPÜS PAYLAŞIMI</Text>
            </View>
            <Text style={styles.bannerTitle}>
              İhtiyacın olanı bul veya ödünç talep et!
            </Text>
            <Text style={styles.bannerDescription}>
              Kitap, teknoloji veya ders notları; İÜ öğrencileri arasında güvenle paylaş.
            </Text>

            {/* İki Ayrı Aksiyon Butonu */}
            <View style={styles.bannerActionsRow}>
              <TouchableOpacity
                style={styles.bannerCreateButton}
                activeOpacity={0.85}
                onPress={() => router.push('/create-borrow-request')}>
                <Text style={styles.bannerCreateButtonText}>
                  Ödünç Talebi Oluştur
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.bannerViewButton}
                activeOpacity={0.85}
                onPress={() => router.push('/borrow-requests')}>
                <Text style={styles.bannerViewButtonText}>
                  Ödünç Taleplerini Gör
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* 5. Kategoriler (Yatay Kaydırılabilir Liste) */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Kategoriler</Text>
        </View>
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

        {/* 6. Öne Çıkan Satılık İlanlar */}
        <View style={styles.listingsHeader}>
          <View style={styles.listingsTitleGroup}>
            <Text style={styles.sectionTitle}>Öne Çıkan İlanlar</Text>
            <Text style={styles.listingsCountBadge}>
              {filteredListings.length} Satılık
            </Text>
          </View>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => setSelectedCategory('all')}>
            <Text style={styles.seeAllText}>Tümünü Gör</Text>
          </TouchableOpacity>
        </View>

        {/* SADECE Satılık İlan Kartları Listesi (2-Sütunlu Grid Layout) */}
        <View style={styles.listingsGrid}>
          {filteredListings.length === 0 ? (
            <View style={styles.emptyStateContainer}>
              <Text style={styles.emptyStateIcon}>🔎</Text>
              <Text style={styles.emptyStateTitle}>İlan Bulunamadı</Text>
              <Text style={styles.emptyStateSubtext}>
                Aradığınız kriterlere uygun satılık ilan bulunamadı. Lütfen başka bir
                kelime veya kategori deneyin.
              </Text>
            </View>
          ) : (
            filteredListings.map((listing) => {
              const isFavorite = !!favorites[listing.id];

              return (
                <View key={listing.id} style={styles.cardWrapper}>
                  <View style={styles.cardContainer}>
                    {/* Ürün Görseli / Placeholder Alanı */}
                    <View
                      style={[
                        styles.imagePlaceholder,
                        { backgroundColor: listing.cardColor },
                      ]}>
                      {/* Sol Üst: SADECE SATILIK Badge */}
                      <View style={styles.typeBadge}>
                        <Text style={styles.typeBadgeText}>SATILIK</Text>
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

                      {/* Görsel Sembolü */}
                      <Text style={styles.imageIconLarge}>{listing.icon}</Text>

                      {/* Kategori Etiketi */}
                      <View style={styles.categorySmallBadge}>
                        <Text style={styles.categorySmallBadgeText}>
                          {listing.category}
                        </Text>
                      </View>
                    </View>

                    {/* İlan İçerik Alanı */}
                    <View style={styles.cardContent}>
                      {/* Başlık */}
                      <Text
                        style={styles.cardTitle}
                        numberOfLines={2}
                        ellipsizeMode="tail">
                        {listing.title}
                      </Text>

                      {/* Fiyat Alanı */}
                      <View style={styles.priceRow}>
                        <Text style={styles.cardPrice}>{listing.price}</Text>
                      </View>

                      {/* Ayırıcı Çizgi */}
                      <View style={styles.cardDivider} />

                      {/* Alt Bilgiler: Konum ve Kullanıcı */}
                      <View style={styles.cardFooter}>
                        <View style={styles.footerRow}>
                          <Text
                            style={styles.metaLocation}
                            numberOfLines={1}>
                            {listing.location}
                          </Text>
                        </View>
                        <View style={styles.footerRow}>
                          <Text
                            style={styles.metaUser}
                            numberOfLines={1}>
                            {listing.userName}
                          </Text>
                        </View>
                      </View>
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* 7. Sabit Alt Navigation (5 Tab - Değişmedi) */}
      <View
        style={[
          styles.bottomNavContainer,
          { paddingBottom: Math.max(insets.bottom, 12) },
        ]}>
        <View style={styles.bottomNavInner}>
          {/* 1. Ana Sayfa */}
          <TouchableOpacity
            style={styles.navItem}
            activeOpacity={0.7}
            onPress={() => handleTabPress('home')}>
            <View
              style={[
                styles.navIconWrapper,
                activeTab === 'home' && styles.navIconWrapperActive,
              ]}>
              <Text style={styles.navIconText}>🏠</Text>
            </View>
            <Text
              style={[
                styles.navLabel,
                activeTab === 'home' && styles.navLabelActive,
              ]}>
              Ana Sayfa
            </Text>
            {activeTab === 'home' && <View style={styles.navActiveDot} />}
          </TouchableOpacity>

          {/* 2. Keşfet */}
          <TouchableOpacity
            style={styles.navItem}
            activeOpacity={0.7}
            onPress={() => handleTabPress('explore')}>
            <View
              style={[
                styles.navIconWrapper,
                activeTab === 'explore' && styles.navIconWrapperActive,
              ]}>
              <Text style={styles.navIconText}>🔍</Text>
            </View>
            <Text
              style={[
                styles.navLabel,
                activeTab === 'explore' && styles.navLabelActive,
              ]}>
              Keşfet
            </Text>
            {activeTab === 'explore' && <View style={styles.navActiveDot} />}
          </TouchableOpacity>

          {/* 3. İlan Ver (Merkez Vurgulu Buton) */}
          <TouchableOpacity
            style={styles.navCenterItem}
            activeOpacity={0.85}
            onPress={handleCreateListing}>
            <View style={styles.navCenterButton}>
              <Text style={styles.navCenterIcon}>➕</Text>
            </View>
            <Text style={styles.navCenterLabel}>İlan Ver</Text>
          </TouchableOpacity>

          {/* 4. Mesajlar */}
          <TouchableOpacity
            style={styles.navItem}
            activeOpacity={0.7}
            onPress={() => handleTabPress('messages')}>
            <View
              style={[
                styles.navIconWrapper,
                activeTab === 'messages' && styles.navIconWrapperActive,
              ]}>
              <Text style={styles.navIconText}>💬</Text>
              <View style={styles.navBadgeDot} />
            </View>
            <Text
              style={[
                styles.navLabel,
                activeTab === 'messages' && styles.navLabelActive,
              ]}>
              Mesajlar
            </Text>
            {activeTab === 'messages' && <View style={styles.navActiveDot} />}
          </TouchableOpacity>

          {/* 5. Profil */}
          <TouchableOpacity
            style={styles.navItem}
            activeOpacity={0.7}
            onPress={() => handleTabPress('profile')}>
            <View
              style={[
                styles.navIconWrapper,
                activeTab === 'profile' && styles.navIconWrapperActive,
              ]}>
              <Text style={styles.navIconText}>👤</Text>
            </View>
            <Text
              style={[
                styles.navLabel,
                activeTab === 'profile' && styles.navLabelActive,
              ]}>
              Profil
            </Text>
            {activeTab === 'profile' && <View style={styles.navActiveDot} />}
          </TouchableOpacity>
        </View>
      </View>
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

  /* 1. Header */
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: HORIZONTAL_PADDING,
    paddingBottom: 14,
  },
  headerLeft: {
    flex: 1,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: '#0A2540',
    letterSpacing: -0.5,
  },
  campusTag: {
    backgroundColor: '#0F4C81',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  campusTagText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  brandSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    fontWeight: '500',
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerIconButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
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
    position: 'relative',
  },
  headerHeartIcon: {
    fontSize: 18,
  },
  favoriteBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#EF4444',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  favoriteBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
  notificationIcon: {
    fontSize: 18,
  },
  notificationBadgeDot: {
    position: 'absolute',
    top: 9,
    right: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EF4444',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },

  /* 2. Karşılama Alanı */
  welcomeSection: {
    paddingHorizontal: HORIZONTAL_PADDING,
    marginTop: 4,
    marginBottom: 16,
  },
  welcomeGreeting: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  welcomeSubtext: {
    fontSize: 14,
    color: '#475569',
    marginTop: 3,
    fontWeight: '400',
  },

  /* 3. Arama Çubuğu */
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    marginHorizontal: HORIZONTAL_PADDING,
    paddingHorizontal: 14,
    height: 50,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
    marginBottom: 16,
  },
  searchIcon: {
    fontSize: 16,
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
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

  /* 4. Banner (Kampüs Paylaşımı) */
  bannerContainer: {
    marginHorizontal: HORIZONTAL_PADDING,
    marginBottom: 20,
    borderRadius: 18,
    backgroundColor: '#0A2540',
    overflow: 'hidden',
    shadowColor: '#0A2540',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 10,
    elevation: 4,
  },
  bannerContent: {
    padding: 18,
  },
  bannerBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    marginBottom: 8,
  },
  bannerBadgeText: {
    color: '#93C5FD',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  bannerTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 22,
    letterSpacing: -0.2,
  },
  bannerDescription: {
    color: '#CBD5E1',
    fontSize: 12,
    marginTop: 4,
    lineHeight: 17,
  },
  bannerActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  bannerCreateButton: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerCreateButtonText: {
    color: '#0A2540',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  bannerViewButton: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerViewButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },

  /* 5. Kategoriler (Ölçüleri Sabitlenmiş - Layout Zıplaması Önlenmiştir) */
  sectionHeader: {
    paddingHorizontal: HORIZONTAL_PADDING,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  categoriesScrollView: {
    marginBottom: 22,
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
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 2,
    elevation: 1,
  },
  categoryChipSelected: {
    backgroundColor: '#0A2540',
    borderColor: '#0A2540',
  },
  categoryIcon: {
    fontSize: 15,
  },
  categoryLabel: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
    color: '#334155',
  },
  categoryLabelSelected: {
    color: '#FFFFFF',
  },

  /* 6. Öne Çıkan Satılık İlanlar */
  listingsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: HORIZONTAL_PADDING,
    marginBottom: 14,
  },
  listingsTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  listingsCountBadge: {
    fontSize: 11,
    fontWeight: '600',
    color: '#047857',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  seeAllText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F4C81',
  },

  /* Grid Layout */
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

  /* İlan Kartı Görsel Alanı */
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
  categorySmallBadge: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  categorySmallBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '600',
  },

  /* Sadece SATILIK Badge */
  typeBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    zIndex: 2,
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  typeBadgeText: {
    color: '#047857',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },

  /* Favori Butonu */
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

  /* Kart Bilgileri */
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
  priceRow: {
    marginTop: 4,
    marginBottom: 4,
  },
  cardPrice: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0A2540',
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
  },

  /* 7. Alt Sabit Navigation */
  bottomNavContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 8,
  },
  bottomNavInner: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingTop: 8,
    paddingHorizontal: 8,
  },
  navItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    paddingVertical: 2,
  },
  navIconWrapper: {
    width: 32,
    height: 26,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  navIconWrapperActive: {
    transform: [{ scale: 1.08 }],
  },
  navIconText: {
    fontSize: 18,
  },
  navBadgeDot: {
    position: 'absolute',
    top: 0,
    right: 2,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#0F4C81',
  },
  navLabel: {
    fontSize: 10,
    fontWeight: '500',
    color: '#64748B',
    marginTop: 2,
  },
  navLabelActive: {
    color: '#0A2540',
    fontWeight: '700',
  },
  navActiveDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#0A2540',
    marginTop: 2,
  },

  /* Merkez "+ İlan Ver" Butonu */
  navCenterItem: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -16,
    paddingHorizontal: 4,
  },
  navCenterButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#0A2540',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#0A2540',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 5,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
  },
  navCenterIcon: {
    fontSize: 18,
    color: '#FFFFFF',
  },
  navCenterLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#0A2540',
    marginTop: 2,
  },
});
