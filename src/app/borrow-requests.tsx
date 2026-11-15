import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import {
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
  getFavoriteCount,
  getFavorites,
  isItemFavorite,
  subscribeBorrowRequests,
  subscribeFavorites,
  toggleFavorite,
} from '@/constants/mock-data';

export type BorrowStatusFilter = 'Tümü' | 'Aktif';
export type BorrowDurationFilter = 'Tümü' | 'Kısa süreli' | 'Uzun süreli';
export type BorrowSortOption =
  | 'Önerilen'
  | 'En yeni'
  | 'Süreye göre (kısadan uzuna)';

const SORT_OPTIONS: BorrowSortOption[] = [
  'Önerilen',
  'En yeni',
  'Süreye göre (kısadan uzuna)',
];

const STATUS_OPTIONS: BorrowStatusFilter[] = ['Tümü', 'Aktif'];
const DURATION_OPTIONS: BorrowDurationFilter[] = [
  'Tümü',
  'Kısa süreli',
  'Uzun süreli',
];

// Süre çözümleme yardımcısı (gün cinsine dönüştürür)
function parseDurationDays(durationStr?: string): number {
  if (!durationStr) return 999;
  const lower = durationStr.toLowerCase();
  const match = lower.match(/\d+/);
  const num = match ? parseInt(match[0], 10) : 1;
  if (lower.includes('ay')) return num * 30;
  if (lower.includes('hafta')) return num * 7;
  if (lower.includes('gün')) return num;
  return num;
}

export default function BorrowRequestsScreen() {
  const insets = useSafeAreaInsets();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<string[]>(['Tümü']);
  const [statusFilter, setStatusFilter] = useState<BorrowStatusFilter>('Tümü');
  const [durationFilter, setDurationFilter] =
    useState<BorrowDurationFilter>('Tümü');
  const [sortOption, setSortOption] = useState<BorrowSortOption>('Önerilen');
  const [favorites, setFavorites] = useState<Record<string, boolean>>(getFavorites());
  const [, setListingsVersion] = useState(0);

  // Modallar
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [isSortModalOpen, setIsSortModalOpen] = useState(false);

  // Taslak (Draft) filtre state'leri
  const [draftCategories, setDraftCategories] = useState<string[]>(['Tümü']);
  const [draftStatus, setDraftStatus] = useState<BorrowStatusFilter>('Tümü');
  const [draftDuration, setDraftDuration] =
    useState<BorrowDurationFilter>('Tümü');
  const [draftSearchQuery, setDraftSearchQuery] = useState('');

  useEffect(() => {
    const unsubFav = subscribeFavorites(() => {
      setFavorites(getFavorites());
    });
    const unsubReq = subscribeBorrowRequests(() => {
      setListingsVersion((v) => v + 1);
    });
    return () => {
      unsubFav();
      unsubReq();
    };
  }, []);

  const openFilterModal = () => {
    setDraftCategories([...selectedCategories]);
    setDraftStatus(statusFilter);
    setDraftDuration(durationFilter);
    setDraftSearchQuery(searchQuery);
    setIsFilterModalOpen(true);
  };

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

  const handleResetDraftFilters = () => {
    setDraftCategories(['Tümü']);
    setDraftStatus('Tümü');
    setDraftDuration('Tümü');
    setDraftSearchQuery('');
  };

  const handleApplyFilters = () => {
    setSelectedCategories(draftCategories);
    setStatusFilter(draftStatus);
    setDurationFilter(draftDuration);
    setSearchQuery(draftSearchQuery);
    setIsFilterModalOpen(false);
  };

  const handleClearAllActiveFilters = () => {
    setSelectedCategories(['Tümü']);
    setStatusFilter('Tümü');
    setDurationFilter('Tümü');
    setSearchQuery('');
  };

  const removeSingleCategory = (catLabel: string) => {
    const updated = selectedCategories.filter((c) => c !== catLabel);
    if (updated.length === 0) {
      setSelectedCategories(['Tümü']);
    } else {
      setSelectedCategories(updated);
    }
  };

  // Aktif filtre sayısı
  const isAllCategoriesSelected =
    selectedCategories.length === 0 ||
    (selectedCategories.length === 1 && selectedCategories[0] === 'Tümü');
  const categoryFilterCount = isAllCategoriesSelected ? 0 : selectedCategories.length;
  const statusFilterCount = statusFilter !== 'Tümü' ? 1 : 0;
  const durationFilterCount = durationFilter !== 'Tümü' ? 1 : 0;
  const searchFilterCount = searchQuery.trim() !== '' ? 1 : 0;
  const activeFiltersCount =
    categoryFilterCount + statusFilterCount + durationFilterCount + searchFilterCount;

  // Filtrele kontrolü altındaki özet metin
  let filterSummaryText = 'Tümü';
  if (activeFiltersCount > 0) {
    if (
      categoryFilterCount > 0 &&
      statusFilterCount === 0 &&
      durationFilterCount === 0 &&
      searchFilterCount === 0
    ) {
      filterSummaryText =
        selectedCategories.length === 1
          ? selectedCategories[0]
          : `${selectedCategories.length} Kategori`;
    } else if (activeFiltersCount === 1) {
      if (statusFilterCount > 0) filterSummaryText = `Durum: ${statusFilter}`;
      else if (durationFilterCount > 0) filterSummaryText = durationFilter;
      else if (searchFilterCount > 0) filterSummaryText = `"${searchQuery.trim()}"`;
    } else {
      filterSummaryText = `${activeFiltersCount} filtre seçili`;
    }
  }

  // Yalnızca ODUNC_TALEBI tipindeki talepler filtrelenir
  const filteredRequests = MOCK_LISTINGS.filter((item) => {
    if (item.type !== 'ODUNC_TALEBI') return false;

    // 1. Kategori filtresi (OR mantığı)
    const matchesCategory =
      isAllCategoriesSelected ||
      selectedCategories.some((cat) => {
        const itemCat = item.category.trim().toLocaleLowerCase('tr-TR');
        const filterCat = cat.trim().toLocaleLowerCase('tr-TR');
        return itemCat === filterCat;
      });
    if (!matchesCategory) return false;

    // 2. Durum filtresi
    if (statusFilter === 'Aktif') {
      const isItemActive = (item.status || 'Aktif') === 'Aktif';
      if (!isItemActive) return false;
    }

    // 3. Süre filtresi (Kısa süreli: <= 3 gün, Uzun süreli: > 3 gün)
    if (durationFilter === 'Kısa süreli') {
      const days = parseDurationDays(item.duration);
      if (days > 3) return false;
    } else if (durationFilter === 'Uzun süreli') {
      const days = parseDurationDays(item.duration);
      if (days <= 3) return false;
    }

    // 4. Arama filtresi (Başlık ve Açıklamada arama)
    const query = searchQuery.trim().toLocaleLowerCase('tr-TR');
    if (query !== '') {
      const titleMatch = item.title.toLocaleLowerCase('tr-TR').includes(query);
      const noticeMatch =
        item.borrowNotice &&
        item.borrowNotice.toLocaleLowerCase('tr-TR').includes(query);
      const locationMatch = item.location.toLocaleLowerCase('tr-TR').includes(query);
      if (!titleMatch && !noticeMatch && !locationMatch) return false;
    }

    return true;
  });

  // Sıralama mantığı
  const sortedRequests = [...filteredRequests].sort((a, b) => {
    if (sortOption === 'En yeni') {
      const dateA = a.createdAt ? new Date(a.createdAt).getTime() : parseInt(a.id, 10);
      const dateB = b.createdAt ? new Date(b.createdAt).getTime() : parseInt(b.id, 10);
      if (!isNaN(dateA) && !isNaN(dateB)) {
        return dateB - dateA;
      }
      return b.id.localeCompare(a.id);
    }

    if (sortOption === 'Süreye göre (kısadan uzuna)') {
      const daysA = parseDurationDays(a.duration);
      const daysB = parseDurationDays(b.duration);
      return daysA - daysB;
    }

    // Önerilen
    return 0;
  });

  const favoriteCount = getFavoriteCount(favorites);

  const handleCreateRequest = () => {
    router.push('/create-borrow-request');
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
            paddingBottom: Math.max(insets.bottom + 88, 100),
          },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        {/* 1. Üst Başlık */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Text style={styles.headerTitle}>Ödünç</Text>
            <Text style={styles.headerSubtitle}>
              İstanbul Üniversitesi kampüs içi yardımlaşma ve paylaşım
            </Text>
          </View>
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

        {/* 2. Bilgilendirme Kutusu */}
        <View style={styles.infoBox}>
          <View style={styles.infoHeaderRow}>
            <View style={styles.infoIconWrapper}>
              <AppIcon name="handshake" size={15} color="#0A2540" />
            </View>
            <Text style={styles.infoTitle}>Kampüste paylaş, birlikte faydalan.</Text>
          </View>
          <Text style={styles.infoDescription}>
            İhtiyacın olan ürünü ödünç istemek için talep oluştur. Bir başka İstanbul Üniversitesi öğrencisinin talebine yardımcı olmak için ilanları incele.
          </Text>
        </View>

        {/* 3. Belirgin “Ödünç Talebi Oluştur” Butonu */}
        <TouchableOpacity
          style={styles.prominentCreateButton}
          onPress={handleCreateRequest}
          activeOpacity={0.85}
          accessibilityLabel="Ödünç Talebi Oluştur"
          accessibilityRole="button">
          <View style={styles.prominentCreateIconCircle}>
            <AppIcon name="plus" size={18} color="#FFFFFF" />
          </View>
          <Text style={styles.prominentCreateButtonText}>
            Ödünç Talebi Oluştur
          </Text>
        </TouchableOpacity>

        {/* 3. Filtrele ve Sıralama Kontrolleri */}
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
                    <Text style={styles.filterCountBadgeText}>
                      {activeFiltersCount}
                    </Text>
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

        {/* 3.1 Aktif Filtre Hapları (Pills) */}
        {activeFiltersCount > 0 && (
          <View style={styles.activePillsContainer}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.activePillsScroll}>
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

              {statusFilter !== 'Tümü' && (
                <TouchableOpacity
                  style={styles.activePill}
                  onPress={() => setStatusFilter('Tümü')}
                  activeOpacity={0.7}>
                  <Text style={styles.activePillText}>Durum: {statusFilter}</Text>
                  <View style={styles.activePillClose}>
                    <Text style={styles.activePillCloseText}>✕</Text>
                  </View>
                </TouchableOpacity>
              )}

              {durationFilter !== 'Tümü' && (
                <TouchableOpacity
                  style={styles.activePill}
                  onPress={() => setDurationFilter('Tümü')}
                  activeOpacity={0.7}>
                  <Text style={styles.activePillText}>{durationFilter}</Text>
                  <View style={styles.activePillClose}>
                    <Text style={styles.activePillCloseText}>✕</Text>
                  </View>
                </TouchableOpacity>
              )}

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

              <TouchableOpacity
                style={styles.clearAllPill}
                onPress={handleClearAllActiveFilters}
                activeOpacity={0.7}>
                <Text style={styles.clearAllPillText}>Tümünü Temizle</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        )}

        {/* 4. Öğrencilerin Ödünç Talepleri Başlığı ve Sayaç */}
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionTitleWithBadge}>
            <Text style={styles.sectionHeaderTitle}>Öğrencilerin Ödünç Talepleri</Text>
            <View style={styles.badgeCount}>
              <Text style={styles.badgeCountText}>
                {sortedRequests.length} Talep
              </Text>
            </View>
          </View>
          {activeFiltersCount > 0 && (
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={handleClearAllActiveFilters}>
              <Text style={styles.resetFiltersText}>Filtreleri Sıfırla</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* 5. Ödünç Talep Kartları (Tek Sütunlu Yatay Kart Düzeni) */}
        <View style={styles.requestsContainer}>
          {sortedRequests.length === 0 ? (
            <View style={styles.emptyStateContainer}>
              <View style={styles.emptyIconCircle}>
                <AppIcon name="search" size={28} color="#94A3B8" />
              </View>
              <Text style={styles.emptyStateTitle}>
                Henüz ödünç talebi bulunmuyor
              </Text>
              <Text style={styles.emptyStateSubtext}>
                {activeFiltersCount > 0
                  ? 'Seçtiğiniz filtrelere uygun ödünç talebi bulunamadı. Filtreleri değiştirerek veya temizleyerek tekrar deneyebilirsiniz.'
                  : 'Kampüste şu anda bu kriterlerde aktif bir talep bulunmuyor. İhtiyacın varsa ilk talebi sen oluşturabilirsin.'}
              </Text>
              <View style={styles.emptyActionsRow}>
                {activeFiltersCount > 0 && (
                  <TouchableOpacity
                    style={styles.emptySecondaryButton}
                    onPress={handleClearAllActiveFilters}
                    activeOpacity={0.8}>
                    <Text style={styles.emptySecondaryButtonText}>
                      Filtreleri Temizle
                    </Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={styles.emptyPrimaryButton}
                  activeOpacity={0.85}
                  onPress={handleCreateRequest}>
                  <Text style={styles.emptyPrimaryButtonText}>
                    + Yeni Talep Oluştur
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            sortedRequests.map((request) => {
              const isFavorite = isItemFavorite(request, favorites);

              return (
                <TouchableOpacity
                  key={request.id}
                  style={styles.horizontalCard}
                  onPress={() =>
                    router.push({
                      pathname: '/borrow-request/[id]',
                      params: { id: request.id },
                    })
                  }
                  activeOpacity={0.85}
                  accessibilityLabel={`${request.title}, ${request.category}`}>
                  {/* Sol Taraf: İkon / Görsel Alanı (~108px Sabit Genişlik) */}
                  <View
                    style={[
                      styles.cardImageWrapper,
                      { backgroundColor: request.cardColor || '#F8FAFC' },
                    ]}>
                    <View style={styles.borrowBadge}>
                      <Text style={styles.borrowBadgeText}>ÖDÜNÇ TALEBİ</Text>
                    </View>
                    <AppIcon name={request.icon} size={36} color="#0A2540" />
                  </View>

                  {/* Sağ / Orta Bölüm: Bilgiler (Fiyat Yoktur) */}
                  <View style={styles.cardDetailsWrapper}>
                    {/* Üst Satır: Kategori (Sol) & Durum + Kalp (Sağ) */}
                    <View style={styles.cardTopRow}>
                      <View style={styles.categoryBadge}>
                        <Text style={styles.categoryBadgeText} numberOfLines={1}>
                          {request.category}
                        </Text>
                      </View>

                      <View style={styles.topRightGroup}>
                        <View style={styles.statusBadge}>
                          <View style={styles.statusDot} />
                          <Text style={styles.statusBadgeText}>
                            {request.status || 'Aktif'}
                          </Text>
                        </View>

                        <TouchableOpacity
                          style={styles.cardFavoriteButton}
                          activeOpacity={0.7}
                          onPress={() => toggleFavorite(request.id, request.type)}
                          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                          accessibilityLabel={
                            isFavorite
                              ? 'Favorilerden Çıkar'
                              : 'Favorilere Ekle'
                          }>
                          <AppIcon
                            name={isFavorite ? 'heart.fill' : 'heart'}
                            size={16}
                            color="#EF4444"
                          />
                        </TouchableOpacity>
                      </View>
                    </View>

                    {/* Başlık (En fazla 2 satır) */}
                    <Text
                      style={styles.cardTitle}
                      numberOfLines={2}
                      ellipsizeMode="tail">
                      {request.title}
                    </Text>

                    {/* Açıklama Özeti (En fazla 2 satır) */}
                    <Text
                      style={styles.cardNotice}
                      numberOfLines={2}
                      ellipsizeMode="tail">
                      {request.borrowNotice ||
                        'Öğrencinin bu ürün veya kaynağa ihtiyacı var.'}
                    </Text>

                    {/* Alt Bölüm: Süre ve Konum Bilgileri */}
                    <View style={styles.metaRow}>
                      {request.duration && (
                        <View style={styles.durationBadge}>
                          <AppIcon name="clock" size={10} color="#475569" />
                          <Text style={styles.durationText}>
                            Süre: {request.duration}
                          </Text>
                        </View>
                      )}

                      <View style={styles.locationBadge}>
                        <AppIcon name="location" size={10} color="#64748B" />
                        <Text style={styles.locationText} numberOfLines={1}>
                          {request.location}
                        </Text>
                      </View>

                      <View style={styles.userBadge}>
                        <AppIcon name="user" size={10} color="#64748B" />
                        <Text style={styles.userText} numberOfLines={1}>
                          {request.userName}
                        </Text>
                      </View>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* 6. Filtreleme Modalı (Ödünç Taleplerine Özel) */}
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
            <View style={styles.modalHandleBar} />

            <View style={styles.modalHeaderRow}>
              <View style={styles.modalHeaderTitleGroup}>
                <AppIcon name="sliders-horizontal" size={18} color="#0A2540" />
                <Text style={styles.modalTitle}>Talepleri Filtrele</Text>
              </View>
              <TouchableOpacity
                onPress={() => setIsFilterModalOpen(false)}
                style={styles.modalCloseButton}
                activeOpacity={0.7}
                accessibilityLabel="Kapat">
                <Text style={styles.modalCloseText}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.filterModalScrollView}
              contentContainerStyle={styles.filterModalScrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled">
              {/* Bölüm 1: Kategori Filtresi (Çoklu Seçim & Kaydırılabilir) */}
              <View style={styles.filterSection}>
                <View style={styles.filterSectionHeader}>
                  <Text style={styles.filterSectionTitle}>Kategori</Text>
                  <Text style={styles.filterSectionSubtitle}>
                    Çoklu seçim yapılabilir
                  </Text>
                </View>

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

              {/* Bölüm 2: Talep Durumu Filtresi */}
              <View style={styles.filterSection}>
                <Text style={styles.filterSectionTitle}>Talep Durumu</Text>
                <View style={styles.segmentedOptionsRow}>
                  {STATUS_OPTIONS.map((opt) => {
                    const isSelected = draftStatus === opt;
                    return (
                      <TouchableOpacity
                        key={opt}
                        style={[
                          styles.segmentButton,
                          isSelected && styles.segmentButtonSelected,
                        ]}
                        onPress={() => setDraftStatus(opt)}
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

              {/* Bölüm 3: İhtiyaç Süresi Filtresi */}
              <View style={styles.filterSection}>
                <Text style={styles.filterSectionTitle}>İhtiyaç Süresi</Text>
                <View style={styles.segmentedOptionsRow}>
                  {DURATION_OPTIONS.map((opt) => {
                    const isSelected = draftDuration === opt;
                    return (
                      <TouchableOpacity
                        key={opt}
                        style={[
                          styles.segmentButton,
                          isSelected && styles.segmentButtonSelected,
                        ]}
                        onPress={() => setDraftDuration(opt)}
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

              {/* Bölüm 4: Başlık ve Açıklamada Ara */}
              <View style={styles.filterSection}>
                <Text style={styles.filterSectionTitle}>
                  Talep Başlığında veya Açıklamasında Ara
                </Text>
                <View style={styles.modalSearchBox}>
                  <AppIcon name="search" size={16} color="#94A3B8" />
                  <TextInput
                    style={styles.modalSearchTextInput}
                    placeholder="Örn: Laptop, Çizim Masası, Not..."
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

      {/* 7. Sıralama Modalı */}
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
            <View style={styles.modalHandleBar} />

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

      {/* 8. Sabit Alt Navigation (AppTabs bileşeni) */}
      <AppTabs activeTab="borrow" />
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

  /* Header */
  header: {
    paddingHorizontal: HORIZONTAL_PADDING,
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerLeft: {
    flex: 1,
    paddingRight: 12,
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
    shadowRadius: 6,
    elevation: 2,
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
  },
  favoriteBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0A2540',
    letterSpacing: -0.4,
  },
  headerSubtitle: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 3,
    fontWeight: '400',
  },

  /* Bilgilendirme Kutusu */
  infoBox: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    marginHorizontal: HORIZONTAL_PADDING,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 14,
  },
  infoHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 5,
  },
  infoIconWrapper: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  infoTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0A2540',
    letterSpacing: -0.2,
    flex: 1,
  },
  infoDescription: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 17,
  },

  /* Belirgin Ödünç Talebi Oluştur Butonu */
  prominentCreateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0A2540',
    marginHorizontal: HORIZONTAL_PADDING,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 14,
    gap: 10,
    marginBottom: 18,
    shadowColor: '#0A2540',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 8,
    elevation: 4,
  },
  prominentCreateIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  prominentCreateButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },

  /* Kontroller (Filtrele & Sıralama) */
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

  /* Aktif Filtre Hapları */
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

  /* Başlık Satırı */
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: HORIZONTAL_PADDING,
    marginBottom: 12,
  },
  sectionTitleWithBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionHeaderTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  badgeCount: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeCountText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#92400E',
  },
  resetFiltersText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F4C81',
  },

  /* Talepler Listesi (Tek Sütunlu Yatay Kartlar) */
  requestsContainer: {
    paddingHorizontal: HORIZONTAL_PADDING,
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
    minHeight: 118,
  },
  cardImageWrapper: {
    width: 108,
    alignSelf: 'stretch',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  borrowBadge: {
    position: 'absolute',
    top: 7,
    left: 7,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FCD34D',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
    zIndex: 2,
  },
  borrowBadgeText: {
    color: '#92400E',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.3,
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
    maxWidth: '55%',
  },
  categoryBadgeText: {
    color: '#475569',
    fontSize: 10,
    fontWeight: '600',
  },
  topRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  statusDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#059669',
  },
  statusBadgeText: {
    color: '#047857',
    fontSize: 10,
    fontWeight: '700',
  },
  cardFavoriteButton: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#F8FAFC',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    lineHeight: 19,
    marginBottom: 3,
  },
  cardNotice: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 16,
    marginBottom: 6,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 'auto',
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
  userBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  userText: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '500',
  },

  /* Empty State */
  emptyStateContainer: {
    width: '100%',
    paddingVertical: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyIconCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  emptyStateTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 6,
    textAlign: 'center',
  },
  emptyStateSubtext: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 19,
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  emptyActionsRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  emptySecondaryButton: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  emptySecondaryButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  emptyPrimaryButton: {
    backgroundColor: '#0A2540',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  emptyPrimaryButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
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
});
