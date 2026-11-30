import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Eye } from 'lucide-react-native';
import { AppIcon } from '@/components/ui/app-icon';
import { getOrCreateConversationForListing } from '@/constants/messages-data';
import {
  deleteListing,
  getFavorites,
  getListingViewCount,
  incrementListingViewCount,
  isItemFavorite,
  ListingItem,
  MOCK_LISTINGS,
  subscribeFavorites,
  subscribeListings,
  toggleFavorite,
} from '@/constants/mock-data';
import { isCurrentUser } from '@/constants/user';

// Tarih biçimlendirme yardımcısı (Yalnızca geçerli veri varsa)
function formatListingDate(dateStr?: string): string | null {
  if (!dateStr) return null;
  try {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return null;
    return date.toLocaleDateString('tr-TR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return null;
  }
}

// Ücretsiz ilan kontrolü
function isPriceFree(priceStr?: string): boolean {
  if (!priceStr || priceStr.trim() === '') return false;
  const lower = priceStr.toLocaleLowerCase('tr-TR');
  return lower.includes('ücretsiz') || lower.includes('bedava');
}

export default function ListingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string | string[] }>();
  const insets = useSafeAreaInsets();
  const listingId = Array.isArray(id) ? id[0] : id;

  const [favorites, setFavorites] = useState<Record<string, boolean>>(getFavorites());
  const [, setListingsVersion] = useState(0);

  // İlan verisini bul
  const listing: ListingItem | undefined = listingId
    ? MOCK_LISTINGS.find((item) => String(item.id) === String(listingId))
    : undefined;

  // Görüntülenme Sayısı Yönetimi (Yalnızca sayfa açılışında 1 kez artar, re-render'larda tekrar artmaz)
  const recordedListingIdRef = useRef<string | null>(null);
  const [viewCount, setViewCount] = useState<number>(() => {
    return listingId ? getListingViewCount(String(listingId)) : 0;
  });

  useEffect(() => {
    if (!listingId || !listing) return;
    if (recordedListingIdRef.current !== String(listingId)) {
      recordedListingIdRef.current = String(listingId);
      const updatedCount = incrementListingViewCount(String(listingId));
      setViewCount(updatedCount);
    }
  }, [listingId, listing]);

  // Favori ve ilan verisi senkronizasyonu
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

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/home');
    }
  };

  // İlan bulunamadı durumu (Bilinmeyen veya silinmiş ID)
  if (!listing) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <StatusBar style="dark" />
        <View style={styles.notFoundCard}>
          <View style={styles.notFoundIconCircle}>
            <AppIcon name="search" size={32} color="#94A3B8" />
          </View>
          <Text style={styles.notFoundTitle}>İlan Bulunamadı</Text>
          <Text style={styles.notFoundText}>
            Aradığınız ilan yayından kaldırılmış veya mevcut olmayabilir.
          </Text>
          <TouchableOpacity
            style={styles.backButton}
            onPress={handleBack}
            activeOpacity={0.8}
            accessibilityLabel="İlanlara Geri Dön">
            <AppIcon name="arrow.left" size={16} color="#0A2540" />
            <Text style={styles.backButtonText}>İlanlara Geri Dön</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const isFavorite = isItemFavorite(listing, favorites);
  const isOwnListing = isCurrentUser(listing.ownerId);
  const isFree = isPriceFree(listing.price);
  const formattedDate = formatListingDate(listing.createdAt);

  // Favori butonu tıklama
  const handleFavoriteToggle = () => {
    toggleFavorite(listing.id, listing.type);
  };

  // Başka bir öğrencinin ilanı için iletişim butonu
  const handleContactPress = () => {
    if (!listing) return;
    const result = getOrCreateConversationForListing(listing);
    if (!result.conversation) {
      Alert.alert('Bilgi', result.error || 'Bu ilana mesaj gönderilemiyor.');
      return;
    }
    router.push({
      pathname: '/chat/[id]',
      params: { id: result.conversation.id },
    });
  };

  // Kendi ilanıysa düzenleme akışı
  const handleEditListing = () => {
    router.push({
      pathname: '/edit-listing/[id]',
      params: { id: listing.id },
    });
  };

  // Kendi ilanıysa desteklenen silme akışı
  const handleDeleteListing = () => {
    Alert.alert(
      'İlanı Yayından Kaldır',
      `"${listing.title}" başlıklı ilanınızı silmek istediğinize emin misiniz? Bu işlem geri alınamaz.`,
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Evet, Kaldır',
          style: 'destructive',
          onPress: () => {
            const deleted = deleteListing(listing.id);
            if (!deleted) {
              Alert.alert('Hata', 'Bu ilanı silme yetkiniz bulunmamaktadır.');
              return;
            }
            Alert.alert('İlan Silindi', 'İlanınız başarıyla yayından kaldırıldı.');
            handleBack();
          },
        },
      ]
    );
  };

  // İlan sahibinin baş harfleri
  const initials = listing.userName
    ? listing.userName
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : 'İÜ';

  return (
    <View style={styles.screenContainer}>
      <StatusBar style="dark" />

      {/* 1. Üst Navigasyon Çubuğu */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top + 6, 14) }]}>
        <TouchableOpacity
          onPress={handleBack}
          style={styles.headerIconButton}
          activeOpacity={0.7}
          accessibilityLabel="Geri Dön">
          <AppIcon name="arrow.left" size={18} color="#0A2540" />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>İlan Detayı</Text>

        <TouchableOpacity
          onPress={handleFavoriteToggle}
          style={[
            styles.headerIconButton,
            isFavorite && styles.headerIconButtonFavoriteActive,
          ]}
          activeOpacity={0.7}
          accessibilityLabel={isFavorite ? 'Favorilerden Çıkar' : 'Favorilere Ekle'}>
          <AppIcon
            name={isFavorite ? 'heart.fill' : 'heart'}
            size={19}
            color="#EF4444"
          />
        </TouchableOpacity>
      </View>

      {/* 2. Kaydırılabilir İçerik Alanı */}
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 92, 112) },
        ]}
        showsVerticalScrollIndicator={false}
        style={styles.scrollView}>
        {/* A. Büyük İlan Görseli Alanı (Gerçek görsel varsa göster; yoksa kategori ikonunu kullan) */}
        <View style={styles.heroVisualContainer}>
          {listing.imageUrl ? (
            <Image
              source={{ uri: listing.imageUrl }}
              style={styles.heroImage}
              contentFit="cover"
              accessibilityLabel={listing.title}
            />
          ) : (
            <View style={[styles.heroIconWrapper, { backgroundColor: listing.cardColor || '#F8FAFC' }]}>
              <View style={styles.heroIconCircle}>
                <AppIcon name={listing.icon} size={68} color="#0A2540" />
              </View>
              <View style={styles.categoryBadgeOverlay}>
                <AppIcon name="sparkles" size={12} color="#0A2540" />
                <Text style={styles.categoryBadgeOverlayText}>{listing.category}</Text>
              </View>
            </View>
          )}

          {/* Sizin İlanınız Rozeti */}
          {isOwnListing && (
            <View style={styles.ownListingHeroBadge}>
              <Text style={styles.ownListingHeroBadgeText}>Sizin İlanınız</Text>
            </View>
          )}
        </View>

        {/* B. İlan Detayları (İstenen sıralama ile) */}
        <View style={styles.contentBody}>
          {/* 1. İlan Başlığı */}
          <Text style={styles.title}>{listing.title}</Text>

          {/* 2. Satılık / Kiralık Türü Rozeti */}
          <View style={styles.typeRow}>
            <View
              style={[
                styles.typeBadge,
                listing.type === 'KIRALIK' && styles.typeBadgeKiralik,
              ]}>
              <AppIcon
                name={listing.type === 'KIRALIK' ? 'clock' : 'tag'}
                size={13}
                color="#FFFFFF"
              />
              <Text style={styles.typeBadgeText}>
                {listing.type === 'KIRALIK' ? 'KİRALIK' : 'SATILIK'}
              </Text>
            </View>

            {isOwnListing && (
              <View style={styles.ownListingTag}>
                <Text style={styles.ownListingTagText}>Benim İlanım</Text>
              </View>
            )}
          </View>

          {/* 3. Fiyat veya Ücretsiz Bilgisi */}
          <View style={styles.priceContainer}>
            {listing.type === 'SATILIK' ? (
              isFree ? (
                <View style={styles.freePriceWrapper}>
                  <Text style={styles.freePriceTitle}>Ücretsiz</Text>
                  <View style={styles.freePill}>
                    <Text style={styles.freePillText}>Öğrenci Dayanışması</Text>
                  </View>
                </View>
              ) : listing.price ? (
                <View style={styles.priceRow}>
                  <Text style={styles.priceValue}>{listing.price}</Text>
                </View>
              ) : null
            ) : (
              /* Kiralık İlan Fiyatı & Varsa Süre Bilgisi */
              <View style={styles.rentalPriceBlock}>
                {listing.price ? (
                  <Text style={styles.priceValue}>{listing.price}</Text>
                ) : null}

                {/* Süre bilgisi yalnızca mevcut veride varsa gösterilir */}
                {listing.duration ? (
                  <View style={styles.rentalDurationTag}>
                    <AppIcon name="clock" size={13} color="#0A2540" />
                    <Text style={styles.rentalDurationTagText}>
                      Kiralama Süresi: {listing.duration}
                    </Text>
                  </View>
                ) : listing.rentalPeriod ? (
                  <View style={styles.rentalDurationTag}>
                    <AppIcon name="clock" size={13} color="#0A2540" />
                    <Text style={styles.rentalDurationTagText}>
                      Periyot: {listing.rentalPeriod}
                    </Text>
                  </View>
                ) : null}
              </View>
            )}
          </View>

          {/* 4. İlan Nitelikleri Izgarası: Kategori, Ürün Durumu, Konum, İlan Tarihi */}
          <View style={styles.specsCard}>
            {/* Kategori */}
            <View style={styles.specItem}>
              <View style={styles.specLabelGroup}>
                <AppIcon name={listing.icon} size={15} color="#0A2540" />
                <Text style={styles.specLabel}>Kategori</Text>
              </View>
              <Text style={styles.specValue}>{listing.category}</Text>
            </View>

            {/* Ürün Durumu (veri varsa) */}
            {listing.condition && (
              <>
                <View style={styles.specDivider} />
                <View style={styles.specItem}>
                  <View style={styles.specLabelGroup}>
                    <AppIcon name="tag" size={15} color="#0A2540" />
                    <Text style={styles.specLabel}>Ürün Durumu</Text>
                  </View>
                  <Text style={styles.specValue}>{listing.condition}</Text>
                </View>
              </>
            )}

            {/* Konum (veri varsa) */}
            {listing.location && (
              <>
                <View style={styles.specDivider} />
                <View style={styles.specItem}>
                  <View style={styles.specLabelGroup}>
                    <AppIcon name="location" size={15} color="#0A2540" />
                    <Text style={styles.specLabel}>Konum / Kampüs</Text>
                  </View>
                  <Text style={styles.specValue}>{listing.location}</Text>
                </View>
              </>
            )}

            {/* Görüntülenme Sayısı */}
            <View style={styles.specDivider} />
            <View
              style={styles.specItem}
              accessibilityLabel={`Görüntülenme sayısı: ${viewCount}`}>
              <View style={styles.specLabelGroup}>
                <Eye size={15} color="#0A2540" />
                <Text style={styles.specLabel}>Görüntülenme</Text>
              </View>
              <Text style={styles.specValue}>{viewCount} görüntülenme</Text>
            </View>

            {/* İlan Tarihi (veri varsa) */}
            {formattedDate && (
              <>
                <View style={styles.specDivider} />
                <View style={styles.specItem}>
                  <View style={styles.specLabelGroup}>
                    <AppIcon name="clock" size={15} color="#0A2540" />
                    <Text style={styles.specLabel}>İlan Tarihi</Text>
                  </View>
                  <Text style={styles.specValue}>{formattedDate}</Text>
                </View>
              </>
            )}
          </View>

          {/* 5. İlan Sahibinin Adı ve Profil Bilgileri (veri varsa) */}
          {listing.userName && (
            <View style={styles.sectionBlock}>
              <Text style={styles.sectionTitle}>İlan Sahibi</Text>
              <View style={styles.sellerCard}>
                <View style={styles.avatarCircle}>
                  <Text style={styles.avatarText}>{initials}</Text>
                </View>
                <View style={styles.sellerInfo}>
                  <View style={styles.sellerNameRow}>
                    <Text style={styles.sellerName}>{listing.userName}</Text>
                    {isOwnListing && (
                      <View style={styles.sellerSelfBadge}>
                        <Text style={styles.sellerSelfBadgeText}>Siz</Text>
                      </View>
                    )}
                  </View>
                  {listing.userFaculty && (
                    <Text style={styles.sellerFaculty}>{listing.userFaculty}</Text>
                  )}
                  <View style={styles.verifiedRow}>
                    <AppIcon name="check" size={12} color="#059669" />
                    <Text style={styles.verifiedText}>İstanbul Üniversitesi Öğrencisi</Text>
                  </View>
                </View>
              </View>
            </View>
          )}

          {/* 6. İlan Açıklaması */}
          <View style={styles.sectionBlock}>
            <Text style={styles.sectionTitle}>İlan Açıklaması</Text>
            <View style={styles.descriptionBox}>
              <Text style={styles.descriptionText}>
                {listing.borrowNotice && listing.borrowNotice.trim().length > 0
                  ? listing.borrowNotice
                  : 'İlan sahibi tarafından ek bir açıklama belirtilmemiştir.'}
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* 3. Sabit ve Erişilebilir Alt Buton Alanı */}
      <View
        style={[
          styles.bottomFixedContainer,
          { paddingBottom: Math.max(insets.bottom, 16) },
        ]}>
        {isOwnListing ? (
          /* Kendi ilanıysa Düzenle ve Yayından Kaldır butonları */
          <View style={styles.ownListingActionsRow}>
            <TouchableOpacity
              style={styles.editButton}
              onPress={handleEditListing}
              activeOpacity={0.88}
              accessibilityLabel="İlanı Düzenle">
              <AppIcon name="sliders-horizontal" size={16} color="#FFFFFF" />
              <Text style={styles.editButtonText}>İlanı Düzenle</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.deleteButtonSmall}
              onPress={handleDeleteListing}
              activeOpacity={0.88}
              accessibilityLabel="İlanı Yayından Kaldır">
              <AppIcon name="close" size={15} color="#DC2626" />
              <Text style={styles.deleteButtonSmallText}>Kaldır</Text>
            </TouchableOpacity>
          </View>
        ) : (
          /* Başka bir öğrencinin ilanı için iletişim butonu */
          <TouchableOpacity
            style={styles.contactButton}
            onPress={handleContactPress}
            activeOpacity={0.88}
            accessibilityLabel="Satıcıya Mesaj Gönder">
            <AppIcon name="chat" size={18} color="#FFFFFF" />
            <Text style={styles.contactButtonText}>Satıcıya Mesaj Gönder</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },

  /* 1. Üst Navigasyon */
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  headerIconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F8FAFC',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  headerIconButtonFavoriteActive: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0A2540',
    letterSpacing: -0.3,
  },

  /* Kaydırılabilir İçerik */
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },

  /* A. Büyük İlan Görseli Alanı */
  heroVisualContainer: {
    width: '100%',
    height: 240,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    marginBottom: 16,
    position: 'relative',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroIconWrapper: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  heroIconCircle: {
    width: 108,
    height: 108,
    borderRadius: 54,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#0A2540',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  categoryBadgeOverlay: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  categoryBadgeOverlayText: {
    color: '#0A2540',
    fontSize: 12,
    fontWeight: '600',
  },
  ownListingHeroBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    backgroundColor: '#0A2540',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  ownListingHeroBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },

  /* B. İçerik Alanı */
  contentBody: {
    gap: 16,
  },

  /* 1. Başlık */
  title: {
    fontSize: 23,
    fontWeight: '800',
    color: '#0F172A',
    lineHeight: 30,
    letterSpacing: -0.4,
  },

  /* 2. Tür Rozeti */
  typeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#0A2540',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 7,
  },
  typeBadgeKiralik: {
    backgroundColor: '#0F4C81',
  },
  typeBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  ownListingTag: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  ownListingTagText: {
    color: '#1D4ED8',
    fontSize: 11,
    fontWeight: '600',
  },

  /* 3. Fiyat Alanı */
  priceContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  priceValue: {
    fontSize: 26,
    fontWeight: '800',
    color: '#0A2540',
    letterSpacing: -0.5,
  },
  freePriceWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  freePriceTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: '#059669',
    letterSpacing: -0.5,
  },
  freePill: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  freePillText: {
    color: '#065F46',
    fontSize: 12,
    fontWeight: '600',
  },
  rentalPriceBlock: {
    gap: 8,
  },
  rentalDurationTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  rentalDurationTagText: {
    color: '#0A2540',
    fontSize: 12,
    fontWeight: '600',
  },

  /* 4. Nitelikler Izgarası (Kategori, Durum, Konum, Tarih) */
  specsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  specItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  specLabelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  specLabel: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '500',
  },
  specValue: {
    fontSize: 13,
    color: '#0F172A',
    fontWeight: '600',
    maxWidth: '55%',
    textAlign: 'right',
  },
  specDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
  },

  /* 5 & 6. Bölüm Blokları */
  sectionBlock: {
    gap: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0A2540',
    letterSpacing: -0.2,
  },

  /* İlan Sahibi Kartı */
  sellerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  avatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#0A2540',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  sellerInfo: {
    flex: 1,
  },
  sellerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sellerName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  sellerSelfBadge: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  sellerSelfBadgeText: {
    color: '#1D4ED8',
    fontSize: 10,
    fontWeight: '700',
  },
  sellerFaculty: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  verifiedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  verifiedText: {
    fontSize: 11,
    color: '#059669',
    fontWeight: '600',
  },

  /* İlan Açıklaması Kutusu */
  descriptionBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
  },
  descriptionText: {
    fontSize: 14,
    color: '#334155',
    lineHeight: 22,
  },

  /* 3. Sabit Alt Buton Alanı */
  bottomFixedContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    shadowColor: '#0A2540',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 4,
  },
  contactButton: {
    backgroundColor: '#0A2540',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 50,
    borderRadius: 14,
  },
  contactButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  deleteButton: {
    backgroundColor: '#DC2626',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 50,
    borderRadius: 14,
  },
  deleteButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  ownListingActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  editButton: {
    flex: 1,
    backgroundColor: '#0A2540',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 50,
    borderRadius: 14,
    shadowColor: '#0A2540',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.16,
    shadowRadius: 6,
    elevation: 3,
  },
  editButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  deleteButtonSmall: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 50,
    paddingHorizontal: 16,
    borderRadius: 14,
  },
  deleteButtonSmallText: {
    color: '#DC2626',
    fontSize: 14,
    fontWeight: '700',
  },

  /* Bulunamadı Durumu */
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#F8FAFC',
  },
  notFoundCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    maxWidth: 320,
    width: '100%',
  },
  notFoundIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  notFoundTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0A2540',
    marginBottom: 6,
  },
  notFoundText: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  backButtonText: {
    color: '#0A2540',
    fontSize: 13,
    fontWeight: '600',
  },
});
