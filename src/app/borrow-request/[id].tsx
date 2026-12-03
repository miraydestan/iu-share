import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/ui/app-icon';
import { resolveMediaUrl } from '@/config/api';
import { BrandColors, BrandFonts } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useFavorites } from '@/context/favorites-context';
import { useMessaging } from '@/context/messaging-context';
import { getErrorMessage } from '@/services/api-error';
import {
  formatTurkishDate,
  getCategoryIcon,
  getCategoryLabel,
  getInitials,
} from '@/services/listing-mapper';
import { listingService } from '@/services/listing-service';
import { listingsRefreshBus } from '@/services/listings-refresh-bus';
import type { ListingDetailDto } from '@/types/api';

export default function BorrowRequestDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string | string[] }>();
  const insets = useSafeAreaInsets();
  const requestId = Array.isArray(id) ? id[0] : id;

  const { user } = useAuth();
  const { isFavorite, isToggling, toggleFavorite } = useFavorites();
  const { openConversationForListing } = useMessaging();

  const [request, setRequest] = useState<ListingDetailDto | null>(null);
  const [viewCount, setViewCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isStartingChat, setIsStartingChat] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const trackedRef = useRef<string | null>(null);
  const isDeletedRef = useRef(false);

  const loadRequest = useCallback(async () => {
    if (isDeletedRef.current) return;
    if (!requestId) {
      setErrorMessage('Geçersiz talep kimliği.');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    try {
      const detail = await listingService.getById(requestId);
      setRequest(detail);
      setViewCount(detail.viewCount);
      if (trackedRef.current !== requestId) {
        trackedRef.current = requestId;
        void listingService
          .incrementViewCount(requestId)
          .then((res) => setViewCount(res.viewCount))
          .catch(() => {});
      }
    } catch (err) {
      setRequest(null);
      setErrorMessage(getErrorMessage(err, 'Ödünç talebi yüklenemedi.'));
    } finally {
      setIsLoading(false);
    }
  }, [requestId]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void loadRequest();
      }
    });
    const unsub = listingsRefreshBus.subscribe(() => {
      void loadRequest();
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [loadRequest]);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/borrow-requests');
    }
  };

  const handleToggleFavorite = async () => {
    if (!request) return;
    try {
      await toggleFavorite(request.id);
    } catch (err) {
      Alert.alert('Favori Güncellenemedi', getErrorMessage(err));
    }
  };

  const handleDelete = () => {
    if (!request || isDeleting) return;
    Alert.alert(
      'Ödünç Talebini Sil',
      `"${request.title}" talebinizi yayından kaldırmak istediğinize emin misiniz?`,
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Evet, Sil',
          style: 'destructive',
          onPress: async () => {
            setIsDeleting(true);
            try {
              isDeletedRef.current = true;
              await listingService.softDelete(request.id);
              listingsRefreshBus.notifyChanged();
              handleBack();
              Alert.alert('Talep Silindi', 'Ödünç talebiniz kaldırıldı.');
            } catch (err) {
              isDeletedRef.current = false;
              Alert.alert('Hata', getErrorMessage(err));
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
        <Text style={styles.centerText}>Ödünç talebi yükleniyor...</Text>
      </View>
    );
  }

  if (!request) {
    return (
      <View style={styles.centerContainer}>
        <StatusBar style="dark" />
        <View style={styles.notFoundCard}>
          <AppIcon name="close" size={30} color="#94A3B8" />
          <Text style={styles.notFoundTitle}>Talep Bulunamadı</Text>
          <Text style={styles.notFoundText}>{errorMessage ?? 'Kayıt bulunamadı.'}</Text>
          <TouchableOpacity style={styles.backActionBtn} onPress={handleBack}>
            <Text style={styles.backActionBtnText}>Taleplere Dön</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const isOwn = user?.id === request.ownerId;
  const fav = isFavorite(request.id);
  const favBusy = isToggling(request.id);
  const formattedDate = formatTurkishDate(request.createdAtUtc);

  return (
    <View style={styles.screenContainer}>
      <StatusBar style="dark" />

      <View style={[styles.header, { paddingTop: Math.max(insets.top + 6, 14) }]}>
        <TouchableOpacity style={styles.headerIconBtn} onPress={handleBack}>
          <AppIcon name="arrow.left" size={18} color="#0A2540" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Ödünç Talebi</Text>
        <TouchableOpacity
          style={[styles.headerIconBtn, fav && styles.headerIconBtnFav]}
          disabled={favBusy}
          onPress={() => void handleToggleFavorite()}
          accessibilityRole="button"
          accessibilityState={{ selected: fav, busy: favBusy }}
          accessibilityLabel={fav ? 'Favorilerden çıkar' : 'Favorilere ekle'}>
          <AppIcon
            name={fav ? 'heart.fill' : 'heart'}
            size={18}
            color={BrandColors.accent}
          />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={{
          padding: 18,
          paddingBottom: Math.max(insets.bottom + 100, 120),
        }}>
        <View style={styles.badgeRow}>
          <View style={styles.badgePill}>
            <AppIcon name={getCategoryIcon(request.category)} size={13} color="#B45309" />
            <Text style={styles.badgePillText}>ÖDÜNÇ TALEBİ</Text>
          </View>
          {isOwn && (
            <View style={styles.ownPill}>
              <Text style={styles.ownPillText}>Sizin Talebiniz</Text>
            </View>
          )}
        </View>

        <Text style={styles.title}>{request.title}</Text>

        <View style={styles.specsCard}>
          <View style={styles.specRow}>
            <Text style={styles.specLabel}>Kategori</Text>
            <Text style={styles.specValue}>{getCategoryLabel(request.category)}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.specRow}>
            <Text style={styles.specLabel}>İhtiyaç Süresi</Text>
            <Text style={styles.specValue}>{request.durationText || 'Belirtilmedi'}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.specRow}>
            <Text style={styles.specLabel}>Konum / Kampüs</Text>
            <Text style={styles.specValue}>{request.location}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.specRow}>
            <Text style={styles.specLabel}>Görüntülenme</Text>
            <Text style={styles.specValue}>{viewCount}</Text>
          </View>
          {formattedDate && (
            <>
              <View style={styles.divider} />
              <View style={styles.specRow}>
                <Text style={styles.specLabel}>Tarih</Text>
                <Text style={styles.specValue}>{formattedDate}</Text>
              </View>
            </>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Talep Sahibi</Text>
          <View style={styles.ownerCard}>
            <View style={styles.ownerAvatar}>
              {resolveMediaUrl(request.owner.avatarUrl) ? (
                <Image
                  source={{ uri: resolveMediaUrl(request.owner.avatarUrl)! }}
                  style={styles.ownerAvatarImage}
                  contentFit="cover"
                />
              ) : (
                <Text style={styles.ownerAvatarText}>{getInitials(request.owner.fullName)}</Text>
              )}
            </View>
            <View style={styles.ownerInfo}>
              <Text style={styles.ownerName}>{request.owner.fullName}</Text>
              <Text style={styles.ownerSub}>
                {[request.owner.university, request.owner.faculty].filter(Boolean).join(' • ')}
              </Text>
              {request.owner.isVerifiedStudent && (
                <Text style={styles.verifiedText}>Doğrulanmış Öğrenci</Text>
              )}
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Açıklama</Text>
          <View style={styles.descCard}>
            <Text style={styles.descText}>{request.description}</Text>
          </View>
        </View>
      </ScrollView>

      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom + 12, 16) }]}>
        {isOwn ? (
          <View style={styles.ownerActionsRow}>
            <TouchableOpacity
              style={styles.editBtn}
              onPress={() =>
                router.push({ pathname: '/edit-listing/[id]', params: { id: request.id } })
              }
              disabled={isDeleting}>
              <AppIcon name="edit" size={16} color="#FFFFFF" />
              <Text style={styles.editBtnText}>Talebimi Düzenle</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.deleteBtn}
              onPress={handleDelete}
              disabled={isDeleting}>
              {isDeleting ? (
                <ActivityIndicator color="#DC2626" />
              ) : (
                <Text style={styles.deleteBtnText}>Sil</Text>
              )}
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.contactBtn}
            disabled={isStartingChat}
            onPress={async () => {
              if (isStartingChat) return;
              setIsStartingChat(true);
              try {
                const conversation = await openConversationForListing(request.id);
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
                <Text style={styles.contactBtnText}>Yardım Et / Mesaj Gönder</Text>
              </>
            )}
          </TouchableOpacity>
        )}
      </View>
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
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 10,
    backgroundColor: BrandColors.background,
  },
  centerText: {
    fontSize: 13.5,
    color: '#64748B',
  },
  notFoundCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 24,
    alignItems: 'center',
    gap: 8,
    width: '100%',
    maxWidth: 340,
  },
  notFoundTitle: {
    fontSize: 16.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  notFoundText: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
  },
  backActionBtn: {
    marginTop: 8,
    backgroundColor: '#0A2540',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  backActionBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: BrandColors.surface,
    borderBottomWidth: 1,
    borderBottomColor: BrandColors.border,
  },
  headerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: BrandColors.background,
    borderWidth: 1,
    borderColor: BrandColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerIconBtnFav: {
    backgroundColor: BrandColors.accentSoft,
    borderColor: 'rgba(242, 153, 74, 0.45)',
  },
  headerTitle: {
    fontSize: 17,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
  scrollView: {
    flex: 1,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    gap: 6,
  },
  badgePillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#B45309',
  },
  ownPill: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  ownPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4F46E5',
  },
  title: {
    fontSize: 21,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 16,
  },
  specsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    marginBottom: 18,
  },
  specRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  specLabel: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '600',
  },
  specValue: {
    fontSize: 13.5,
    color: '#0F172A',
    fontWeight: '700',
  },
  divider: {
    height: 1,
    backgroundColor: '#F1F5F9',
  },
  section: {
    marginBottom: 18,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 8,
  },
  ownerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 12,
  },
  ownerAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: BrandColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  ownerAvatarImage: {
    width: '100%',
    height: '100%',
  },
  ownerAvatarText: {
    fontSize: 15,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
  ownerInfo: {
    flex: 1,
  },
  ownerName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  ownerSub: {
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 2,
  },
  verifiedText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#059669',
    marginTop: 4,
  },
  descCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
  },
  descText: {
    fontSize: 14,
    color: '#334155',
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
  editBtn: {
    flex: 2,
    height: 48,
    borderRadius: 13,
    backgroundColor: BrandColors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  editBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontFamily: BrandFonts.semibold,
  },
  deleteBtn: {
    flex: 1,
    height: 48,
    borderRadius: 13,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtnText: {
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
    fontSize: 14,
    fontFamily: BrandFonts.semibold,
  },
});
