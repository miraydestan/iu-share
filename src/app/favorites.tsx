import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/ui/app-icon';
import { resolveMediaUrl } from '@/config/api';
import { useFavorites } from '@/context/favorites-context';
import {
  formatListingPrice,
  getCategoryIcon,
  getCategoryLabel,
  LISTING_TYPE_SHORT_LABELS,
} from '@/services/listing-mapper';
import type { FavoriteItemDto } from '@/types/api';

export default function FavoritesScreen() {
  const insets = useSafeAreaInsets();
  const {
    favorites,
    isLoading,
    error,
    isToggling,
    refreshFavorites,
    toggleFavorite,
  } = useFavorites();

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [brokenImageIds, setBrokenImageIds] = useState<Record<string, boolean>>({});

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/home');
    }
  };

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await refreshFavorites();
    } finally {
      setIsRefreshing(false);
    }
  }, [refreshFavorites]);

  const handleItemPress = (item: FavoriteItemDto) => {
    if (item.listing.type === 'BorrowNeed') {
      router.push({
        pathname: '/borrow-request/[id]',
        params: { id: item.listingId },
      });
    } else {
      router.push({
        pathname: '/listing/[id]',
        params: { id: item.listingId },
      });
    }
  };

  const handleRemoveFavorite = async (listingId: string) => {
    try {
      await toggleFavorite(listingId);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Favori güncellenirken bir hata oluştu.';
      Alert.alert('İşlem Başarısız', message);
    }
  };

  return (
    <View style={styles.screenContainer}>
      <StatusBar style="dark" />

      {/* Header */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top + 8, 16) }]}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={handleBack}
          activeOpacity={0.7}
          accessibilityLabel="Geri Dön">
          <AppIcon name="arrow.left" size={18} color="#0A2540" />
        </TouchableOpacity>

        <View style={styles.headerTitleContainer}>
          <View style={styles.headerTitleRow}>
            <Text style={styles.headerTitle}>Favorilerim</Text>
            <View style={styles.countBadge}>
              <Text style={styles.countBadgeText}>{favorites.length} İlan</Text>
            </View>
          </View>
          <Text style={styles.headerSubtitle}>
            Kaydettiğiniz satılık, kiralık ve ödünç kampüs ilanları
          </Text>
        </View>
      </View>

      {/* Kaydırılabilir İçerik */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 24, 32) },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor="#0A2540"
            colors={['#0A2540']}
          />
        }>
        {isLoading && favorites.length === 0 ? (
          <View style={styles.stateContainer}>
            <ActivityIndicator size="large" color="#0A2540" />
            <Text style={styles.stateSubtext}>Favorileriniz yükleniyor...</Text>
          </View>
        ) : error && favorites.length === 0 ? (
          <View style={styles.stateContainer}>
            <View style={styles.emptyHeartCircle}>
              <AppIcon name="info" size={28} color="#DC2626" />
            </View>
            <Text style={styles.emptyStateTitle}>Favoriler yüklenemedi</Text>
            <Text style={styles.emptyStateSubtext}>{error}</Text>
            <TouchableOpacity
              style={styles.exploreButton}
              activeOpacity={0.85}
              onPress={() => void refreshFavorites()}>
              <Text style={styles.exploreButtonText}>Tekrar Dene</Text>
            </TouchableOpacity>
          </View>
        ) : favorites.length === 0 ? (
          <View style={styles.emptyStateContainer}>
            <View style={styles.emptyHeartCircle}>
              <AppIcon name="heart" size={30} color="#94A3B8" />
            </View>
            <Text style={styles.emptyStateTitle}>Henüz favori ilanınız yok.</Text>
            <Text style={styles.emptyStateSubtext}>
              Beğendiğiniz satılık, kiralık veya ödünç ürünlerin üzerindeki kalp butonuna basarak
              ilanları favorilerinize kaydedebilirsiniz.
            </Text>
            <TouchableOpacity
              style={styles.exploreButton}
              activeOpacity={0.85}
              onPress={() => router.navigate('/home')}>
              <Text style={styles.exploreButtonText}>İlanları Keşfet</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {error && (
              <View style={styles.inlineErrorBanner}>
                <Text style={styles.inlineErrorText}>{error}</Text>
                <TouchableOpacity onPress={() => void refreshFavorites()} activeOpacity={0.7}>
                  <Text style={styles.inlineRetryText}>Yenile</Text>
                </TouchableOpacity>
              </View>
            )}

            <View style={styles.listingsGrid}>
              {favorites.map((item) => {
                const { listing } = item;
                const toggling = isToggling(item.listingId);
                const categoryLabel = getCategoryLabel(listing.category);
                const categoryIcon = getCategoryIcon(listing.category);
                const typeLabel = LISTING_TYPE_SHORT_LABELS[listing.type];
                const priceDisplay = formatListingPrice(listing);
                const resolvedImageUrl = resolveMediaUrl(listing.primaryImageUrl);
                const hasImage =
                  Boolean(resolvedImageUrl) && !brokenImageIds[item.listingId];

                return (
                  <View key={item.id} style={styles.cardWrapper}>
                    <TouchableOpacity
                      style={styles.cardContainer}
                      activeOpacity={0.85}
                      onPress={() => handleItemPress(item)}
                      accessibilityLabel={`${listing.title}, ${categoryLabel}`}>
                      {/* Görsel Alanı */}
                      <View style={styles.imagePlaceholder}>
                        {/* Tür Rozeti */}
                        <View
                          style={[
                            styles.typeBadge,
                            listing.type === 'Rent' && styles.typeBadgeKiralik,
                            listing.type === 'BorrowNeed' && styles.typeBadgeOdunc,
                          ]}>
                          <Text
                            style={[
                              styles.typeBadgeText,
                              listing.type === 'Rent' && styles.typeBadgeTextKiralik,
                              listing.type === 'BorrowNeed' && styles.typeBadgeTextOdunc,
                            ]}>
                            {typeLabel}
                          </Text>
                        </View>

                        {/* Favoriden Kaldır Butonu */}
                        <TouchableOpacity
                          style={styles.favoriteButton}
                          activeOpacity={0.7}
                          disabled={toggling}
                          onPress={() => void handleRemoveFavorite(item.listingId)}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          accessibilityLabel="Favorilerden Çıkar">
                          {toggling ? (
                            <ActivityIndicator size="small" color="#EF4444" />
                          ) : (
                            <AppIcon name="heart.fill" size={14} color="#EF4444" />
                          )}
                        </TouchableOpacity>

                        {/* Görsel veya Kategori İkonu */}
                        {hasImage && resolvedImageUrl ? (
                          <Image
                            source={{ uri: resolvedImageUrl }}
                            style={styles.cardImage}
                            contentFit="cover"
                            accessibilityLabel={listing.title}
                            onError={() =>
                              setBrokenImageIds((prev) => ({
                                ...prev,
                                [item.listingId]: true,
                              }))
                            }
                          />
                        ) : (
                          <AppIcon name={categoryIcon} size={36} color="#0A2540" />
                        )}

                        {/* Kategori Etiketi */}
                        <View style={styles.categorySmallBadge}>
                          <Text style={styles.categorySmallBadgeText} numberOfLines={1}>
                            {categoryLabel}
                          </Text>
                        </View>
                      </View>

                      {/* İçerik */}
                      <View style={styles.cardContent}>
                        <Text
                          style={styles.cardTitle}
                          numberOfLines={2}
                          ellipsizeMode="tail">
                          {listing.title}
                        </Text>

                        <View style={styles.priceRow}>
                          {listing.type === 'BorrowNeed' ? (
                            <Text style={styles.cardDurationText} numberOfLines={1}>
                              {listing.durationText
                                ? `Süre: ${listing.durationText}`
                                : 'Ödünç Talebi'}
                            </Text>
                          ) : (
                            <Text style={styles.cardPrice} numberOfLines={1}>
                              {priceDisplay}
                            </Text>
                          )}
                        </View>

                        <View style={styles.cardDivider} />

                        <View style={styles.cardFooter}>
                          <View style={styles.footerRow}>
                            <AppIcon name="location" size={11} color="#64748B" />
                            <Text style={styles.metaLocation} numberOfLines={1}>
                              {listing.location}
                            </Text>
                          </View>
                          <View style={styles.footerRow}>
                            <AppIcon name="user" size={11} color="#64748B" />
                            <Text style={styles.metaUser} numberOfLines={1}>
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
          </>
        )}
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
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: HORIZONTAL_PADDING,
    paddingBottom: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 12,
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginTop: 2,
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
    letterSpacing: -0.3,
  },
  countBadge: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  countBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#DC2626',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 18,
  },
  stateContainer: {
    paddingHorizontal: 24,
    paddingVertical: 64,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  stateSubtext: {
    fontSize: 13,
    color: '#64748B',
  },
  inlineErrorBanner: {
    marginHorizontal: HORIZONTAL_PADDING,
    marginBottom: 12,
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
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

  /* Empty State */
  emptyStateContainer: {
    paddingHorizontal: 24,
    paddingVertical: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyHeartCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  emptyStateTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  emptyStateSubtext: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 19,
    maxWidth: 280,
  },
  exploreButton: {
    backgroundColor: '#0A2540',
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 12,
    marginTop: 20,
  },
  exploreButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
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
  imagePlaceholder: {
    height: 126,
    width: '100%',
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  categorySmallBadge: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    maxWidth: '80%',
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
  typeBadgeKiralik: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
  },
  typeBadgeTextKiralik: {
    color: '#1D4ED8',
  },
  typeBadgeOdunc: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  typeBadgeTextOdunc: {
    color: '#92400E',
  },
  cardDurationText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#D97706',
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
});
