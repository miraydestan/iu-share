import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  ScrollView,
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
  CATEGORIES,
  MOCK_LISTINGS,
  getFavorites,
  subscribeFavorites,
  subscribeListings,
  toggleFavorite,
} from '@/constants/mock-data';

type ListingTypeTab = 'SATILIK' | 'KIRALIK';
export type PriceTypeFilter = 'Tümü' | 'Ücretli' | 'Ücretsiz';
export type ConditionFilter = 'Tümü' | 'Yeni' | 'İkinci el';
export type SortOption =
  | 'Önerilen'
  | 'En yeni'
  | 'Fiyat: düşükten yükseğe'
  | 'Fiyat: yüksekten düşüğe';

const SORT_OPTIONS: SortOption[] = [
  'Önerilen',
  'En yeni',
  'Fiyat: düşükten yükseğe',
  'Fiyat: yüksekten düşüğe',
];

const PRICE_TYPE_OPTIONS: PriceTypeFilter[] = ['Tümü', 'Ücretli', 'Ücretsiz'];
const CONDITION_OPTIONS: ConditionFilter[] = ['Tümü', 'Yeni', 'İkinci el'];

// Fiyat çözümleme ve karşılaştırma yardımcıları
function parseNumericPrice(priceStr?: string): number | null {
  if (!priceStr) return null;
  const lower = priceStr.toLowerCase();
  if (lower.includes('ücretsiz') || lower.includes('bedava')) return 0;
  const cleaned = priceStr.replace(/[^\d.,]/g, '').replace(',', '.');
  const num = parseFloat(cleaned);
  return isNaN(num) ? null : num;
}

function isListingFree(priceStr?: string): boolean {
  if (!priceStr || priceStr.trim() === '') return true;
  const lower = priceStr.toLowerCase();
  if (lower.includes('ücretsiz') || lower.includes('bedava')) return true;
  const num = parseNumericPrice(priceStr);
  return num === 0;
}

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const [selectedTypeTab, setSelectedTypeTab] = useState<ListingTypeTab>('SATILIK');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<string[]>(['Tümü']);
  const [priceType, setPriceType] = useState<PriceTypeFilter>('Tümü');
  const [condition, setCondition] = useState<ConditionFilter>('Tümü');
  const [sortOption, setSortOption] = useState<SortOption>('Önerilen');
  const [favorites, setFavorites] = useState<Record<string, boolean>>(getFavorites());

  // Modal görünürlükleri
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [isSortModalOpen, setIsSortModalOpen] = useState(false);

  // Filtre taslak (draft) state'leri
  const [draftCategories, setDraftCategories] = useState<string[]>(['Tümü']);
  const [draftPriceType, setDraftPriceType] = useState<PriceTypeFilter>('Tümü');
  const [draftCondition, setDraftCondition] = useState<ConditionFilter>('Tümü');
  const [draftSearchQuery, setDraftSearchQuery] = useState('');

  const [, setListingsVersion] = useState(0);

  useEffect(() => {
    const unsubscribeFavorites = subscribeFavorites(() => {
      setFavorites(getFavorites());
    });
    const unsubscribeListings = subscribeListings(() => {
      setListingsVersion((v) => v + 1);
    });
    return () => {
      unsubscribeFavorites();
      unsubscribeListings();
    };
  }, []);

  // Modal açılışında geçerli filtreleri taslağa aktar
  const openFilterModal = () => {
    setDraftCategories([...selectedCategories]);
    setDraftPriceType(priceType);
    setDraftCondition(condition);
    setDraftSearchQuery(searchQuery);
    setIsFilterModalOpen(true);
  };

  // Taslak kategori seçimi değiştirme
  const handleToggleDraftCategory = (catLabel: string) => {
    if (catLabel === 'Tümü') {
      setDraftCategories(['Tümü']);
      return;
    }

    let updated = draftCategories.filter((c) => c !== 'Tümü');
    if (updated.includes(catLabel)) {
      updated = updated.filter((c) => c !== catLabel);
      if (updated.length === 0) {
        updated = ['Tümü'];
      }
    } else {
      updated.push(catLabel);
    }
    setDraftCategories(updated);
  };

  // Taslak filtreleri varsayılana sıfırla
  const handleResetDraftFilters = () => {
    setDraftCategories(['Tümü']);
    setDraftPriceType('Tümü');
    setDraftCondition('Tümü');
    setDraftSearchQuery('');
  };

  // Filtreleri uygula ve kapat
  const handleApplyFilters = () => {
    setSelectedCategories(draftCategories);
    setPriceType(draftPriceType);
    setCondition(draftCondition);
    setSearchQuery(draftSearchQuery);
    setIsFilterModalOpen(false);
  };

  // Tüm aktif filtreleri temizle
  const handleClearAllActiveFilters = () => {
    setSelectedCategories(['Tümü']);
    setPriceType('Tümü');
    setCondition('Tümü');
    setSearchQuery('');
  };

  // Tek bir kategoriyi kaldır
  const removeSingleCategory = (catLabel: string) => {
    const updated = selectedCategories.filter((c) => c !== catLabel);
    if (updated.length === 0) {
      setSelectedCategories(['Tümü']);
    } else {
      setSelectedCategories(updated);
    }
  };

  // Aktif filtre sayısı hesaplama
  const isAllCategoriesSelected =
    selectedCategories.length === 0 ||
    (selectedCategories.length === 1 && selectedCategories[0] === 'Tümü');
  const categoryFilterCount = isAllCategoriesSelected ? 0 : selectedCategories.length;
  const priceFilterCount = priceType !== 'Tümü' ? 1 : 0;
  const conditionFilterCount = condition !== 'Tümü' ? 1 : 0;
  const searchFilterCount = searchQuery.trim() !== '' ? 1 : 0;
  const activeFiltersCount =
    categoryFilterCount + priceFilterCount + conditionFilterCount + searchFilterCount;

  // Filtrele butonu altındaki özet metin
  let filterSummaryText = 'Tümü';
  if (activeFiltersCount > 0) {
    if (
      categoryFilterCount > 0 &&
      priceFilterCount === 0 &&
      conditionFilterCount === 0 &&
      searchFilterCount === 0
    ) {
      filterSummaryText =
        selectedCategories.length === 1
          ? selectedCategories[0]
          : `${selectedCategories.length} Kategori`;
    } else if (activeFiltersCount === 1) {
      if (priceFilterCount > 0) filterSummaryText = priceType;
      else if (conditionFilterCount > 0) filterSummaryText = condition;
      else if (searchFilterCount > 0) filterSummaryText = `"${searchQuery.trim()}"`;
    } else {
      filterSummaryText = `${activeFiltersCount} filtre seçili`;
    }
  }

  // 1) İlan türü (SATILIK / KİRALIK), 2) Kategori (OR), 3) Fiyat türü, 4) Durum, 5) Arama
  const filteredListings = MOCK_LISTINGS.filter((item) => {
    // 1. İlan türü kontrolü
    if (selectedTypeTab === 'SATILIK' && item.type !== 'SATILIK') return false;
    if (selectedTypeTab === 'KIRALIK' && item.type !== 'KIRALIK') return false;

    // 2. Kategori filtresi (Çoklu seçim - OR mantığı)
    const matchesCategory =
      isAllCategoriesSelected ||
      selectedCategories.some((cat) => {
        const itemCat = item.category.trim().toLocaleLowerCase('tr-TR');
        const filterCat = cat.trim().toLocaleLowerCase('tr-TR');
        return itemCat === filterCat;
      });
    if (!matchesCategory) return false;

    // 3. Fiyat türü filtresi
    if (priceType === 'Ücretsiz') {
      if (!isListingFree(item.price)) return false;
    } else if (priceType === 'Ücretli') {
      if (isListingFree(item.price)) return false;
    }

    // 4. Ürün durumu filtresi
    if (condition !== 'Tümü') {
      if (item.condition !== condition) return false;
    }

    // 5. Arama filtresi (İlan başlığına göre arama - büyük/küçük harf duyarsız)
    const query = searchQuery.trim().toLocaleLowerCase('tr-TR');
    if (query !== '') {
      const titleMatches = item.title.toLocaleLowerCase('tr-TR').includes(query);
      if (!titleMatches) return false;
    }

    return true;
  });

  // Sıralama mantığı
  const sortedListings = [...filteredListings].sort((a, b) => {
    if (sortOption === 'En yeni') {
      const numA = parseInt(a.id, 10);
      const numB = parseInt(b.id, 10);
      if (!isNaN(numA) && !isNaN(numB)) {
        return numB - numA;
      }
      return b.id.localeCompare(a.id);
    }

    if (sortOption === 'Fiyat: düşükten yükseğe') {
      const priceA = parseNumericPrice(a.price);
      const priceB = parseNumericPrice(b.price);
      if (priceA === null && priceB === null) return 0;
      if (priceA === null) return 1;
      if (priceB === null) return -1;
      return priceA - priceB;
    }

    if (sortOption === 'Fiyat: yüksekten düşüğe') {
      const priceA = parseNumericPrice(a.price);
      const priceB = parseNumericPrice(b.price);
      if (priceA === null && priceB === null) return 0;
      if (priceA === null) return 1;
      if (priceB === null) return -1;
      return priceB - priceA;
    }

    // 'Önerilen'
    return 0;
  });

  const handleNotificationPress = () => {
    Alert.alert('Bildirimler', 'Henüz yeni bir bildiriminiz yok.');
  };

  const handleCreateListing = () => {
    router.push('/create-listing');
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
              <AppIcon
                name={favoriteCount > 0 ? 'heart.fill' : 'heart'}
                size={18}
                color={favoriteCount > 0 ? '#EF4444' : '#64748B'}
              />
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
              <AppIcon name="bell" size={18} color="#64748B" />
              <View style={styles.notificationBadgeDot} />
            </TouchableOpacity>
          </View>
        </View>

        {/* 2. Karşılama Alanı */}
        <View style={styles.welcomeSection}>
          <Text style={styles.welcomeGreeting}>Merhaba, Miray! </Text>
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

        {/* 3.1 İlan Türü Sekmeleri (SATILIK / KİRALIK) */}
        <View style={styles.typeTabsContainer}>
          <TouchableOpacity
            style={[
              styles.typeTabButton,
              selectedTypeTab === 'SATILIK' && styles.typeTabButtonActive,
            ]}
            onPress={() => setSelectedTypeTab('SATILIK')}
            activeOpacity={0.8}
            accessibilityLabel="Satılık İlanlar">
            <View style={styles.tabContentRow}>
              <AppIcon
                name="tag"
                size={14}
                color={selectedTypeTab === 'SATILIK' ? '#FFFFFF' : '#64748B'}
              />
              <Text
                style={[
                  styles.typeTabText,
                  selectedTypeTab === 'SATILIK' && styles.typeTabTextActive,
                ]}>
                SATILIK
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.typeTabButton,
              selectedTypeTab === 'KIRALIK' && styles.typeTabButtonActive,
            ]}
            onPress={() => setSelectedTypeTab('KIRALIK')}
            activeOpacity={0.8}
            accessibilityLabel="Kiralık İlanlar">
            <View style={styles.tabContentRow}>
              <AppIcon
                name="key"
                size={14}
                color={selectedTypeTab === 'KIRALIK' ? '#FFFFFF' : '#64748B'}
              />
              <Text
                style={[
                  styles.typeTabText,
                  selectedTypeTab === 'KIRALIK' && styles.typeTabTextActive,
                ]}>
                KİRALIK
              </Text>
            </View>
          </TouchableOpacity>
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

        {/* 5. Filtrele ve Sıralama Kontrolleri (Yan yana iki modern kontrol) */}
        <View style={styles.controlsRow}>
          {/* Filtrele Butonu */}
          <TouchableOpacity
            style={[
              styles.controlCard,
              activeFiltersCount > 0 && styles.controlCardActive,
            ]}
            onPress={openFilterModal}
            activeOpacity={0.75}
            accessibilityLabel="Filtrele">
            <View style={styles.controlTopRow}>
              <View style={styles.controlTitleGroup}>
                <AppIcon
                  name="sliders-horizontal"
                  size={15}
                  color={activeFiltersCount > 0 ? '#0A2540' : '#475569'}
                />
                <Text
                  style={[
                    styles.controlTitleText,
                    activeFiltersCount > 0 && styles.controlTitleTextActive,
                  ]}>
                  Filtrele
                </Text>
              </View>
              <View style={styles.controlTrailingGroup}>
                {activeFiltersCount > 0 && (
                  <View style={styles.filterCountBadge}>
                    <Text style={styles.filterCountBadgeText}>{activeFiltersCount}</Text>
                  </View>
                )}
                <AppIcon name="chevron.down" size={12} color="#94A3B8" />
              </View>
            </View>
            <Text
              style={[
                styles.controlValueText,
                activeFiltersCount > 0 && styles.controlValueTextActive,
              ]}
              numberOfLines={1}>
              {filterSummaryText}
            </Text>
          </TouchableOpacity>

          {/* Sıralama Butonu */}
          <TouchableOpacity
            style={[
              styles.controlCard,
              sortOption !== 'Önerilen' && styles.controlCardActive,
            ]}
            onPress={() => setIsSortModalOpen(true)}
            activeOpacity={0.75}
            accessibilityLabel="Sıralama">
            <View style={styles.controlTopRow}>
              <View style={styles.controlTitleGroup}>
                <AppIcon
                  name="arrow-up-down"
                  size={15}
                  color={sortOption !== 'Önerilen' ? '#0A2540' : '#475569'}
                />
                <Text
                  style={[
                    styles.controlTitleText,
                    sortOption !== 'Önerilen' && styles.controlTitleTextActive,
                  ]}>
                  Sıralama
                </Text>
              </View>
              <View style={styles.controlTrailingGroup}>
                <AppIcon name="chevron.down" size={12} color="#94A3B8" />
              </View>
            </View>
            <Text
              style={[
                styles.controlValueText,
                sortOption !== 'Önerilen' && styles.controlValueTextActive,
              ]}
              numberOfLines={1}>
              {sortOption}
            </Text>
          </TouchableOpacity>
        </View>

        {/* 5.1 Aktif Filtre Hapları (Pills) - Kullanıcı kolayca görebilir ve tek tıkla kaldırabilir */}
        {activeFiltersCount > 0 && (
          <View style={styles.activePillsContainer}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.activePillsScroll}>
              {/* Kategori Etiketleri */}
              {!isAllCategoriesSelected &&
                selectedCategories.map((catLabel) => (
                  <TouchableOpacity
                    key={catLabel}
                    style={styles.activePill}
                    onPress={() => removeSingleCategory(catLabel)}
                    activeOpacity={0.7}>
                    <Text style={styles.activePillText}>{catLabel}</Text>
                    <View style={styles.activePillClose}>
                      <Text style={styles.activePillCloseText}>✕</Text>
                    </View>
                  </TouchableOpacity>
                ))}

              {/* Fiyat Türü Etiketi */}
              {priceType !== 'Tümü' && (
                <TouchableOpacity
                  style={styles.activePill}
                  onPress={() => setPriceType('Tümü')}
                  activeOpacity={0.7}>
                  <Text style={styles.activePillText}>Fiyat: {priceType}</Text>
                  <View style={styles.activePillClose}>
                    <Text style={styles.activePillCloseText}>✕</Text>
                  </View>
                </TouchableOpacity>
              )}

              {/* Durum Etiketi */}
              {condition !== 'Tümü' && (
                <TouchableOpacity
                  style={styles.activePill}
                  onPress={() => setCondition('Tümü')}
                  activeOpacity={0.7}>
                  <Text style={styles.activePillText}>Durum: {condition}</Text>
                  <View style={styles.activePillClose}>
                    <Text style={styles.activePillCloseText}>✕</Text>
                  </View>
                </TouchableOpacity>
              )}

              {/* Arama Etiketi */}
              {searchQuery.trim() !== '' && (
                <TouchableOpacity
                  style={styles.activePill}
                  onPress={() => setSearchQuery('')}
                  activeOpacity={0.7}>
                  <Text style={styles.activePillText}>
                    Ara: &ldquo;{searchQuery.trim()}&rdquo;
                  </Text>
                  <View style={styles.activePillClose}>
                    <Text style={styles.activePillCloseText}>✕</Text>
                  </View>
                </TouchableOpacity>
              )}

              {/* Tümünü Temizle */}
              <TouchableOpacity
                style={styles.clearAllPill}
                onPress={handleClearAllActiveFilters}
                activeOpacity={0.7}>
                <Text style={styles.clearAllPillText}>Tümünü Temizle</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        )}

        {/* 6. İlanlar Başlığı & Sayaç */}
        <View style={styles.listingsHeader}>
          <View style={styles.listingsTitleGroup}>
            <Text style={styles.sectionTitle}>
              {selectedTypeTab === 'KIRALIK' ? 'Kiralık İlanlar' : 'Öne Çıkan İlanlar'}
            </Text>
            <Text
              style={[
                styles.listingsCountBadge,
                selectedTypeTab === 'KIRALIK' && styles.listingsCountBadgeKiralik,
              ]}>
              {sortedListings.length}{' '}
              {selectedTypeTab === 'KIRALIK' ? 'Kiralık' : 'Satılık'}
            </Text>
          </View>
          {activeFiltersCount > 0 && (
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={handleClearAllActiveFilters}>
              <Text style={styles.seeAllText}>Filtreleri Sıfırla</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* İlan Kartları Listesi (Tek Sütunlu Yatay Kart Düzeni) */}
        <View style={styles.listingsContainer}>
          {sortedListings.length === 0 ? (
            <View style={styles.emptyStateContainer}>
              <View style={styles.emptyStateIconWrapper}>
                <AppIcon name="search" size={28} color="#94A3B8" />
              </View>
              <Text style={styles.emptyStateTitle}>İlan Bulunamadı</Text>
              <Text style={styles.emptyStateSubtext}>
                {activeFiltersCount > 0
                  ? 'Seçtiğiniz filtre kriterlerine uygun ilan bulunamadı. Filtreleri değiştirerek veya temizleyerek tekrar deneyebilirsiniz.'
                  : selectedTypeTab === 'KIRALIK'
                  ? 'Aradığınız kriterlere uygun kiralık ilan bulunamadı.'
                  : 'Aradığınız kriterlere uygun satılık ilan bulunamadı.'}
              </Text>
              {activeFiltersCount > 0 && (
                <TouchableOpacity
                  style={styles.emptyResetButton}
                  onPress={handleClearAllActiveFilters}
                  activeOpacity={0.8}>
                  <Text style={styles.emptyResetButtonText}>Filtreleri Temizle</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            sortedListings.map((listing) => {
              const isFavorite = !!favorites[listing.id];

              return (
                <TouchableOpacity
                  key={listing.id}
                  style={styles.horizontalCard}
                  onPress={() =>
                    router.push({
                      pathname: '/listing/[id]',
                      params: { id: listing.id },
                    })
                  }
                  activeOpacity={0.85}
                  accessibilityLabel={`${listing.title}, ${listing.category}, ${listing.price || ''}`}>
                  {/* Sol Taraf: Ürün Fotoğrafı / Yer Tutucu (~108px Sabit Genişlik) */}
                  <View
                    style={[
                      styles.cardImageWrapper,
                      { backgroundColor: listing.cardColor || '#F8FAFC' },
                    ]}>
                    {/* Sol Üst: SATILIK / KİRALIK Rozeti */}
                    <View
                      style={[
                        styles.typeBadge,
                        listing.type === 'KIRALIK' && styles.typeBadgeKiralik,
                      ]}>
                      <Text
                        style={[
                          styles.typeBadgeText,
                          listing.type === 'KIRALIK' && styles.typeBadgeTextKiralik,
                        ]}>
                        {listing.type === 'KIRALIK' ? 'KİRALIK' : 'SATILIK'}
                      </Text>
                    </View>

                    {/* Görsel veya Kategori Simgesi */}
                    {listing.imageUrl ? (
                      <Image
                        source={{ uri: listing.imageUrl }}
                        style={styles.cardImage}
                        contentFit="cover"
                        accessibilityLabel={listing.title}
                      />
                    ) : (
                      <AppIcon name={listing.icon} size={36} color="#0A2540" />
                    )}
                  </View>

                  {/* Sağ / Orta Bölüm: İlan Bilgileri */}
                  <View style={styles.cardDetailsWrapper}>
                    {/* Üst Satır: Kategori Etiketi (Sol) & Favori Kalp Butonu (Sağ Üst) */}
                    <View style={styles.cardTopRow}>
                      <View style={styles.categoryBadge}>
                        <Text style={styles.categoryBadgeText} numberOfLines={1}>
                          {listing.category}
                        </Text>
                      </View>

                      {/* Sağ Üst Köşe: Favori Kalp Butonu */}
                      <TouchableOpacity
                        style={styles.cardFavoriteButton}
                        activeOpacity={0.7}
                        onPress={() => toggleFavorite(listing.id)}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        accessibilityLabel={isFavorite ? 'Favorilerden Çıkar' : 'Favorilere Ekle'}>
                        <AppIcon
                          name={isFavorite ? 'heart.fill' : 'heart'}
                          size={16}
                          color={isFavorite ? '#EF4444' : '#94A3B8'}
                        />
                      </TouchableOpacity>
                    </View>

                    {/* İlan Başlığı (En fazla 2 satır) */}
                    <Text
                      style={styles.cardTitle}
                      numberOfLines={2}
                      ellipsizeMode="tail">
                      {listing.title}
                    </Text>

                    {/* Ürün Durumu ve Kısa Ek Bilgiler */}
                    <View style={styles.metaRow}>
                      {listing.condition && (
                        <View style={styles.conditionBadge}>
                          <Text style={styles.conditionBadgeText}>
                            {listing.condition}
                          </Text>
                        </View>
                      )}

                      {listing.type === 'KIRALIK' && listing.duration && (
                        <View style={styles.durationBadge}>
                          <AppIcon name="clock" size={10} color="#475569" />
                          <Text style={styles.durationText}>{listing.duration}</Text>
                        </View>
                      )}

                      <View style={styles.locationBadge}>
                        <AppIcon name="location" size={10} color="#64748B" />
                        <Text style={styles.locationText} numberOfLines={1}>
                          {listing.location}
                        </Text>
                      </View>
                    </View>

                    {/* Alt Bölüm: Belirgin Fiyat */}
                    <View style={styles.cardPriceRow}>
                      {isListingFree(listing.price) ? (
                        <Text style={styles.freePriceText}>Ücretsiz</Text>
                      ) : (
                        <Text style={styles.cardPriceText}>
                          {listing.price
                            ? listing.type === 'KIRALIK' &&
                              listing.rentalPeriod &&
                              !listing.price.includes('/')
                              ? `${listing.price} / ${listing.rentalPeriod}`
                              : listing.price
                            : 'Fiyat Belirtilmedi'}
                        </Text>
                      )}
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* 7. Sabit Alt Navigation (AppTabs bileşeni) */}
      <AppTabs activeTab="home" onCreateListing={handleCreateListing} />

      {/* 8. Filtreleme Modalı / Paneli */}
      <Modal
        visible={isFilterModalOpen}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setIsFilterModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={styles.modalDismissArea}
            activeOpacity={1}
            onPress={() => setIsFilterModalOpen(false)}
          />
          <View
            style={[
              styles.filterModalContainer,
              { paddingBottom: Math.max(insets.bottom, 16) },
            ]}>
            {/* Modal Tutamaç (Handle) */}
            <View style={styles.modalHandleBar} />

            {/* Modal Başlık Satırı */}
            <View style={styles.modalHeaderRow}>
              <View style={styles.modalHeaderTitleGroup}>
                <AppIcon name="sliders-horizontal" size={18} color="#0A2540" />
                <Text style={styles.modalTitle}>Filtreler</Text>
              </View>
              <TouchableOpacity
                onPress={() => setIsFilterModalOpen(false)}
                style={styles.modalCloseButton}
                activeOpacity={0.7}
                accessibilityLabel="Kapat">
                <Text style={styles.modalCloseText}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Modal Kaydırılabilir Filtre Seçenekleri */}
            <ScrollView
              style={styles.filterModalScrollView}
              contentContainerStyle={styles.filterModalScrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled">
              {/* Bölüm 1: Kategori Filtresi (Çoklu Seçim & Kaydırılabilir Alan) */}
              <View style={styles.filterSection}>
                <View style={styles.filterSectionHeader}>
                  <Text style={styles.filterSectionTitle}>Kategori</Text>
                  <Text style={styles.filterSectionSubtitle}>
                    Çoklu seçim yapılabilir
                  </Text>
                </View>

                {/* Kaydırılabilir Kategori Kutusu */}
                <View style={styles.categoriesScrollBox}>
                  <ScrollView
                    nestedScrollEnabled={true}
                    showsVerticalScrollIndicator={true}
                    style={styles.categoriesInnerScroll}>
                    {CATEGORIES.map((cat) => {
                      const isSelected =
                        cat.label === 'Tümü'
                          ? draftCategories.includes('Tümü')
                          : draftCategories.includes(cat.label);

                      return (
                        <TouchableOpacity
                          key={cat.id}
                          style={[
                            styles.categoryOptionRow,
                            isSelected && styles.categoryOptionRowSelected,
                          ]}
                          onPress={() => handleToggleDraftCategory(cat.label)}
                          activeOpacity={0.7}>
                          <View style={styles.categoryOptionLeft}>
                            <AppIcon
                              name={cat.icon}
                              size={15}
                              color={isSelected ? '#0A2540' : '#64748B'}
                            />
                            <Text
                              style={[
                                styles.categoryOptionName,
                                isSelected && styles.categoryOptionNameSelected,
                              ]}>
                              {cat.label}
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.categoryCheckbox,
                              isSelected && styles.categoryCheckboxSelected,
                            ]}>
                            {isSelected && (
                              <AppIcon name="check" size={12} color="#FFFFFF" />
                            )}
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              </View>

              {/* Bölüm 2: Fiyat Türü Filtresi */}
              <View style={styles.filterSection}>
                <Text style={styles.filterSectionTitle}>Fiyat Türü</Text>
                <View style={styles.segmentedOptionsRow}>
                  {PRICE_TYPE_OPTIONS.map((opt) => {
                    const isSelected = draftPriceType === opt;
                    return (
                      <TouchableOpacity
                        key={opt}
                        style={[
                          styles.segmentButton,
                          isSelected && styles.segmentButtonSelected,
                        ]}
                        onPress={() => setDraftPriceType(opt)}
                        activeOpacity={0.75}>
                        <Text
                          style={[
                            styles.segmentButtonText,
                            isSelected && styles.segmentButtonTextSelected,
                          ]}>
                          {opt}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Bölüm 3: Ürün Durumu Filtresi */}
              <View style={styles.filterSection}>
                <Text style={styles.filterSectionTitle}>Ürün Durumu</Text>
                <View style={styles.segmentedOptionsRow}>
                  {CONDITION_OPTIONS.map((opt) => {
                    const isSelected = draftCondition === opt;
                    return (
                      <TouchableOpacity
                        key={opt}
                        style={[
                          styles.segmentButton,
                          isSelected && styles.segmentButtonSelected,
                        ]}
                        onPress={() => setDraftCondition(opt)}
                        activeOpacity={0.75}>
                        <Text
                          style={[
                            styles.segmentButtonText,
                            isSelected && styles.segmentButtonTextSelected,
                          ]}>
                          {opt}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Bölüm 4: İlan Başlığında Ara */}
              <View style={styles.filterSection}>
                <Text style={styles.filterSectionTitle}>İlan Başlığında Ara</Text>
                <View style={styles.modalSearchBox}>
                  <AppIcon name="search" size={16} color="#94A3B8" />
                  <TextInput
                    style={styles.modalSearchTextInput}
                    placeholder="Örn: Ders Notu, Calculus, Mont..."
                    placeholderTextColor="#94A3B8"
                    value={draftSearchQuery}
                    onChangeText={setDraftSearchQuery}
                    returnKeyType="search"
                  />
                  {draftSearchQuery.length > 0 && (
                    <TouchableOpacity
                      onPress={() => setDraftSearchQuery('')}
                      style={styles.modalSearchClear}>
                      <Text style={styles.modalSearchClearText}>✕</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            </ScrollView>

            {/* Modal Alt Butonları (Temizle & Sonuçları Göster) */}
            <View style={styles.modalFooterRow}>
              <TouchableOpacity
                style={styles.modalResetButton}
                onPress={handleResetDraftFilters}
                activeOpacity={0.75}>
                <Text style={styles.modalResetButtonText}>Temizle</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalApplyButton}
                onPress={handleApplyFilters}
                activeOpacity={0.85}>
                <Text style={styles.modalApplyButtonText}>Sonuçları Göster</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 9. Sıralama Modalı / Menüsü */}
      <Modal
        visible={isSortModalOpen}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setIsSortModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={styles.modalDismissArea}
            activeOpacity={1}
            onPress={() => setIsSortModalOpen(false)}
          />
          <View
            style={[
              styles.sortModalContainer,
              { paddingBottom: Math.max(insets.bottom, 20) },
            ]}>
            {/* Tutamaç */}
            <View style={styles.modalHandleBar} />

            {/* Başlık Satırı */}
            <View style={styles.modalHeaderRow}>
              <View style={styles.modalHeaderTitleGroup}>
                <AppIcon name="arrow-up-down" size={18} color="#0A2540" />
                <Text style={styles.modalTitle}>Sıralama Seçenekleri</Text>
              </View>
              <TouchableOpacity
                onPress={() => setIsSortModalOpen(false)}
                style={styles.modalCloseButton}
                activeOpacity={0.7}
                accessibilityLabel="Kapat">
                <Text style={styles.modalCloseText}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Sıralama Seçenekleri Listesi */}
            <View style={styles.sortOptionsList}>
              {SORT_OPTIONS.map((opt) => {
                const isSelected = sortOption === opt;
                return (
                  <TouchableOpacity
                    key={opt}
                    style={[
                      styles.sortOptionItem,
                      isSelected && styles.sortOptionItemSelected,
                    ]}
                    onPress={() => {
                      setSortOption(opt);
                      setIsSortModalOpen(false);
                    }}
                    activeOpacity={0.7}>
                    <Text
                      style={[
                        styles.sortOptionLabel,
                        isSelected && styles.sortOptionLabelSelected,
                      ]}>
                      {opt}
                    </Text>
                    {isSelected && (
                      <AppIcon name="check" size={16} color="#0A2540" />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const HORIZONTAL_PADDING = 18;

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

  /* 3.1 İlan Türü Sekmeleri (SATILIK / KİRALIK / ÖDÜNÇ) */
  typeTabsContainer: {
    flexDirection: 'row',
    marginHorizontal: HORIZONTAL_PADDING,
    backgroundColor: '#F1F5F9',
    borderRadius: 14,
    padding: 4,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  typeTabButton: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeTabButtonActive: {
    backgroundColor: '#0A2540',
    shadowColor: '#0A2540',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 4,
    elevation: 2,
  },
  typeTabText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.2,
  },
  typeTabTextActive: {
    color: '#FFFFFF',
  },
  tabContentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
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

  /* 5. Filtrele ve Sıralama Kontrolleri */
  controlsRow: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: HORIZONTAL_PADDING,
    marginBottom: 14,
  },
  controlCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    paddingVertical: 10,
    paddingHorizontal: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  controlCardActive: {
    borderColor: '#0A2540',
    backgroundColor: '#FAFCFF',
  },
  controlTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 5,
  },
  controlTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  controlTitleText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  controlTitleTextActive: {
    color: '#0A2540',
  },
  controlTrailingGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  filterCountBadge: {
    backgroundColor: '#0A2540',
    borderRadius: 9,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterCountBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  controlValueText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  controlValueTextActive: {
    color: '#0A2540',
    fontWeight: '600',
  },

  /* 5.1 Aktif Filtre Hapları */
  activePillsContainer: {
    marginBottom: 14,
  },
  activePillsScroll: {
    paddingHorizontal: HORIZONTAL_PADDING,
    gap: 8,
    alignItems: 'center',
  },
  activePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    paddingVertical: 5,
    paddingLeft: 10,
    paddingRight: 8,
    borderRadius: 20,
    gap: 6,
  },
  activePillText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#1E40AF',
  },
  activePillClose: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#DBEAFE',
    justifyContent: 'center',
    alignItems: 'center',
  },
  activePillCloseText: {
    fontSize: 8,
    color: '#1E40AF',
    fontWeight: '800',
  },
  clearAllPill: {
    paddingVertical: 5,
    paddingHorizontal: 10,
  },
  clearAllPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#EF4444',
  },

  /* Kart İçi Durum Rozeti */
  conditionMiniBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginLeft: 6,
  },
  conditionMiniBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#475569',
  },

  /* Boş Durum Sıfırlama Butonu */
  emptyResetButton: {
    marginTop: 14,
    backgroundColor: '#0A2540',
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 10,
  },
  emptyResetButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },

  /* Modallar Genel */
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalDismissArea: {
    flex: 1,
  },
  modalHandleBar: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 14,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  modalHeaderTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0A2540',
  },
  modalCloseButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalCloseText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748B',
  },

  /* Filtre Paneli (Modal) */
  filterModalContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '85%',
    paddingTop: 12,
    paddingHorizontal: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 8,
  },
  filterModalScrollView: {
    maxHeight: 460,
  },
  filterModalScrollContent: {
    paddingBottom: 10,
  },
  filterSection: {
    marginBottom: 18,
  },
  filterSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 8,
  },
  filterSectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 8,
  },
  filterSectionSubtitle: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  categoriesScrollBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    maxHeight: 180,
    overflow: 'hidden',
  },
  categoriesInnerScroll: {
    paddingVertical: 2,
  },
  categoryOptionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  categoryOptionRowSelected: {
    backgroundColor: '#F0F4F8',
  },
  categoryOptionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  categoryOptionName: {
    fontSize: 13,
    color: '#334155',
    fontWeight: '500',
  },
  categoryOptionNameSelected: {
    color: '#0A2540',
    fontWeight: '700',
  },
  categoryCheckbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  categoryCheckboxSelected: {
    backgroundColor: '#0A2540',
    borderColor: '#0A2540',
  },
  segmentedOptionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  segmentButton: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentButtonSelected: {
    backgroundColor: '#0A2540',
    borderColor: '#0A2540',
  },
  segmentButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  segmentButtonTextSelected: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  modalSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    gap: 8,
  },
  modalSearchTextInput: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
    paddingVertical: 0,
  },
  modalSearchClear: {
    padding: 4,
  },
  modalSearchClearText: {
    fontSize: 12,
    color: '#94A3B8',
    fontWeight: '700',
  },
  modalFooterRow: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  modalResetButton: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalResetButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  modalApplyButton: {
    flex: 2,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#0A2540',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalApplyButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  /* Sıralama Paneli (Modal) */
  sortModalContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 12,
    paddingHorizontal: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 8,
  },
  sortOptionsList: {
    paddingBottom: 6,
  },
  sortOptionItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 12,
    marginBottom: 6,
  },
  sortOptionItemSelected: {
    backgroundColor: '#F1F5F9',
  },
  sortOptionLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#334155',
  },
  sortOptionLabelSelected: {
    fontWeight: '700',
    color: '#0A2540',
  },

  /* Eski kategori stilleri (uyumluluk için korunmuştur) */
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
  listingsCountBadgeKiralik: {
    color: '#1D4ED8',
    backgroundColor: '#EFF6FF',
  },
  seeAllText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F4C81',
  },

  /* Tek Sütun Yatay Kartlar */
  listingsContainer: {
    paddingHorizontal: HORIZONTAL_PADDING,
    paddingBottom: 8,
  },
  horizontalCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    marginBottom: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
    minHeight: 116,
  },
  cardImageWrapper: {
    width: 108,
    alignSelf: 'stretch',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  typeBadge: {
    position: 'absolute',
    top: 7,
    left: 7,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    borderWidth: 1,
    zIndex: 2,
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  typeBadgeText: {
    color: '#047857',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  typeBadgeKiralik: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
  },
  typeBadgeTextKiralik: {
    color: '#1D4ED8',
  },
  cardDetailsWrapper: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    justifyContent: 'space-between',
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  categoryBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    maxWidth: '82%',
  },
  categoryBadgeText: {
    color: '#475569',
    fontSize: 10,
    fontWeight: '600',
  },
  cardFavoriteButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    lineHeight: 19,
    marginBottom: 5,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 6,
  },
  conditionBadge: {
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  conditionBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#475569',
  },
  durationBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 3,
  },
  durationText: {
    fontSize: 10,
    color: '#475569',
    fontWeight: '600',
  },
  locationBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  locationText: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '500',
  },
  cardPriceRow: {
    marginTop: 'auto',
    paddingTop: 2,
  },
  cardPriceText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0A2540',
    letterSpacing: -0.2,
  },
  freePriceText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#047857',
    letterSpacing: -0.2,
  },

  /* Empty State */
  emptyStateContainer: {
    width: '100%',
    paddingVertical: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyStateIconWrapper: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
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
