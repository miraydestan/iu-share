import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import {
  Dimensions,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  ListingItem,
  MOCK_LISTINGS,
  getFavorites,
  isItemFavorite,
  subscribeFavorites,
  subscribeListings,
  toggleFavorite,
} from '@/constants/mock-data';
import { AppIcon } from '@/components/ui/app-icon';

export default function FavoritesScreen() {
  const insets = useSafeAreaInsets();
  const [favorites, setFavorites] = useState<Record<string, boolean>>(getFavorites());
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

  // SATILIK, KIRALIK ve ODUNC_TALEBI kategorilerindeki tüm favoriler
  const favoriteListings = MOCK_LISTINGS.filter((item) => isItemFavorite(item, favorites));

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/home');
    }
  };

  const handleItemPress = (item: ListingItem) => {
    if (item.type === 'ODUNC_TALEBI') {
      router.push({
        pathname: '/borrow-request/[id]',
        params: { id: item.id },
      });
    } else {
      router.push({
        pathname: '/listing/[id]',
        params: { id: item.id },
      });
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
              <Text style={styles.countBadgeText}>
                {favoriteListings.length} İlan
              </Text>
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
        showsVerticalScrollIndicator={false}>
        {favoriteListings.length === 0 ? (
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
          <View style={styles.listingsGrid}>
            {favoriteListings.map((listing) => {
              const isFav = isItemFavorite(listing, favorites);

              return (
                <View key={`${listing.type}_${listing.id}`} style={styles.cardWrapper}>
                  <TouchableOpacity
                    style={styles.cardContainer}
                    activeOpacity={0.85}
                    onPress={() => handleItemPress(listing)}
                    accessibilityLabel={`${listing.title}, ${listing.category}`}>
                    {/* Görsel Alanı */}
                    <View
                      style={[
                        styles.imagePlaceholder,
                        { backgroundColor: listing.cardColor || '#F8FAFC' },
                      ]}>
                      {/* SATILIK / KİRALIK / ÖDÜNÇ Rozeti */}
                      <View
                        style={[
                          styles.typeBadge,
                          listing.type === 'KIRALIK' && styles.typeBadgeKiralik,
                          listing.type === 'ODUNC_TALEBI' && styles.typeBadgeOdunc,
                        ]}>
                        <Text
                          style={[
                            styles.typeBadgeText,
                            listing.type === 'KIRALIK' && styles.typeBadgeTextKiralik,
                            listing.type === 'ODUNC_TALEBI' && styles.typeBadgeTextOdunc,
                          ]}>
                          {listing.type === 'KIRALIK'
                            ? 'KİRALIK'
                            : listing.type === 'ODUNC_TALEBI'
                            ? 'ÖDÜNÇ'
                            : 'SATILIK'}
                        </Text>
                      </View>

                      {/* Favori Kalp Butonu (Tıklanınca favoriden kaldırır) */}
                      <TouchableOpacity
                        style={styles.favoriteButton}
                        activeOpacity={0.7}
                        onPress={() => toggleFavorite(listing.id, listing.type)}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        accessibilityLabel={isFav ? 'Favorilerden Çıkar' : 'Favorilere Ekle'}>
                        <AppIcon
                          name={isFav ? 'heart.fill' : 'heart'}
                          size={14}
                          color="#EF4444"
                        />
                      </TouchableOpacity>

                      {/* İkon veya Görsel */}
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

                      {/* Kategori Etiketi */}
                      <View style={styles.categorySmallBadge}>
                        <Text style={styles.categorySmallBadgeText}>
                          {listing.category}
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
                        {listing.price ? (
                          <Text style={styles.cardPrice}>{listing.price}</Text>
                        ) : listing.duration ? (
                          <Text style={styles.cardDurationText}>Süre: {listing.duration}</Text>
                        ) : (
                          <Text style={styles.cardPrice}>Ödünç</Text>
                        )}
                      </View>

                      <View style={styles.cardDivider} />

                      <View style={styles.cardFooter}>
                        <View style={styles.footerRow}>
                          <AppIcon name="location" size={11} color="#64748B" />
                          <Text
                            style={styles.metaLocation}
                            numberOfLines={1}>
                            {listing.location}
                          </Text>
                        </View>
                        <View style={styles.footerRow}>
                          <AppIcon name="user" size={11} color="#64748B" />
                          <Text
                            style={styles.metaUser}
                            numberOfLines={1}>
                            {listing.userName}
                          </Text>
                        </View>
                      </View>
                    </View>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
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
  emptyHeartIcon: {
    fontSize: 34,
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
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  cardImage: {
    width: '100%',
    height: '100%',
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
  favoriteIconText: {
    fontSize: 14,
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
});
