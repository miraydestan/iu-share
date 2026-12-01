import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { useFavorites } from '@/context/favorites-context';
import { getErrorMessage } from '@/services/api-error';
import {
  BORROW_SORT_OPTIONS,
  formatTurkishDate,
  getCategoryIcon,
  getCategoryLabel,
  getSortLabel,
  LISTING_CATEGORIES,
} from '@/services/listing-mapper';
import { listingService } from '@/services/listing-service';
import { listingsRefreshBus } from '@/services/listings-refresh-bus';
import type {
  BackendListingCategory,
  ListingSortBy,
  ListingSummaryDto,
} from '@/types/api';

const PAGE_SIZE = 20;

export default function BorrowRequestsScreen() {
  const insets = useSafeAreaInsets();
  const { isFavorite, isToggling, toggleFavorite } = useFavorites();

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<BackendListingCategory | null>(null);
  const [locationFilter, setLocationFilter] = useState('');
  const [sortBy, setSortBy] = useState<ListingSortBy>('newest');

  const [items, setItems] = useState<ListingSummaryDto[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [isSortModalOpen, setIsSortModalOpen] = useState(false);
  const [draftCategory, setDraftCategory] = useState<BackendListingCategory | null>(null);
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

  const fetchBorrowNeeds = useCallback(
    async (targetPage: number, mode: 'replace' | 'append' | 'refresh') => {
      if (mode === 'replace') setIsLoading(true);
      else if (mode === 'append') setIsLoadingMore(true);
      else setIsRefreshing(true);
      setErrorMessage(null);

      try {
        const res = await listingService.getListings({
          page: targetPage,
          pageSize: PAGE_SIZE,
          type: 'BorrowNeed',
          category: selectedCategory ?? undefined,
          location: locationFilter.trim() || undefined,
          search: debouncedSearch || undefined,
          sortBy,
        });

        setItems((prev) => (mode === 'append' ? [...prev, ...res.items] : res.items));
        setPage(res.page);
        setTotalCount(res.totalCount);
        setHasNextPage(res.hasNextPage);
      } catch (err) {
        setErrorMessage(getErrorMessage(err, 'Ödünç talepleri yüklenemedi.'));
      } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
        setIsRefreshing(false);
      }
    },
    [selectedCategory, locationFilter, debouncedSearch, sortBy]
  );

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void fetchBorrowNeeds(1, 'replace');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [fetchBorrowNeeds, refreshTick]);

  const handleToggleFavorite = async (listingId: string) => {
    try {
      await toggleFavorite(listingId);
    } catch (err) {
      Alert.alert('Favori Güncellenemedi', getErrorMessage(err));
    }
  };

  const activeFiltersCount = (selectedCategory ? 1 : 0) + (locationFilter.trim() ? 1 : 0);

  return (
    <View style={styles.screenContainer}>
      <StatusBar style="dark" />

      <View style={[styles.header, { paddingTop: Math.max(insets.top + 8, 16) }]}>
        <View style={styles.headerTextGroup}>
          <Text style={styles.headerTitle}>Ödünç Talepleri</Text>
          <Text style={styles.headerSubtitle}>
            Kampüsteki öğrencilerin kısa süreli ödünç eşya ilanları ({totalCount})
          </Text>
        </View>
        <TouchableOpacity
          style={styles.createButton}
          onPress={() => router.push('/create-borrow-request')}
          activeOpacity={0.85}>
          <AppIcon name="plus" size={16} color="#FFFFFF" />
          <Text style={styles.createButtonText}>Talep Aç</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 92, 108) },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void fetchBorrowNeeds(1, 'refresh')}
          />
        }>
        <View style={styles.searchContainer}>
          <AppIcon name="search" size={16} color="#94A3B8" />
          <TextInput
            style={styles.searchInput}
            placeholder="Ödünç taleplerinde ara..."
            placeholderTextColor="#94A3B8"
            value={searchInput}
            onChangeText={setSearchInput}
          />
          {searchInput.length > 0 && (
            <TouchableOpacity onPress={() => setSearchInput('')}>
              <AppIcon name="close" size={14} color="#64748B" />
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.controlsRow}>
          <TouchableOpacity
            style={[styles.controlCard, activeFiltersCount > 0 && styles.controlCardActive]}
            onPress={() => {
              setDraftCategory(selectedCategory);
              setDraftLocation(locationFilter);
              setIsFilterModalOpen(true);
            }}>
            <Text style={styles.controlLabel}>
              Filtrele {activeFiltersCount > 0 ? `(${activeFiltersCount})` : ''}
            </Text>
            <Text style={styles.controlSub} numberOfLines={1}>
              {selectedCategory ? getCategoryLabel(selectedCategory) : 'Tümü'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.controlCard} onPress={() => setIsSortModalOpen(true)}>
            <Text style={styles.controlLabel}>Sırala</Text>
            <Text style={styles.controlSub} numberOfLines={1}>
              {getSortLabel(sortBy)}
            </Text>
          </TouchableOpacity>
        </View>

        {isLoading ? (
          <View style={styles.stateBox}>
            <ActivityIndicator size="large" color="#0A2540" />
            <Text style={styles.stateText}>Ödünç talepleri yükleniyor...</Text>
          </View>
        ) : errorMessage ? (
          <View style={styles.stateBox}>
            <Text style={styles.errorTitle}>Yükleme Hatası</Text>
            <Text style={styles.stateText}>{errorMessage}</Text>
            <TouchableOpacity
              style={styles.retryBtn}
              onPress={() => void fetchBorrowNeeds(1, 'replace')}>
              <Text style={styles.retryBtnText}>Tekrar Dene</Text>
            </TouchableOpacity>
          </View>
        ) : items.length === 0 ? (
          <View style={styles.stateBox}>
            <AppIcon
              name={activeFiltersCount > 0 || debouncedSearch.length > 0 ? 'search' : 'handshake'}
              size={30}
              color="#94A3B8"
            />
            <Text style={styles.emptyTitle}>
              {activeFiltersCount > 0 || debouncedSearch.length > 0
                ? 'Aramanıza uygun ödünç talebi yok'
                : 'Henüz aktif ödünç talebi yok'}
            </Text>
            <Text style={styles.stateText}>
              {activeFiltersCount > 0 || debouncedSearch.length > 0
                ? 'Farklı anahtar kelimeler deneyebilir veya filtreleri temizleyebilirsiniz.'
                : 'Kısa süreli bir eşyaya ihtiyacın varsa hemen yeni ödünç talebi ilanı oluşturabilirsin.'}
            </Text>
            {activeFiltersCount > 0 || debouncedSearch.length > 0 ? (
              <TouchableOpacity
                style={styles.retryBtn}
                onPress={() => {
                  setSearchInput('');
                  setDebouncedSearch('');
                  setSelectedCategory(null);
                  setLocationFilter('');
                }}>
                <Text style={styles.retryBtnText}>Filtreleri Temizle</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.retryBtn}
                onPress={() => router.push('/create-borrow-request')}>
                <Text style={styles.retryBtnText}>Ödünç Talebi Oluştur</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <>
            {items.map((item) => {
              const fav = isFavorite(item.id);
              const toggling = isToggling(item.id);
              const dateLabel = formatTurkishDate(item.createdAtUtc);

              return (
                <TouchableOpacity
                  key={item.id}
                  style={styles.card}
                  activeOpacity={0.8}
                  onPress={() =>
                    router.push({ pathname: '/borrow-request/[id]', params: { id: item.id } })
                  }>
                  <View style={styles.cardHeaderRow}>
                    <View style={styles.badgePill}>
                      <AppIcon name={getCategoryIcon(item.category)} size={12} color="#B45309" />
                      <Text style={styles.badgePillText}>
                        ÖDÜNÇ • {getCategoryLabel(item.category)}
                      </Text>
                    </View>
                    <TouchableOpacity
                      disabled={toggling}
                      onPress={() => void handleToggleFavorite(item.id)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                      <AppIcon
                        name={fav ? 'heart.fill' : 'heart'}
                        size={17}
                        color={fav ? '#EF4444' : '#94A3B8'}
                      />
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.cardTitle}>{item.title}</Text>

                  <View style={styles.metaGrid}>
                    {item.durationText && (
                      <View style={styles.metaPill}>
                        <AppIcon name="clock" size={12} color="#0A2540" />
                        <Text style={styles.metaPillText}>Süre: {item.durationText}</Text>
                      </View>
                    )}
                    <View style={styles.metaPill}>
                      <AppIcon name="location" size={12} color="#0A2540" />
                      <Text style={styles.metaPillText}>{item.location}</Text>
                    </View>
                  </View>

                  <View style={styles.cardFooter}>
                    <Text style={styles.ownerText}>
                      {item.owner.fullName}
                      {item.owner.faculty ? ` • ${item.owner.faculty}` : ''}
                    </Text>
                    {dateLabel && <Text style={styles.dateText}>{dateLabel}</Text>}
                  </View>
                </TouchableOpacity>
              );
            })}

            {hasNextPage && (
              <TouchableOpacity
                style={styles.loadMoreBtn}
                disabled={isLoadingMore}
                onPress={() => void fetchBorrowNeeds(page + 1, 'append')}>
                {isLoadingMore ? (
                  <ActivityIndicator color="#0A2540" />
                ) : (
                  <Text style={styles.loadMoreBtnText}>Daha Fazla Yükle</Text>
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
              <Text style={styles.modalTitle}>Ödünç Taleplerini Filtrele</Text>
              <TouchableOpacity onPress={() => setIsFilterModalOpen(false)}>
                <AppIcon name="close" size={20} color="#475569" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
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
              <TouchableOpacity
                style={styles.resetBtn}
                onPress={() => {
                  setDraftCategory(null);
                  setDraftLocation('');
                }}>
                <Text style={styles.resetBtnText}>Sıfırla</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.applyBtn}
                onPress={() => {
                  setSelectedCategory(draftCategory);
                  setLocationFilter(draftLocation.trim());
                  setIsFilterModalOpen(false);
                }}>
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
            {BORROW_SORT_OPTIONS.map((opt) => (
              <TouchableOpacity
                key={opt.value}
                style={styles.sortRow}
                onPress={() => {
                  setSortBy(opt.value);
                  setIsSortModalOpen(false);
                }}>
                <Text
                  style={[
                    styles.sortRowText,
                    sortBy === opt.value && styles.sortRowTextSelected,
                  ]}>
                  {opt.label}
                </Text>
                {sortBy === opt.value && <AppIcon name="check" size={16} color="#0A2540" />}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>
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
    paddingHorizontal: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerTextGroup: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 21,
    fontWeight: '800',
    color: '#0A2540',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  createButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0A2540',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 11,
    gap: 5,
  },
  createButtonText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 14,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    height: 44,
    gap: 10,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
    paddingVertical: 0,
  },
  controlsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  controlCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  controlCardActive: {
    borderColor: '#0A2540',
  },
  controlLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0A2540',
  },
  controlSub: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  stateBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 38,
    paddingHorizontal: 22,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  errorTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#DC2626',
  },
  stateText: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 19,
  },
  retryBtn: {
    marginTop: 6,
    backgroundColor: '#0A2540',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 11,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    marginBottom: 12,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 5,
    flexShrink: 1,
  },
  badgePillText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#B45309',
  },
  cardTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 10,
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    gap: 5,
  },
  metaPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 8,
  },
  ownerText: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '600',
    flex: 1,
  },
  dateText: {
    fontSize: 11,
    color: '#94A3B8',
    marginLeft: 8,
  },
  loadMoreBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadMoreBtnText: {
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
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0A2540',
  },
  modalSectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
    marginTop: 10,
    marginBottom: 8,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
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
  sortRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  sortRowText: {
    fontSize: 14.5,
    color: '#334155',
  },
  sortRowTextSelected: {
    color: '#0A2540',
    fontWeight: '700',
  },
});
