import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Eye } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ReportModal } from '@/components/report-modal';
import { AppIcon } from '@/components/ui/app-icon';
import {
  ImageLightboxModal,
  type LightboxImageItem,
} from '@/components/ui/image-lightbox-modal';
import { buildAuthorizedImageSource, resolveMediaUrl } from '@/config/api';
import { BrandColors, BrandFonts } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useFavorites } from '@/context/favorites-context';
import { useMessaging } from '@/context/messaging-context';
import { apiClient } from '@/services/api-client';
import { ApiError, getErrorMessage } from '@/services/api-error';
import {
  formatListingPrice,
  formatTurkishDate,
  getCategoryIcon,
  getCategoryLabel,
  getInitials,
  getRentalPeriodLabel,
  LISTING_CONDITION_LABELS,
  LISTING_TYPE_LABELS,
} from '@/services/listing-mapper';
import { listingService } from '@/services/listing-service';
import { listingsRefreshBus } from '@/services/listings-refresh-bus';
import { tokenStorage } from '@/services/token-storage';
import { userService } from '@/services/user-service';
import type { ListingDetailDto } from '@/types/api';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export default function ListingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string | string[] }>();
  const insets = useSafeAreaInsets();
  const listingId = Array.isArray(id) ? id[0] : id;

  const { user } = useAuth();
  const { isFavorite, isToggling, toggleFavorite } = useFavorites();
  const { openConversationForListing } = useMessaging();

  const [listing, setListing] = useState<ListingDetailDto | null>(null);
  const [viewCount, setViewCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isStartingChat, setIsStartingChat] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [failedImageIds, setFailedImageIds] = useState<Set<string>>(() => new Set());
  const [lightboxVisible, setLightboxVisible] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [reportTarget, setReportTarget] = useState<{
    type: 'User' | 'Listing';
    id: string;
    label: string;
  } | null>(null);
  const trackedViewIdRef = useRef<string | null>(null);
  const isDeletedRef = useRef(false);

  const loadListing = useCallback(async () => {
    if (isDeletedRef.current) return;
    if (!listingId) {
      setErrorMessage('Geçersiz ilan kimliği.');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    try {
      const detail = await listingService.getById(listingId);
      setListing(detail);
      setViewCount(detail.viewCount);

      if (trackedViewIdRef.current !== listingId) {
        trackedViewIdRef.current = listingId;
        void listingService
          .incrementViewCount(listingId)
          .then((res) => setViewCount(res.viewCount))
          .catch(() => {
            // View tracking failure should not break detail rendering.
          });
      }
    } catch (err) {
      setListing(null);
      setErrorMessage(
        err instanceof ApiError && err.status === 404
          ? 'Aradığınız ilan yayından kaldırılmış veya mevcut değil.'
          : getErrorMessage(err, 'İlan detayı yüklenemedi.')
      );
    } finally {
      setIsLoading(false);
    }
  }, [listingId]);

  useEffect(() => {
    let cancelled = false;
    void tokenStorage.getAccessToken().then((token) => {
      if (!cancelled) {
        setAuthToken(token);
      }
    });
    const unsubTokensRefreshed = apiClient.onTokensRefreshed((tokens) => {
      if (!cancelled) {
        setAuthToken(tokens.accessToken);
        setFailedImageIds(new Set());
      }
    });
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void loadListing();
      }
    });
    const unsub = listingsRefreshBus.subscribe(() => {
      void loadListing();
    });
    return () => {
      cancelled = true;
      unsubTokensRefreshed();
      unsub();
    };
  }, [loadListing]);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/home');
    }
  };

  const handleToggleFavorite = async () => {
    if (!listing) return;
    try {
      await toggleFavorite(listing.id);
    } catch (err) {
      Alert.alert('Favori Güncellenemedi', getErrorMessage(err));
    }
  };

  const handleDelete = () => {
    if (!listing || isDeleting) return;

    Alert.alert(
      'İlanı Yayından Kaldır',
      `"${listing.title}" başlıklı ilanınızı silmek istediğinize emin misiniz?`,
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Evet, Sil',
          style: 'destructive',
          onPress: async () => {
            setIsDeleting(true);
            try {
              isDeletedRef.current = true;
              await listingService.softDelete(listing.id);
              listingsRefreshBus.notifyChanged();
              handleBack();
              Alert.alert('İlan Silindi', 'İlanınız başarıyla yayından kaldırıldı.');
            } catch (err) {
              isDeletedRef.current = false;
              Alert.alert('Silme Başarısız', getErrorMessage(err));
            } finally {
              setIsDeleting(false);
            }
          },
        },
      ]
    );
  };

  if (isLoading) {
    return (
      <View style={styles.centerContainer}>
        <StatusBar style="dark" />
        <ActivityIndicator size="large" color="#0A2540" />
        <Text style={styles.centerSubtext}>İlan yükleniyor...</Text>
      </View>
    );
  }

  if (!listing) {
    return (
      <View style={styles.centerContainer}>
        <StatusBar style="dark" />
        <View style={styles.notFoundCard}>
          <AppIcon name="search" size={32} color="#94A3B8" />
          <Text style={styles.notFoundTitle}>İlan Bulunamadı</Text>
          <Text style={styles.notFoundText}>
            {errorMessage ?? 'Aradığınız ilan mevcut değil.'}
          </Text>
          <View style={styles.notFoundActions}>
            <TouchableOpacity style={styles.secondaryBtn} onPress={handleBack}>
              <Text style={styles.secondaryBtnText}>Geri Dön</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.primaryBtnSmall} onPress={() => void loadListing()}>
              <Text style={styles.primaryBtnSmallText}>Tekrar Dene</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  const isOwnListing = user?.id === listing.ownerId;
  const fav = isFavorite(listing.id);
  const favBusy = isToggling(listing.id);
  const formattedDate = formatTurkishDate(listing.createdAtUtc);
  const formattedPrice = formatListingPrice(listing);
  const validImages = listing.images.filter((img) => !failedImageIds.has(img.id));
  const lightboxItems: LightboxImageItem[] = [];
  validImages.forEach((img, idx) => {
    const source = buildAuthorizedImageSource(img.imageUrl, authToken);
    if (source) {
      lightboxItems.push({
        id: img.id,
        source,
        accessibilityLabel: `${listing.title} - Görsel ${idx + 1}`,
      });
    }
  });

  return (
    <View style={styles.screenContainer}>
      <StatusBar style="light" />

      <View style={[styles.header, { paddingTop: Math.max(insets.top + 6, 14) }]}>
        <TouchableOpacity
          onPress={handleBack}
          style={styles.headerIconButton}
          accessibilityLabel="Geri Dön">
          <AppIcon name="arrow.left" size={18} color={BrandColors.onPrimary} />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>İlan Detayı</Text>

        <TouchableOpacity
          onPress={() => void handleToggleFavorite()}
          disabled={favBusy}
          style={[styles.headerIconButton, fav && styles.headerIconButtonFav]}
          accessibilityRole="button"
          accessibilityState={{ selected: fav, busy: favBusy }}
          accessibilityLabel={fav ? 'Favorilerden çıkar' : 'Favorilere ekle'}>
          <AppIcon
            name={fav ? 'heart.fill' : 'heart'}
            size={19}
            color={BrandColors.accent}
          />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom + 100, 120) }}
        showsVerticalScrollIndicator={false}>
        {/* Görseller */}
        <View style={styles.heroContainer}>
          {lightboxItems.length > 0 ? (
            <ScrollView
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              style={styles.galleryScroll}>
              {lightboxItems.map((item, idx) => (
                <TouchableOpacity
                  key={item.id}
                  activeOpacity={0.92}
                  onPress={() => {
                    setLightboxIndex(idx);
                    setLightboxVisible(true);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${listing.title} fotoğrafını büyüt (${idx + 1}/${lightboxItems.length})`}>
                  <Image
                    source={item.source}
                    style={styles.heroImage}
                    contentFit="cover"
                    onError={() =>
                      setFailedImageIds((prev) => {
                        const next = new Set(prev);
                        next.add(item.id);
                        return next;
                      })
                    }
                  />
                </TouchableOpacity>
              ))}
            </ScrollView>
          ) : (
            <View style={styles.heroPlaceholder}>
              <View style={styles.heroIconCircle}>
                <AppIcon name={getCategoryIcon(listing.category)} size={56} color="#0A2540" />
              </View>
              <Text style={styles.heroCategoryLabel}>{getCategoryLabel(listing.category)}</Text>
            </View>
          )}

          {validImages.length > 1 && (
            <View style={styles.imageCountBadge}>
              <Text style={styles.imageCountBadgeText}>{validImages.length} görsel</Text>
            </View>
          )}

          {isOwnListing && (
            <View style={styles.ownBadge}>
              <Text style={styles.ownBadgeText}>Sizin İlanınız</Text>
            </View>
          )}
        </View>

        <View style={styles.contentBody}>
          <Text style={styles.title}>{listing.title}</Text>

          <View style={styles.badgesRow}>
            <View style={[styles.typeBadge, listing.type === 'Rent' && styles.typeBadgeRent]}>
              <Text style={styles.typeBadgeText}>{LISTING_TYPE_LABELS[listing.type]}</Text>
            </View>
            {isOwnListing && (
              <View style={styles.ownTag}>
                <Text style={styles.ownTagText}>Benim İlanım</Text>
              </View>
            )}
          </View>

          <View style={styles.priceBlock}>
            <Text style={[styles.priceValue, listing.isFree && styles.priceFree]}>
              {formattedPrice}
            </Text>
            {listing.type === 'Rent' && (listing.durationText || listing.rentalPeriod) && (
              <View style={styles.durationTag}>
                <AppIcon name="clock" size={13} color="#0A2540" />
                <Text style={styles.durationTagText}>
                  {listing.durationText
                    ? `Süre: ${listing.durationText}`
                    : `Periyot: ${getRentalPeriodLabel(listing.rentalPeriod)}`}
                </Text>
              </View>
            )}
          </View>

          {/* Özellikler */}
          <View style={styles.specsCard}>
            <View style={styles.specRow}>
              <Text style={styles.specLabel}>Kategori</Text>
              <Text style={styles.specValue}>{getCategoryLabel(listing.category)}</Text>
            </View>

            {listing.condition && (
              <>
                <View style={styles.specDivider} />
                <View style={styles.specRow}>
                  <Text style={styles.specLabel}>Ürün Durumu</Text>
                  <Text style={styles.specValue}>
                    {LISTING_CONDITION_LABELS[listing.condition]}
                  </Text>
                </View>
              </>
            )}

            <View style={styles.specDivider} />
            <View style={styles.specRow}>
              <Text style={styles.specLabel}>Konum / Kampüs</Text>
              <Text style={styles.specValue}>{listing.location}</Text>
            </View>

            <View style={styles.specDivider} />
            <View style={styles.specRow}>
              <View style={styles.specLabelIconRow}>
                <Eye size={14} color="#475569" />
                <Text style={styles.specLabel}>Görüntülenme</Text>
              </View>
              <Text style={styles.specValue}>{viewCount}</Text>
            </View>

            {formattedDate && (
              <>
                <View style={styles.specDivider} />
                <View style={styles.specRow}>
                  <Text style={styles.specLabel}>İlan Tarihi</Text>
                  <Text style={styles.specValue}>{formattedDate}</Text>
                </View>
              </>
            )}
          </View>

          {/* İlan Sahibi */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>İlan Sahibi</Text>
            <View style={styles.ownerCard}>
              <View style={styles.ownerAvatar}>
                {resolveMediaUrl(listing.owner.avatarUrl) ? (
                  <Image
                    source={{ uri: resolveMediaUrl(listing.owner.avatarUrl)! }}
                    style={styles.ownerAvatarImg}
                    contentFit="cover"
                  />
                ) : (
                  <Text style={styles.ownerAvatarText}>{getInitials(listing.owner.fullName)}</Text>
                )}
              </View>
              <View style={styles.ownerInfo}>
                <Text style={styles.ownerName}>
                  {listing.owner.fullName} {isOwnListing ? '(Siz)' : ''}
                </Text>
                <Text style={styles.ownerSub}>
                  {[listing.owner.university, listing.owner.faculty].filter(Boolean).join(' • ')}
                </Text>
                {listing.owner.isVerifiedStudent && (
                  <View style={styles.verifiedRow}>
                    <AppIcon name="check" size={12} color="#059669" />
                    <Text style={styles.verifiedText}>Doğrulanmış Öğrenci</Text>
                  </View>
                )}
              </View>
              {!isOwnListing && (
                <View style={styles.ownerActionButtons}>
                  <TouchableOpacity
                    style={styles.reportOwnerBtn}
                    activeOpacity={0.75}
                    accessibilityLabel="Kullanıcıyı Şikâyet Et"
                    onPress={() =>
                      setReportTarget({
                        type: 'User',
                        id: listing.owner.id,
                        label: listing.owner.fullName,
                      })
                    }>
                    <AppIcon name="info" size={14} color="#B45309" />
                    <Text style={styles.reportOwnerBtnText}>Şikâyet Et</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.blockOwnerBtn}
                    activeOpacity={0.75}
                    accessibilityLabel="Kullanıcıyı Engelle"
                    onPress={() => {
                      Alert.alert(
                        'Kullanıcıyı Engelle',
                        `${listing.owner.fullName} adlı kullanıcıyı engellemek istediğinize emin misiniz? Engellediğinizde birbirinize mesaj gönderemezsiniz.`,
                        [
                          { text: 'Vazgeç', style: 'cancel' },
                          {
                            text: 'Engelle',
                            style: 'destructive',
                            onPress: () => {
                              void (async () => {
                                try {
                                  await userService.blockUser(listing.owner.id);
                                  Alert.alert('Kullanıcı Engellendi', `${listing.owner.fullName} engellendi.`);
                                } catch (err) {
                                  Alert.alert('İşlem Başarısız', getErrorMessage(err, 'Kullanıcı engellenemedi.'));
                                }
                              })();
                            },
                          },
                        ]
                      );
                    }}>
                    <AppIcon name="block" size={14} color="#DC2626" />
                    <Text style={styles.blockOwnerBtnText}>Engelle</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </View>

          {/* Açıklama */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Açıklama</Text>
            <View style={styles.descriptionCard}>
              <Text style={styles.descriptionText}>{listing.description}</Text>
            </View>
          </View>

          {!isOwnListing && (
            <TouchableOpacity
              style={styles.reportListingBtn}
              activeOpacity={0.75}
              accessibilityLabel="İlanı Şikâyet Et"
              onPress={() =>
                setReportTarget({
                  type: 'Listing',
                  id: listing.id,
                  label: listing.title,
                })
              }>
              <AppIcon name="info" size={15} color="#B45309" />
              <Text style={styles.reportListingBtnText}>İlanı Şikâyet Et</Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>

      {/* Alt Aksiyon Çubuğu */}
      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom + 12, 16) }]}>
        {isOwnListing ? (
          <View style={styles.ownerActionsRow}>
            <TouchableOpacity
              style={styles.editActionBtn}
              onPress={() =>
                router.push({ pathname: '/edit-listing/[id]', params: { id: listing.id } })
              }
              disabled={isDeleting}>
              <AppIcon name="edit" size={16} color="#FFFFFF" />
              <Text style={styles.editActionBtnText}>İlanı Düzenle</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.deleteActionBtn}
              onPress={handleDelete}
              disabled={isDeleting}>
              {isDeleting ? (
                <ActivityIndicator color="#DC2626" />
              ) : (
                <>
                  <AppIcon name="trash" size={16} color="#DC2626" />
                  <Text style={styles.deleteActionBtnText}>Sil</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.contactBtn}
            activeOpacity={0.85}
            disabled={isStartingChat}
            onPress={async () => {
              if (isStartingChat) return;
              setIsStartingChat(true);
              try {
                const conversation = await openConversationForListing(listing.id);
                router.push({
                  pathname: '/chat/[id]',
                  params: { id: conversation.id },
                });
              } catch (err) {
                Alert.alert('Sohbet Başlatılamadı', getErrorMessage(err));
              } finally {
                setIsStartingChat(false);
              }
            }}>
            {isStartingChat ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <>
                <AppIcon name="chat" size={17} color="#FFFFFF" />
                <Text style={styles.contactBtnText}>Satıcıyla İletişime Geç</Text>
              </>
            )}
          </TouchableOpacity>
        )}
      </View>

      <ImageLightboxModal
        visible={lightboxVisible}
        images={lightboxItems}
        initialIndex={lightboxIndex}
        onClose={() => setLightboxVisible(false)}
      />

      {reportTarget && (
        <ReportModal
          visible
          targetType={reportTarget.type}
          targetId={reportTarget.id}
          targetLabel={reportTarget.label}
          onClose={() => setReportTarget(null)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
    backgroundColor: BrandColors.background,
  },
  centerContainer: {
    flex: 1,
    backgroundColor: BrandColors.background,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 10,
  },
  centerSubtext: {
    fontSize: 13.5,
    color: '#64748B',
  },
  notFoundCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 24,
    alignItems: 'center',
    gap: 8,
    width: '100%',
    maxWidth: 360,
  },
  notFoundTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  notFoundText: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
  },
  notFoundActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  secondaryBtnText: {
    color: '#334155',
    fontWeight: '700',
    fontSize: 13,
  },
  primaryBtnSmall: {
    backgroundColor: '#0A2540',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  primaryBtnSmallText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: BrandColors.primary,
  },
  headerIconButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(250, 246, 239, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(250, 246, 239, 0.22)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerIconButtonFav: {
    backgroundColor: BrandColors.accentSoft,
    borderColor: 'rgba(242, 153, 74, 0.45)',
  },
  headerTitle: {
    fontSize: 17,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.onPrimary,
  },
  scrollView: {
    flex: 1,
  },
  heroContainer: {
    width: '100%',
    height: 250,
    backgroundColor: '#E2E8F0',
    position: 'relative',
  },
  galleryScroll: {
    width: '100%',
    height: '100%',
  },
  heroImage: {
    width: SCREEN_WIDTH,
    height: 250,
  },
  heroPlaceholder: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  heroIconCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCategoryLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  imageCountBadge: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  imageCountBadgeText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
  },
  ownBadge: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: BrandColors.primary,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  ownBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontFamily: BrandFonts.semibold,
  },
  contentBody: {
    padding: 18,
  },
  title: {
    fontSize: 21,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
    lineHeight: 28,
  },
  badgesRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  typeBadge: {
    backgroundColor: BrandColors.primary,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  typeBadgeRent: {
    backgroundColor: BrandColors.accent,
  },
  typeBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontFamily: BrandFonts.semibold,
  },
  ownTag: {
    backgroundColor: BrandColors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  ownTagText: {
    color: BrandColors.primary,
    fontSize: 11,
    fontFamily: BrandFonts.semibold,
  },
  priceBlock: {
    marginTop: 14,
    marginBottom: 16,
  },
  priceValue: {
    fontSize: 24,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
  priceFree: {
    color: '#059669',
  },
  durationTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  durationTagText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  specsCard: {
    backgroundColor: BrandColors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BrandColors.border,
    paddingHorizontal: 14,
    marginBottom: 18,
  },
  specRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 12,
  },
  specLabelIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  specLabel: {
    fontSize: 13,
    color: BrandColors.textMuted,
    fontFamily: BrandFonts.medium,
  },
  specValue: {
    fontSize: 13.5,
    color: BrandColors.text,
    fontFamily: BrandFonts.semibold,
    flexShrink: 1,
    textAlign: 'right',
  },
  specDivider: {
    height: 1,
    backgroundColor: BrandColors.borderSubtle,
  },
  section: {
    marginBottom: 18,
  },
  sectionTitle: {
    fontSize: 14,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
    marginBottom: 8,
  },
  ownerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: BrandColors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BrandColors.border,
    padding: 14,
    gap: 12,
  },
  ownerAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: BrandColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  ownerAvatarImg: {
    width: '100%',
    height: '100%',
  },
  ownerAvatarText: {
    fontSize: 16,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
  ownerInfo: {
    flex: 1,
  },
  ownerName: {
    fontSize: 15,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
  ownerSub: {
    fontSize: 12.5,
    color: BrandColors.textMuted,
    marginTop: 2,
  },
  blockOwnerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  blockOwnerBtnText: {
    fontSize: 12,
    fontFamily: BrandFonts.semibold,
    color: '#DC2626',
  },
  ownerActionButtons: {
    gap: 6,
    alignItems: 'flex-end',
  },
  reportOwnerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  reportOwnerBtnText: {
    fontSize: 12,
    fontFamily: BrandFonts.semibold,
    color: '#B45309',
  },
  reportListingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    marginTop: 4,
  },
  reportListingBtnText: {
    fontSize: 13,
    fontFamily: BrandFonts.semibold,
    color: '#B45309',
  },
  verifiedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  verifiedText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#059669',
  },
  descriptionCard: {
    backgroundColor: BrandColors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BrandColors.border,
    padding: 14,
  },
  descriptionText: {
    fontSize: 14,
    color: BrandColors.text,
    lineHeight: 21,
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: BrandColors.surface,
    borderTopWidth: 1,
    borderTopColor: BrandColors.border,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  ownerActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  editActionBtn: {
    flex: 2,
    height: 48,
    borderRadius: 13,
    backgroundColor: BrandColors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  editActionBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontFamily: BrandFonts.semibold,
  },
  deleteActionBtn: {
    flex: 1,
    height: 48,
    borderRadius: 13,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  deleteActionBtnText: {
    color: '#DC2626',
    fontSize: 14.5,
    fontFamily: BrandFonts.semibold,
  },
  contactBtn: {
    height: 48,
    borderRadius: 13,
    backgroundColor: BrandColors.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  contactBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontFamily: BrandFonts.semibold,
  },
});
