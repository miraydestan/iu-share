import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/ui/app-icon';
import { resolveMediaUrl } from '@/config/api';
import { useAuth } from '@/context/auth-context';
import { useFavorites } from '@/context/favorites-context';
import { getErrorMessage } from '@/services/api-error';
import {
  formatListingPrice,
  getCategoryIcon,
  getCategoryLabel,
  getSortLabel,
  LISTING_CATEGORIES,
  LISTING_CONDITION_LABELS,
  SORT_OPTIONS,
} from '@/services/listing-mapper';
import { listingService } from '@/services/listing-service';
import { listingsRefreshBus } from '@/services/listings-refresh-bus';
import type {
  BackendListingCategory,
  BackendListingCondition,
  ListingSortBy,
  ListingSummaryDto,
} from '@/types/api';

type MarketplaceTab = 'Sale' | 'Rent';
type PriceTypeFilter = 'all' | 'paid' | 'free';

const PAGE_SIZE = 20;

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { isFavorite, isToggling, toggleFavorite, totalCount: favoriteCount } = useFavorites();

  // Active filter/query state (strictly matching backend ListingFilterQuery)
  const [selectedType, setSelectedType] = useState<MarketplaceTab>('Sale');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<BackendListingCategory | null>(null);
  const [priceType, setPriceType] = useState<PriceTypeFilter>('all');
  const [condition, setCondition] = useState<BackendListingCondition | null>(null);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [sortBy, setSortBy] = useState<ListingSortBy>('newest');

  // Feed data state
  const [items, setItems] = useState<ListingSummaryDto[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  // Modals & draft filters
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [isSortModalOpen, setIsSortModalOpen] = useState(false);
  const [draftCategory, setDraftCategory] = useState<BackendListingCategory | null>(null);
  const [draftPriceType, setDraftPriceType] = useState<PriceTypeFilter>('all');
  const [draftCondition, setDraftCondition] = useState<BackendListingCondition | null>(null);
  const [draftMinPrice, setDraftMinPrice] = useState('');
  const [draftMaxPrice, setDraftMaxPrice] = useState('');
  const [draftLocation, setDraftLocation] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    return listingsRefreshBus.subscribe(() => {
      setRefreshTick((t) => t + 1);
    });
  }, []);

  const parseOptionalPrice = (raw: string): number | undefined => {
    const cleaned = raw.trim().replace(',', '.');
    if (!cleaned) return undefined;
    const num = Number(cleaned);
    return Number.isFinite(num) && num >= 0 ? num : undefined;
  };

  const fetchListings = useCallback(
    async (targetPage: number, mode: 'replace' | 'append' | 'refresh') => {
      if (mode === 'replace') {
        setIsLoading(true);
      } else if (mode === 'append') {
        setIsLoadingMore(true);
      } else {
        setIsRefreshing(true);
      }
      setErrorMessage(null);

      try {
        const isFreeParam =
          selectedType === 'Sale'
            ? priceType === 'free'
              ? true
              : priceType === 'paid'
              ? false
              : undefined
            : undefined;

        const res = await listingService.getListings({
          page: targetPage,
          pageSize: PAGE_SIZE,
          type: selectedType,
          category: selectedCategory ?? undefined,
          condition: condition ?? undefined,
          isFree: isFreeParam,
          minPrice: parseOptionalPrice(minPrice),
          maxPrice: parseOptionalPrice(maxPrice),
          location: locationFilter.trim() || undefined,
          search: debouncedSearch || undefined,
          sortBy,
        });

        setItems((prev) => (mode === 'append' ? [...prev, ...res.items] : res.items));
        setPage(res.page);
        setTotalCount(res.totalCount);
        setHasNextPage(res.hasNextPage);
      } catch (err) {
        setErrorMessage(getErrorMessage(err, 'İlanlar yüklenirken bir sorun oluştu.'));
      } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
        setIsRefreshing(false);
      }
    },
    [
      selectedType,
      selectedCategory,
      condition,
      priceType,
      minPrice,
      maxPrice,
      locationFilter,
      debouncedSearch,
      sortBy,
    ]
  );

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void fetchListings(1, 'replace');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [fetchListings, refreshTick]);

  const handleTabChange = (tab: MarketplaceTab) => {
    if (tab === selectedType) return;
    setSelectedType(tab);
    if (tab === 'Rent' && priceType !== 'all') {
      setPriceType('all');
    }
  };

  const openFilterModal = () => {
    setDraftCategory(selectedCategory);
    setDraftPriceType(priceType);
    setDraftCondition(condition);
    setDraftMinPrice(minPrice);
    setDraftMaxPrice(maxPrice);
    setDraftLocation(locationFilter);
    setIsFilterModalOpen(true);
  };

  const handleApplyFilters = () => {
    const parsedMin = parseOptionalPrice(draftMinPrice);
    const parsedMax = parseOptionalPrice(draftMaxPrice);
    if (parsedMin !== undefined && parsedMax !== undefined && parsedMin > parsedMax) {
      Alert.alert('Geçersiz Fiyat Aralığı', 'Minimum fiyat maksimum fiyattan büyük olamaz.');
      return;
    }

    setSelectedCategory(draftCategory);
    setPriceType(selectedType === 'Sale' ? draftPriceType : 'all');
    setCondition(draftCondition);
    setMinPrice(draftMinPrice.trim());
    setMaxPrice(draftMaxPrice.trim());
    setLocationFilter(draftLocation.trim());
    setIsFilterModalOpen(false);
  };

  const handleResetDraftFilters = () => {
    setDraftCategory(null);
    setDraftPriceType('all');
    setDraftCondition(null);
    setDraftMinPrice('');
    setDraftMaxPrice('');
    setDraftLocation('');
  };

  const handleClearAllFilters = () => {
    setSelectedCategory(null);
    setPriceType('all');
    setCondition(null);
    setMinPrice('');
    setMaxPrice('');
    setLocationFilter('');
    setSearchInput('');
  };

  const handleToggleFavorite = async (listingId: string) => {
    try {
      await toggleFavorite(listingId);
    } catch (err) {
      Alert.alert('Favori Güncellenemedi', getErrorMessage(err));
    }
  };

  const activeFiltersCount =
    (selectedCategory ? 1 : 0) +
    (selectedType === 'Sale' && priceType !== 'all' ? 1 : 0) +
    (condition ? 1 : 0) +
    (minPrice.trim() || maxPrice.trim() ? 1 : 0) +
    (locationFilter.trim() ? 1 : 0);

  const filterSummaryText =
    activeFiltersCount === 0
      ? 'Tümü'
      : selectedCategory && activeFiltersCount === 1
      ? getCategoryLabel(selectedCategory)
      : `${activeFiltersCount} filtre aktif`;

  const firstName = user?.fullName.trim().split(/\s+/)[0] || 'Öğrenci';

  return (
    <View style={styles.screenContainer}>
      <StatusBar style="dark" />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top + 8, 16),
            paddingBottom: Math.max(insets.bottom + 92, 108),
          },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void fetchListings(1, 'refresh')}
          />
        }>
        {/* 1. Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Text style={styles.brandTitle}>IUShare</Text>
            <Text style={styles.brandSubtitle}>Al, sat, paylaş. Kampüste buluş.</Text>
          </View>

          <View style={styles.headerRightActions}>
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
          </View>
        </View>

        {/* 2. Karşılama */}
        <View style={styles.welcomeSection}>
          <Text style={styles.welcomeGreeting}>Merhaba, {firstName}!</Text>
          <Text style={styles.welcomeSubtext}>Bugün kampüste neler arıyorsun?</Text>
        </View>

        {/* 3. Arama */}
        <View style={styles.searchContainer}>
          <AppIcon name="search" size={16} color="#94A3B8" />
          <TextInput
            style={styles.searchInput}
            placeholder="İlanlarda ara..."
            placeholderTextColor="#94A3B8"
            value={searchInput}
            onChangeText={setSearchInput}
            returnKeyType="search"
          />
          {searchInput.length > 0 && (
            <TouchableOpacity
              onPress={() => setSearchInput('')}
              style={styles.clearSearchButton}
              accessibilityLabel="Aramayı temizle">
              <AppIcon name="close" size={14} color="#64748B" />
            </TouchableOpacity>
          )}
        </View>

        {/* 4. İlan Türü Sekmeleri (SATILIK / KİRALIK) */}
        <View style={styles.typeTabsContainer}>
          <TouchableOpacity
            style={[
              styles.typeTabButton,
              selectedType === 'Sale' && styles.typeTabButtonActive,
            ]}
            onPress={() => handleTabChange('Sale')}
            activeOpacity={0.8}>
            <AppIcon
              name="tag"
              size={14}
              color={selectedType === 'Sale' ? '#FFFFFF' : '#64748B'}
            />
            <Text
              style={[
                styles.typeTabText,
                selectedType === 'Sale' && styles.typeTabTextActive,
              ]}>
              SATILIK
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.typeTabButton,
              selectedType === 'Rent' && styles.typeTabButtonActive,
            ]}
            onPress={() => handleTabChange('Rent')}
            activeOpacity={0.8}>
            <AppIcon
              name="key"
              size={14}
              color={selectedType === 'Rent' ? '#FFFFFF' : '#64748B'}
            />
            <Text
              style={[
                styles.typeTabText,
                selectedType === 'Rent' && styles.typeTabTextActive,
              ]}>
              KİRALIK
            </Text>
          </TouchableOpacity>
        </View>

        {/* 5. Filtrele & Sırala */}
        <View style={styles.controlsRow}>
          <TouchableOpacity
            style={[styles.controlCard, activeFiltersCount > 0 && styles.controlCardActive]}
            onPress={openFilterModal}
            activeOpacity={0.75}>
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
            <Text style={styles.controlSummary} numberOfLines={1}>
              {filterSummaryText}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.controlCard}
            onPress={() => setIsSortModalOpen(true)}
            activeOpacity={0.75}>
            <View style={styles.controlTopRow}>
              <View style={styles.controlTitleGroup}>
                <AppIcon name="arrow-up-down" size={15} color="#475569" />
                <Text style={styles.controlTitleText}>Sırala</Text>
              </View>
              <AppIcon name="chevron.down" size={12} color="#94A3B8" />
            </View>
            <Text style={styles.controlSummary} numberOfLines={1}>
              {getSortLabel(sortBy)}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Aktif filtre özet satırı */}
        <View style={styles.resultHeaderRow}>
          <Text style={styles.resultCountText}>
            {selectedType === 'Sale' ? 'Satılık' : 'Kiralık'} İlanlar ({totalCount})
          </Text>
          {(activeFiltersCount > 0 || debouncedSearch.length > 0) && (
            <TouchableOpacity onPress={handleClearAllFilters}>
              <Text style={styles.clearFiltersLink}>Filtreleri Temizle</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* 6. İçerik: Loading / Error / Empty / Grid */}
        {isLoading ? (
          <View style={styles.stateContainer}>
            <ActivityIndicator size="large" color="#0A2540" />
            <Text style={styles.stateSubtitle}>İlanlar yükleniyor...</Text>
          </View>
        ) : errorMessage ? (
          <View style={styles.stateContainer}>
            <View style={styles.stateIconCircle}>
              <AppIcon name="info" size={26} color="#DC2626" />
            </View>
            <Text style={styles.stateTitle}>İlanlar Yüklenemedi</Text>
            <Text style={styles.stateSubtitle}>{errorMessage}</Text>
            <TouchableOpacity
              style={styles.primaryActionButton}
              onPress={() => void fetchListings(1, 'replace')}>
              <Text style={styles.primaryActionButtonText}>Tekrar Dene</Text>
            </TouchableOpacity>
          </View>
        ) : items.length === 0 ? (
          <View style={styles.stateContainer}>
            <View style={styles.stateIconCircle}>
              <AppIcon
                name={activeFiltersCount > 0 || debouncedSearch.length > 0 ? 'search' : 'package'}
                size={26}
                color="#94A3B8"
              />
            </View>
            <Text style={styles.stateTitle}>
              {activeFiltersCount > 0 || debouncedSearch.length > 0
                ? 'Aramanıza Uygun İlan Bulunamadı'
                : selectedType === 'Sale'
                ? 'Henüz Satılık İlan Yok'
                : 'Henüz Kiralık İlan Yok'}
            </Text>
            <Text style={styles.stateSubtitle}>
              {activeFiltersCount > 0 || debouncedSearch.length > 0
                ? 'Farklı anahtar kelimeler deneyebilir veya seçili filtreleri temizleyebilirsiniz.'
                : 'Kampüste paylaşmak istediğin ilk ilanı hemen oluşturabilirsin.'}
            </Text>
            {activeFiltersCount > 0 || debouncedSearch.length > 0 ? (
              <TouchableOpacity
                style={styles.primaryActionButton}
                onPress={handleClearAllFilters}>
                <Text style={styles.primaryActionButtonText}>Filtreleri Temizle</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.primaryActionButton}
                onPress={() => router.push('/create-listing')}>
                <Text style={styles.primaryActionButtonText}>İlk İlanı Oluştur</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <>
            <View style={styles.listingsGrid}>
              {items.map((listing) => {
                const fav = isFavorite(listing.id);
                const toggling = isToggling(listing.id);
                const formattedPrice = formatListingPrice(listing);

                return (
                  <View key={listing.id} style={styles.cardWrapper}>
                    <TouchableOpacity
                      style={styles.cardContainer}
                      activeOpacity={0.85}
                      onPress={() =>
                        router.push({ pathname: '/listing/[id]', params: { id: listing.id } })
                      }>
                      <View style={styles.imageArea}>
                        <View
                          style={[
                            styles.typeBadge,
                            listing.type === 'Rent' && styles.typeBadgeRent,
                          ]}>
                          <Text
                            style={[
                              styles.typeBadgeText,
                              listing.type === 'Rent' && styles.typeBadgeTextRent,
                            ]}>
                            {listing.type === 'Rent' ? 'KİRALIK' : 'SATILIK'}
                          </Text>
                        </View>

                        <TouchableOpacity
                          style={styles.favoriteButton}
                          disabled={toggling}
                          onPress={() => void handleToggleFavorite(listing.id)}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          accessibilityLabel={fav ? 'Favorilerden çıkar' : 'Favorilere ekle'}>
                          <AppIcon
                            name={fav ? 'heart.fill' : 'heart'}
                            size={14}
                            color={fav ? '#EF4444' : '#64748B'}
                          />
                        </TouchableOpacity>

                        {resolveMediaUrl(listing.primaryImageUrl) ? (
                          <Image
                            source={{ uri: resolveMediaUrl(listing.primaryImageUrl)! }}
                            style={styles.cardImage}
                            contentFit="cover"
                          />
                        ) : (
                          <AppIcon
                            name={getCategoryIcon(listing.category)}
                            size={34}
                            color="#0A2540"
                          />
                        )}

                        <View style={styles.categorySmallBadge}>
                          <Text style={styles.categorySmallBadgeText} numberOfLines={1}>
                            {getCategoryLabel(listing.category)}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.cardContent}>
                        <Text style={styles.cardTitle} numberOfLines={2}>
                          {listing.title}
                        </Text>

                        <Text
                          style={[
                            styles.cardPrice,
                            listing.isFree && styles.cardPriceFree,
                          ]}
                          numberOfLines={1}>
                          {formattedPrice}
                        </Text>

                        {listing.condition && (
                          <Text style={styles.conditionMeta}>
                            {LISTING_CONDITION_LABELS[listing.condition]}
                          </Text>
                        )}

                        <View style={styles.cardDivider} />

                        <View style={styles.cardFooter}>
                          <View style={styles.footerRow}>
                            <AppIcon name="location" size={11} color="#64748B" />
                            <Text style={styles.metaText} numberOfLines={1}>
                              {listing.location}
                            </Text>
                          </View>
                          <View style={styles.footerRow}>
                            <AppIcon name="user" size={11} color="#64748B" />
                            <Text style={styles.metaText} numberOfLines={1}>
                              {listing.owner.fullName}
                            </Text>
                          </View>
                        </View>
                      </View>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>

            {hasNextPage && (
              <TouchableOpacity
                style={styles.loadMoreButton}
                disabled={isLoadingMore}
                onPress={() => void fetchListings(page + 1, 'append')}>
                {isLoadingMore ? (
                  <ActivityIndicator color="#0A2540" />
                ) : (
                  <Text style={styles.loadMoreText}>Daha Fazla İlan Yükle</Text>
                )}
              </TouchableOpacity>
            )}
          </>
        )}
      </ScrollView>

      {/* Filtreleme Modalı */}
      <Modal
        visible={isFilterModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setIsFilterModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom + 16, 24) }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Filtrele</Text>
              <TouchableOpacity onPress={() => setIsFilterModalOpen(false)}>
                <AppIcon name="close" size={20} color="#475569" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {/* Kategori (Tek seçim — backend contract) */}
              <Text style={styles.modalSectionLabel}>Kategori</Text>
              <View style={styles.chipGrid}>
                <TouchableOpacity
                  style={[styles.chip, draftCategory === null && styles.chipSelected]}
                  onPress={() => setDraftCategory(null)}>
                  <Text style={[styles.chipText, draftCategory === null && styles.chipTextSelected]}>
                    Tümü
                  </Text>
                </TouchableOpacity>
                {LISTING_CATEGORIES.map((cat) => {
                  const selected = draftCategory === cat.value;
                  return (
                    <TouchableOpacity
                      key={cat.value}
                      style={[styles.chip, selected && styles.chipSelected]}
                      onPress={() => setDraftCategory(selected ? null : cat.value)}>
                      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                        {cat.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Fiyat Türü (Yalnızca Satılık) */}
              {selectedType === 'Sale' && (
                <>
                  <Text style={styles.modalSectionLabel}>Fiyat Türü</Text>
                  <View style={styles.chipGrid}>
                    {(
                      [
                        { id: 'all', label: 'Tümü' },
                        { id: 'paid', label: 'Ücretli' },
                        { id: 'free', label: 'Ücretsiz' },
                      ] as const
                    ).map((opt) => (
                      <TouchableOpacity
                        key={opt.id}
                        style={[styles.chip, draftPriceType === opt.id && styles.chipSelected]}
                        onPress={() => setDraftPriceType(opt.id)}>
                        <Text
                          style={[
                            styles.chipText,
                            draftPriceType === opt.id && styles.chipTextSelected,
                          ]}>
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </>
              )}

              {/* Ürün Durumu */}
              <Text style={styles.modalSectionLabel}>Ürün Durumu</Text>
              <View style={styles.chipGrid}>
                <TouchableOpacity
                  style={[styles.chip, draftCondition === null && styles.chipSelected]}
                  onPress={() => setDraftCondition(null)}>
                  <Text style={[styles.chipText, draftCondition === null && styles.chipTextSelected]}>
                    Tümü
                  </Text>
                </TouchableOpacity>
                {(['New', 'Used'] as const).map((cond) => (
                  <TouchableOpacity
                    key={cond}
                    style={[styles.chip, draftCondition === cond && styles.chipSelected]}
                    onPress={() => setDraftCondition(cond)}>
                    <Text
                      style={[
                        styles.chipText,
                        draftCondition === cond && styles.chipTextSelected,
                      ]}>
                      {LISTING_CONDITION_LABELS[cond]}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Fiyat Aralığı */}
              <Text style={styles.modalSectionLabel}>Fiyat Aralığı (TL)</Text>
              <View style={styles.priceRangeRow}>
                <TextInput
                  style={styles.rangeInput}
                  placeholder="Min TL"
                  placeholderTextColor="#94A3B8"
                  keyboardType="decimal-pad"
                  value={draftMinPrice}
                  onChangeText={setDraftMinPrice}
                />
                <Text style={styles.rangeDash}>—</Text>
                <TextInput
                  style={styles.rangeInput}
                  placeholder="Max TL"
                  placeholderTextColor="#94A3B8"
                  keyboardType="decimal-pad"
                  value={draftMaxPrice}
                  onChangeText={setDraftMaxPrice}
                />
              </View>

              {/* Konum */}
              <Text style={styles.modalSectionLabel}>Konum / Kampüs</Text>
              <TextInput
                style={styles.fullInput}
                placeholder="Örn: Beyazıt, Avcılar..."
                placeholderTextColor="#94A3B8"
                value={draftLocation}
                onChangeText={setDraftLocation}
              />
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity style={styles.resetBtn} onPress={handleResetDraftFilters}>
                <Text style={styles.resetBtnText}>Sıfırla</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.applyBtn} onPress={handleApplyFilters}>
                <Text style={styles.applyBtnText}>Uygula</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Sıralama Modalı */}
      <Modal
        visible={isSortModalOpen}
        animationType="fade"
        transparent
        onRequestClose={() => setIsSortModalOpen(false)}>
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setIsSortModalOpen(false)}>
          <View style={[styles.sortCard, { paddingBottom: Math.max(insets.bottom + 14, 20) }]}>
            <Text style={styles.modalTitle}>Sıralama</Text>
            {SORT_OPTIONS.map((opt) => {
              const selected = sortBy === opt.value;
              return (
                <TouchableOpacity
                  key={opt.value}
                  style={[styles.sortOptionRow, selected && styles.sortOptionRowSelected]}
                  onPress={() => {
                    setSortBy(opt.value);
                    setIsSortModalOpen(false);
                  }}>
                  <Text style={[styles.sortOptionText, selected && styles.sortOptionTextSelected]}>
                    {opt.label}
                  </Text>
                  {selected && <AppIcon name="check" size={16} color="#0A2540" />}
                </TouchableOpacity>
              );
            })}
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const HORIZONTAL_PADDING = 18;
const CARD_GAP = 12;
const CARD_WIDTH = Math.min((SCREEN_WIDTH - HORIZONTAL_PADDING * 2 - CARD_GAP) / 2, 340);

const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: HORIZONTAL_PADDING,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  headerLeft: {
    flex: 1,
  },
  brandTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: '#0A2540',
    letterSpacing: -0.5,
  },
  brandSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },
  headerRightActions: {
    flexDirection: 'row',
    gap: 8,
  },
  headerIconButton: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  favoriteBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#EF4444',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  favoriteBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  welcomeSection: {
    marginBottom: 14,
  },
  welcomeGreeting: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  welcomeSubtext: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 2,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    height: 46,
    gap: 10,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 14.5,
    color: '#0F172A',
    paddingVertical: 0,
  },
  clearSearchButton: {
    padding: 4,
  },
  typeTabsContainer: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    borderRadius: 13,
    padding: 4,
    marginBottom: 12,
    gap: 4,
  },
  typeTabButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 40,
    borderRadius: 10,
    gap: 6,
  },
  typeTabButtonActive: {
    backgroundColor: '#0A2540',
  },
  typeTabText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  typeTabTextActive: {
    color: '#FFFFFF',
  },
  controlsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  controlCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  controlCardActive: {
    borderColor: '#0A2540',
    backgroundColor: '#F8FAFC',
  },
  controlTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  controlTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  controlTrailingGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  controlTitleText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  controlTitleTextActive: {
    color: '#0A2540',
  },
  filterCountBadge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#0A2540',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  filterCountBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  controlSummary: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 4,
  },
  resultHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  resultCountText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#334155',
  },
  clearFiltersLink: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0F4C81',
  },
  stateContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 40,
    paddingHorizontal: 24,
    alignItems: 'center',
    gap: 8,
  },
  stateIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  stateTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  stateSubtitle: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 19,
  },
  primaryActionButton: {
    backgroundColor: '#0A2540',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    marginTop: 8,
  },
  primaryActionButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  listingsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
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
  },
  imageArea: {
    height: 128,
    width: '100%',
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  typeBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    zIndex: 2,
    backgroundColor: 'rgba(10, 37, 64, 0.9)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  typeBadgeRent: {
    backgroundColor: 'rgba(15, 76, 129, 0.92)',
  },
  typeBadgeText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  typeBadgeTextRent: {
    color: '#FFFFFF',
  },
  favoriteButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    zIndex: 2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  categorySmallBadge: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    right: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  categorySmallBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#334155',
  },
  cardContent: {
    padding: 10,
  },
  cardTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
    minHeight: 36,
    lineHeight: 18,
  },
  cardPrice: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0A2540',
    marginTop: 4,
  },
  cardPriceFree: {
    color: '#059669',
  },
  conditionMeta: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  cardDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 8,
  },
  cardFooter: {
    gap: 4,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    fontSize: 11,
    color: '#64748B',
    flex: 1,
  },
  loadMoreButton: {
    marginTop: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadMoreText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0A2540',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 18,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0A2540',
    marginBottom: 4,
  },
  modalSectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
    marginTop: 12,
    marginBottom: 8,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  chipSelected: {
    backgroundColor: '#0A2540',
    borderColor: '#0A2540',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  chipTextSelected: {
    color: '#FFFFFF',
  },
  priceRangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rangeInput: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    fontSize: 14,
    color: '#0F172A',
  },
  rangeDash: {
    color: '#64748B',
    fontWeight: '700',
  },
  fullInput: {
    height: 44,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    fontSize: 14,
    color: '#0F172A',
    marginBottom: 12,
  },
  modalFooter: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  resetBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  applyBtn: {
    flex: 2,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#0A2540',
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  sortCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 18,
  },
  sortOptionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  sortOptionRowSelected: {
    backgroundColor: '#F8FAFC',
  },
  sortOptionText: {
    fontSize: 14.5,
    color: '#334155',
    fontWeight: '500',
  },
  sortOptionTextSelected: {
    color: '#0A2540',
    fontWeight: '700',
  },
});
