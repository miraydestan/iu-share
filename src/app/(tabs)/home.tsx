import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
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
import { BrandWordmark } from '@/components/ui/brand-wordmark';
import {
  ImageLightboxModal,
  type LightboxImageItem,
} from '@/components/ui/image-lightbox-modal';
import { resolveMediaUrl } from '@/config/api';
import { BrandColors, BrandCopy, BrandFonts } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useFavorites } from '@/context/favorites-context';
import { useNotifications } from '@/context/notifications-context';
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

function formatShortListingDate(isoDate?: string | null): string | null {
  if (!isoDate) return null;
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'short',
  });
}

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const {
    favoriteIds,
    isFavorite,
    isToggling,
    refreshFavorites,
    toggleFavorite,
    totalCount: favoriteCount,
  } = useFavorites();
  const { unreadCount: unreadNotificationCount } = useNotifications();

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
  const [lightboxImages, setLightboxImages] = useState<LightboxImageItem[]>([]);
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
  const showListings = !isLoading && !errorMessage;

  const listHeaderElement = (
    <View style={styles.listHeaderWrapper}>
      {/* 1. Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <BrandWordmark size={28} variant="lightBg" />
          <Text style={styles.brandSubtitle}>{BrandCopy.slogan}</Text>
        </View>

        <View style={styles.headerRightActions}>
          <TouchableOpacity
            style={styles.headerIconButton}
            onPress={() => router.push('/notifications')}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={
              unreadNotificationCount > 0
                ? `Bildirimler (${unreadNotificationCount} okunmamış)`
                : 'Bildirimler'
            }>
            <AppIcon name="bell" size={18} color={BrandColors.primary} />
            {unreadNotificationCount > 0 && (
              <View style={styles.favoriteBadge}>
                <Text style={styles.favoriteBadgeText}>
                  {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
                </Text>
              </View>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.headerIconButton}
            onPress={() => router.push('/favorites')}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={
              favoriteCount > 0 ? `Favorilerim (${favoriteCount} ilan)` : 'Favorilerim'
            }>
            <AppIcon
              name={favoriteCount > 0 ? 'heart.fill' : 'heart'}
              size={18}
              color={BrandColors.accent}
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
                color={activeFiltersCount > 0 ? BrandColors.primary : '#475569'}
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
    </View>
  );

  const listEmptyElement = isLoading ? (
    <View style={styles.stateContainer}>
      <ActivityIndicator size="large" color={BrandColors.primary} />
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
  ) : (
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
        <TouchableOpacity style={styles.primaryActionButton} onPress={handleClearAllFilters}>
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
  );

  const listFooterElement =
    showListings && items.length > 0 && hasNextPage ? (
      <View style={styles.footerWrapper}>
        <TouchableOpacity
          style={styles.loadMoreButton}
          disabled={isLoadingMore}
          onPress={() => void fetchListings(page + 1, 'append')}>
          {isLoadingMore ? (
            <ActivityIndicator color={BrandColors.primary} />
          ) : (
            <Text style={styles.loadMoreText}>Daha Fazla İlan Yükle</Text>
          )}
        </TouchableOpacity>
      </View>
    ) : undefined;

  const renderListingCard = ({ item: listing }: { item: ListingSummaryDto }) => {
    const fav = isFavorite(listing.id);
    const toggling = isToggling(listing.id);
    const formattedPrice = formatListingPrice(listing);
    const resolvedImageUrl = resolveMediaUrl(listing.primaryImageUrl);
    const shortDate = formatShortListingDate(listing.createdAtUtc);
    const ownerName = listing.owner?.fullName?.trim() || null;
    const openDetail = () =>
      router.push({ pathname: '/listing/[id]', params: { id: listing.id } });

    return (
      <View style={styles.cardWrapper}>
        <View style={styles.cardContainer}>
          {/* Sol: Sabit Boyutlu Fotoğraf Alanı (112x124) */}
          <View style={styles.imageArea}>
            {resolvedImageUrl ? (
              <TouchableOpacity
                style={styles.imageTapTarget}
                activeOpacity={0.9}
                onPress={() =>
                  setLightboxImages([
                    {
                      id: listing.id,
                      source: { uri: resolvedImageUrl },
                      accessibilityLabel: listing.title,
                    },
                  ])
                }
                accessibilityRole="button"
                accessibilityLabel={`${listing.title} fotoğrafını büyüt`}>
                <Image
                  source={{ uri: resolvedImageUrl }}
                  style={styles.cardImage}
                  contentFit="cover"
                />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.imagePlaceholderTarget}
                activeOpacity={0.85}
                onPress={openDetail}
                accessibilityRole="button"
                accessibilityLabel={`${listing.title} ilan detayını aç`}>
                <AppIcon
                  name={getCategoryIcon(listing.category)}
                  size={30}
                  color={BrandColors.primary}
                />
              </TouchableOpacity>
            )}

            <View
              pointerEvents="none"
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
          </View>

          {/* Sağ: İlan Bilgileri */}
          <View style={styles.cardBody}>
            <TouchableOpacity
              style={styles.cardContent}
              activeOpacity={0.82}
              onPress={openDetail}
              accessibilityRole="button"
              accessibilityLabel={`${listing.title} ilan detayına git`}>
              <View style={styles.cardTopGroup}>
                <View style={styles.titleRow}>
                  <Text
                    style={styles.cardTitle}
                    numberOfLines={2}
                    ellipsizeMode="tail">
                    {listing.title}
                  </Text>
                  <View style={styles.favoriteSpacer} />
                </View>

                <Text
                  style={[
                    styles.cardPrice,
                    listing.isFree && styles.cardPriceFree,
                  ]}
                  numberOfLines={1}
                  ellipsizeMode="tail">
                  {formattedPrice}
                </Text>

                {ownerName && (
                  <View style={styles.ownerRow}>
                    <AppIcon name="user" size={11} color={BrandColors.textMuted} />
                    <Text
                      style={styles.ownerNameText}
                      numberOfLines={1}
                      ellipsizeMode="tail">
                      {ownerName}
                    </Text>
                  </View>
                )}

                <View style={styles.metaBadgesRow}>
                  <View style={styles.categoryBadge}>
                    <Text
                      style={styles.categoryBadgeText}
                      numberOfLines={1}
                      ellipsizeMode="tail">
                      {getCategoryLabel(listing.category)}
                    </Text>
                  </View>
                  {listing.condition && (
                    <View style={styles.conditionBadge}>
                      <Text
                        style={styles.conditionMeta}
                        numberOfLines={1}
                        ellipsizeMode="tail">
                        {LISTING_CONDITION_LABELS[listing.condition]}
                      </Text>
                    </View>
                  )}
                </View>
              </View>

              <View style={styles.cardFooter}>
                <View style={styles.footerLocation}>
                  <AppIcon name="location" size={11} color={BrandColors.textMuted} />
                  <Text
                    style={styles.metaText}
                    numberOfLines={1}
                    ellipsizeMode="tail">
                    {listing.location}
                  </Text>
                </View>
                {shortDate && (
                  <Text style={styles.metaDate} numberOfLines={1}>
                    {shortDate}
                  </Text>
                )}
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.favoriteButton}
              disabled={toggling}
              onPress={() => void handleToggleFavorite(listing.id)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityState={{ selected: fav, busy: toggling }}
              accessibilityLabel={fav ? 'Favorilerden çıkar' : 'Favorilere ekle'}>
              <AppIcon
                name={fav ? 'heart.fill' : 'heart'}
                size={15}
                color={BrandColors.accent}
              />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.screenContainer}>
      <StatusBar style="dark" />

      <FlatList
        data={showListings ? items : []}
        extraData={favoriteIds}
        keyExtractor={(item) => item.id}
        renderItem={renderListingCard}
        style={styles.list}
        contentContainerStyle={[
          styles.listContent,
          {
            paddingTop: Math.max(insets.top + 8, 16),
            paddingBottom: Math.max(insets.bottom + 92, 108),
          },
        ]}
        ListHeaderComponent={listHeaderElement}
        ListEmptyComponent={listEmptyElement}
        ListFooterComponent={listFooterElement}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => {
              void fetchListings(1, 'refresh');
              void refreshFavorites({ silent: true });
            }}
            tintColor={BrandColors.primary}
            colors={[BrandColors.primary]}
          />
        }
      />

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
      {/* Tam Ekran İlan Fotoğrafı Görüntüleyici */}
      <ImageLightboxModal
        visible={lightboxImages.length > 0}
        images={lightboxImages}
        initialIndex={0}
        onClose={() => setLightboxImages([])}
      />
    </View>
  );
}

const HORIZONTAL_PADDING = 16;
const CARD_GAP = 10;
const CARD_HEIGHT = 124;
const CARD_IMAGE_WIDTH = 112;
const CARD_IMAGE_HEIGHT = 124;

const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
    minHeight: 0,
    backgroundColor: BrandColors.background,
  },
  list: {
    flex: 1,
  },
  listContent: {
    flexGrow: 1,
    paddingHorizontal: HORIZONTAL_PADDING,
  },
  listHeaderWrapper: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
  },
  footerWrapper: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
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
  brandSubtitle: {
    fontSize: 12,
    fontFamily: BrandFonts.medium,
    color: BrandColors.textMuted,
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
    borderColor: BrandColors.border,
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
    backgroundColor: BrandColors.accent,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  favoriteBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontFamily: BrandFonts.semibold,
  },
  welcomeSection: {
    marginBottom: 14,
  },
  welcomeGreeting: {
    fontSize: 18,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
  welcomeSubtext: {
    fontSize: 13,
    fontFamily: BrandFonts.medium,
    color: BrandColors.textMuted,
    marginTop: 2,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BrandColors.border,
    paddingHorizontal: 14,
    height: 46,
    gap: 10,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 14.5,
    fontFamily: BrandFonts.medium,
    color: BrandColors.primary,
    paddingVertical: 0,
  },
  clearSearchButton: {
    padding: 4,
  },
  typeTabsContainer: {
    flexDirection: 'row',
    backgroundColor: BrandColors.surfaceMuted,
    borderRadius: 13,
    padding: 4,
    marginBottom: 12,
    gap: 4,
    borderWidth: 1,
    borderColor: BrandColors.border,
  },
  typeTabButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 40,
    borderRadius: 10,
  },
  typeTabButtonActive: {
    backgroundColor: BrandColors.primary,
  },
  typeTabText: {
    fontSize: 13,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.textMuted,
  },
  typeTabTextActive: {
    color: BrandColors.onPrimary,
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
    borderColor: BrandColors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  controlCardActive: {
    borderColor: BrandColors.primary,
    backgroundColor: BrandColors.primarySoft,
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
    fontFamily: BrandFonts.semibold,
    color: BrandColors.textBody,
  },
  controlTitleTextActive: {
    color: BrandColors.primary,
  },
  filterCountBadge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: BrandColors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  filterCountBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontFamily: BrandFonts.semibold,
  },
  controlSummary: {
    fontSize: 11.5,
    fontFamily: BrandFonts.medium,
    color: BrandColors.textMuted,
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
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
  clearFiltersLink: {
    fontSize: 12.5,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.accentText,
  },
  stateContainer: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: BrandColors.border,
    paddingVertical: 40,
    paddingHorizontal: 24,
    alignItems: 'center',
    gap: 8,
  },
  stateIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: BrandColors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  stateTitle: {
    fontSize: 16,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
  stateSubtitle: {
    fontSize: 13,
    fontFamily: BrandFonts.medium,
    color: BrandColors.textMuted,
    textAlign: 'center',
    lineHeight: 19,
  },
  primaryActionButton: {
    backgroundColor: BrandColors.accent,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    marginTop: 8,
  },
  primaryActionButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontFamily: BrandFonts.semibold,
  },
  cardWrapper: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    marginBottom: CARD_GAP,
  },
  cardContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    height: CARD_HEIGHT,
    backgroundColor: BrandColors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BrandColors.border,
    overflow: 'hidden',
    shadowColor: BrandColors.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2,
  },
  imageArea: {
    width: CARD_IMAGE_WIDTH,
    height: CARD_IMAGE_HEIGHT,
    flexShrink: 0,
    backgroundColor: BrandColors.surfaceMuted,
    position: 'relative',
    overflow: 'hidden',
  },
  imageTapTarget: {
    width: CARD_IMAGE_WIDTH,
    height: CARD_IMAGE_HEIGHT,
  },
  imagePlaceholderTarget: {
    width: CARD_IMAGE_WIDTH,
    height: CARD_IMAGE_HEIGHT,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardImage: {
    width: CARD_IMAGE_WIDTH,
    height: CARD_IMAGE_HEIGHT,
  },
  typeBadge: {
    position: 'absolute',
    top: 7,
    left: 7,
    zIndex: 2,
    backgroundColor: 'rgba(31, 58, 95, 0.9)',
    paddingHorizontal: 6,
    paddingVertical: 2.5,
    borderRadius: 6,
  },
  typeBadgeRent: {
    backgroundColor: 'rgba(242, 153, 74, 0.95)',
  },
  typeBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontFamily: BrandFonts.semibold,
    letterSpacing: 0.35,
  },
  typeBadgeTextRent: {
    color: '#FFFFFF',
  },
  cardBody: {
    flex: 1,
    minWidth: 0,
    height: CARD_HEIGHT,
    position: 'relative',
  },
  cardContent: {
    width: '100%',
    height: CARD_HEIGHT,
    minWidth: 0,
    paddingHorizontal: 11,
    paddingVertical: 7,
    justifyContent: 'space-between',
  },
  cardTopGroup: {
    minWidth: 0,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    minWidth: 0,
  },
  cardTitle: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
    lineHeight: 16.5,
    includeFontPadding: false,
  },
  favoriteSpacer: {
    width: 30,
    height: 1,
    flexShrink: 0,
  },
  favoriteButton: {
    position: 'absolute',
    top: 7,
    right: 7,
    zIndex: 5,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: BrandColors.background,
    borderWidth: 1,
    borderColor: BrandColors.borderSubtle,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardPrice: {
    fontSize: 14,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.accentText,
    lineHeight: 18,
    marginTop: 2,
    includeFontPadding: false,
  },
  cardPriceFree: {
    color: BrandColors.success,
  },
  ownerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
    minWidth: 0,
  },
  ownerNameText: {
    fontSize: 11,
    fontFamily: BrandFonts.medium,
    color: BrandColors.textMuted,
    lineHeight: 14,
    flexShrink: 1,
    includeFontPadding: false,
  },
  metaBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 3,
    minWidth: 0,
    overflow: 'hidden',
  },
  categoryBadge: {
    backgroundColor: BrandColors.primarySoft,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
    flexShrink: 1,
    minWidth: 0,
  },
  categoryBadgeText: {
    fontSize: 9.5,
    fontFamily: BrandFonts.medium,
    color: BrandColors.primary,
    includeFontPadding: false,
  },
  conditionBadge: {
    backgroundColor: BrandColors.surfaceMuted,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
    flexShrink: 1,
    minWidth: 0,
  },
  conditionMeta: {
    fontSize: 9.5,
    fontFamily: BrandFonts.medium,
    color: BrandColors.textBody,
    includeFontPadding: false,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: BrandColors.borderSubtle,
    minWidth: 0,
  },
  footerLocation: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    flex: 1,
    minWidth: 0,
  },
  metaText: {
    fontSize: 10.5,
    fontFamily: BrandFonts.medium,
    color: BrandColors.textMuted,
    flexShrink: 1,
    includeFontPadding: false,
  },
  metaDate: {
    fontSize: 10.5,
    fontFamily: BrandFonts.medium,
    color: BrandColors.placeholder,
    flexShrink: 0,
    includeFontPadding: false,
  },
  loadMoreButton: {
    marginTop: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: BrandColors.border,
    borderRadius: 12,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadMoreText: {
    fontSize: 13.5,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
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
