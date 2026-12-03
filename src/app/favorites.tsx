import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/ui/app-icon';
import {
  ImageLightboxModal,
  type LightboxImageItem,
} from '@/components/ui/image-lightbox-modal';
import { resolveMediaUrl } from '@/config/api';
import { BrandColors, BrandFonts } from '@/constants/theme';
import { useFavorites } from '@/context/favorites-context';
import {
  formatListingPrice,
  getCategoryIcon,
  getCategoryLabel,
  LISTING_CONDITION_LABELS,
  LISTING_TYPE_SHORT_LABELS,
} from '@/services/listing-mapper';
import type { FavoriteItemDto } from '@/types/api';

function formatShortListingDate(isoDate?: string | null): string | null {
  if (!isoDate) return null;
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'short',
  });
}

export default function FavoritesScreen() {
  const insets = useSafeAreaInsets();
  const {
    favorites,
    favoriteIds,
    isLoading,
    error,
    isFavorite,
    isToggling,
    refreshFavorites,
    toggleFavorite,
  } = useFavorites();

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [brokenImageIds, setBrokenImageIds] = useState<Record<string, boolean>>({});
  const [lightboxImages, setLightboxImages] = useState<LightboxImageItem[]>([]);

  useEffect(() => {
    void refreshFavorites({ silent: true });
  }, [refreshFavorites]);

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

  const listHeaderElement =
    error && favorites.length > 0 ? (
      <View style={styles.inlineErrorBanner}>
        <Text style={styles.inlineErrorText}>{error}</Text>
        <TouchableOpacity onPress={() => void refreshFavorites()} activeOpacity={0.7}>
          <Text style={styles.inlineRetryText}>Yenile</Text>
        </TouchableOpacity>
      </View>
    ) : undefined;

  const listEmptyElement =
    isLoading && favorites.length === 0 ? (
      <View style={styles.stateContainer}>
        <ActivityIndicator size="large" color={BrandColors.primary} />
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
    ) : (
      <View style={styles.emptyStateContainer}>
        <View style={styles.emptyHeartCircle}>
          <AppIcon name="heart" size={30} color={BrandColors.accent} />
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
    );

  const renderFavoriteCard = ({ item }: { item: FavoriteItemDto }) => {
    const { listing } = item;
    const fav = isFavorite(item.listingId);
    const toggling = isToggling(item.listingId);
    const categoryLabel = getCategoryLabel(listing.category);
    const categoryIcon = getCategoryIcon(listing.category);
    const typeLabel = LISTING_TYPE_SHORT_LABELS[listing.type];
    const priceDisplay = formatListingPrice(listing);
    const resolvedImageUrl = resolveMediaUrl(listing.primaryImageUrl);
    const hasImage = Boolean(resolvedImageUrl) && !brokenImageIds[item.listingId];
    const ownerName = listing.owner?.fullName?.trim() || null;
    const shortDate = formatShortListingDate(listing.createdAtUtc);

    return (
      <View style={styles.cardWrapper}>
        <View style={styles.cardContainer}>
          {/* Sol: Sabit Boyutlu Fotoğraf Alanı (112x124) */}
          <View style={styles.imageArea}>
            {hasImage && resolvedImageUrl ? (
              <TouchableOpacity
                style={styles.imageTapTarget}
                activeOpacity={0.9}
                onPress={() =>
                  setLightboxImages([
                    {
                      id: item.listingId,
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
                  accessibilityLabel={listing.title}
                  onError={() =>
                    setBrokenImageIds((prev) => ({
                      ...prev,
                      [item.listingId]: true,
                    }))
                  }
                />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.imagePlaceholderTarget}
                activeOpacity={0.85}
                onPress={() => handleItemPress(item)}
                accessibilityRole="button"
                accessibilityLabel={`${listing.title} ilan detayını aç`}>
                <AppIcon name={categoryIcon} size={30} color={BrandColors.primary} />
              </TouchableOpacity>
            )}

            <View
              pointerEvents="none"
              style={[
                styles.typeBadge,
                listing.type === 'Rent' && styles.typeBadgeRent,
                listing.type === 'BorrowNeed' && styles.typeBadgeBorrow,
              ]}>
              <Text style={styles.typeBadgeText}>{typeLabel}</Text>
            </View>
          </View>

          {/* Sağ: İlan Bilgileri */}
          <View style={styles.cardBody}>
            <TouchableOpacity
              style={styles.cardContent}
              activeOpacity={0.82}
              onPress={() => handleItemPress(item)}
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

                {listing.type === 'BorrowNeed' ? (
                  <Text
                    style={styles.cardDurationText}
                    numberOfLines={1}
                    ellipsizeMode="tail">
                    {listing.durationText ? `Süre: ${listing.durationText}` : 'Ödünç Talebi'}
                  </Text>
                ) : (
                  <Text
                    style={[styles.cardPrice, listing.isFree && styles.cardPriceFree]}
                    numberOfLines={1}
                    ellipsizeMode="tail">
                    {priceDisplay}
                  </Text>
                )}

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
                      {categoryLabel}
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
              activeOpacity={0.7}
              disabled={toggling}
              onPress={() => void handleRemoveFavorite(item.listingId)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityState={{ selected: fav, busy: toggling }}
              accessibilityLabel={fav ? 'Favorilerden çıkar' : 'Favorilere ekle'}>
              {toggling ? (
                <ActivityIndicator size="small" color={BrandColors.accent} />
              ) : (
                <AppIcon
                  name={fav ? 'heart.fill' : 'heart'}
                  size={15}
                  color={BrandColors.accent}
                />
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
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
          <AppIcon name="arrow.left" size={18} color={BrandColors.primary} />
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

      {/* Tek Sütunlu Yatay İlan Listesi */}
      <FlatList
        data={favorites}
        extraData={favoriteIds}
        keyExtractor={(item) => item.id}
        renderItem={renderFavoriteCard}
        style={styles.list}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: Math.max(insets.bottom + 24, 32) },
        ]}
        ListHeaderComponent={listHeaderElement}
        ListEmptyComponent={listEmptyElement}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={BrandColors.primary}
            colors={[BrandColors.primary]}
          />
        }
      />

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
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: HORIZONTAL_PADDING,
    paddingBottom: 14,
    backgroundColor: BrandColors.surface,
    borderBottomWidth: 1,
    borderBottomColor: BrandColors.border,
    gap: 12,
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: BrandColors.background,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: BrandColors.border,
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
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
    letterSpacing: -0.3,
  },
  countBadge: {
    backgroundColor: BrandColors.accentSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(242, 153, 74, 0.35)',
  },
  countBadgeText: {
    fontSize: 11,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.accentText,
  },
  headerSubtitle: {
    fontSize: 12,
    fontFamily: BrandFonts.medium,
    color: BrandColors.textMuted,
    marginTop: 2,
  },
  list: {
    flex: 1,
  },
  listContent: {
    flexGrow: 1,
    paddingHorizontal: HORIZONTAL_PADDING,
    paddingTop: 14,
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
    fontFamily: BrandFonts.medium,
    color: BrandColors.textMuted,
  },
  inlineErrorBanner: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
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
    fontFamily: BrandFonts.semibold,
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
    backgroundColor: BrandColors.surfaceMuted,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  emptyStateTitle: {
    fontSize: 17,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
  emptyStateSubtext: {
    fontSize: 13,
    fontFamily: BrandFonts.medium,
    color: BrandColors.textMuted,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 19,
    maxWidth: 280,
  },
  exploreButton: {
    backgroundColor: BrandColors.accent,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 12,
    marginTop: 20,
  },
  exploreButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontFamily: BrandFonts.semibold,
  },

  /* Tek Sütun Yatay Kart Düzeni */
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
  typeBadgeBorrow: {
    backgroundColor: 'rgba(180, 83, 9, 0.92)',
  },
  typeBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontFamily: BrandFonts.semibold,
    letterSpacing: 0.35,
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
  cardDurationText: {
    fontSize: 13,
    fontFamily: BrandFonts.semibold,
    color: '#B45309',
    lineHeight: 18,
    marginTop: 2,
    includeFontPadding: false,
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
});
