import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/ui/app-icon';
import { buildAuthorizedImageSource } from '@/config/api';
import { BrandColors, BrandFonts } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { apiClient } from '@/services/api-client';
import { getErrorMessage } from '@/services/api-error';
import {
  COMMON_CAMPUSES,
  LISTING_CATEGORIES,
  LISTING_CONDITION_LABELS,
  parseDurationDaysFromText,
  RENTAL_PERIOD_OPTIONS,
} from '@/services/listing-mapper';
import { listingService } from '@/services/listing-service';
import { listingsRefreshBus } from '@/services/listings-refresh-bus';
import { tokenStorage } from '@/services/token-storage';
import type {
  BackendListingCategory,
  BackendListingCondition,
  BackendListingType,
  BackendRentalPeriod,
  ListingDetailDto,
  ListingImageDto,
  UpdateListingRequest,
} from '@/types/api';
import { pickImagesFromGallery } from '@/utils/media-picker';
import { showGalleryPermissionDeniedAlert } from '@/utils/media-permission-alert';

const MAX_EDIT_IMAGES = 8;

export default function EditListingScreen() {
  const { id } = useLocalSearchParams<{ id: string | string[] }>();
  const insets = useSafeAreaInsets();
  const listingId = Array.isArray(id) ? id[0] : id;
  const { user } = useAuth();

  const [listing, setListing] = useState<ListingDetailDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [listingType, setListingType] = useState<BackendListingType>('Sale');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<BackendListingCategory>('BooksAndResources');
  const [condition, setCondition] = useState<BackendListingCondition>('Used');
  const [isFree, setIsFree] = useState(false);
  const [priceAmount, setPriceAmount] = useState('');
  const [rentalPeriod, setRentalPeriod] = useState<BackendRentalPeriod>('Daily');
  const [durationText, setDurationText] = useState('');
  const [location, setLocation] = useState('Beyazıt');
  const [description, setDescription] = useState('');

  const [images, setImages] = useState<ListingImageDto[]>([]);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [isMutatingImage, setIsMutatingImage] = useState(false);
  const [uploadStatusText, setUploadStatusText] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadExisting = useCallback(async () => {
    if (!listingId) {
      setLoadError('Geçersiz ilan kimliği.');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLoadError(null);
    try {
      const detail = await listingService.getById(listingId);
      setListing(detail);
      setListingType(detail.type);
      setTitle(detail.title);
      setCategory(detail.category);
      setCondition(detail.condition ?? 'Used');
      setIsFree(detail.isFree);
      setPriceAmount(detail.price !== null ? String(detail.price) : '');
      setRentalPeriod(detail.rentalPeriod ?? 'Daily');
      setDurationText(detail.durationText ?? '');
      setLocation(detail.location);
      setDescription(detail.description);
      setImages(detail.images);
    } catch (err) {
      setLoadError(getErrorMessage(err, 'İlan bilgileri yüklenemedi.'));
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
      }
    });
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void loadExisting();
      }
    });
    return () => {
      cancelled = true;
      unsubTokensRefreshed();
    };
  }, [loadExisting]);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/home');
    }
  };

  const handleUploadFromGallery = async () => {
    if (!listing || isMutatingImage) return;
    const remaining = MAX_EDIT_IMAGES - images.length;
    if (remaining <= 0) {
      Alert.alert('Limit', `Bir ilana en fazla ${MAX_EDIT_IMAGES} fotoğraf ekleyebilirsiniz.`);
      return;
    }

    const picked = await pickImagesFromGallery({
      allowsMultipleSelection: true,
      selectionLimit: remaining,
    });

    if (picked.permissionDenied) {
      showGalleryPermissionDeniedAlert(
        'Fotoğraf yüklemek için cihaz ayarlarından galeri izni vermeniz gerekiyor.'
      );
      return;
    }

    if (picked.rejectedReason) {
      Alert.alert('Görsel Uyarısı', picked.rejectedReason);
    }

    if (picked.images.length === 0) return;

    setIsMutatingImage(true);
    let failedCount = 0;
    try {
      for (let i = 0; i < picked.images.length; i++) {
        setUploadStatusText(`Yükleniyor (${i + 1}/${picked.images.length})...`);
        try {
          const uploaded = await listingService.uploadImage(listing.id, picked.images[i], {
            isPrimary: images.length === 0 && i === 0,
            displayOrder: images.length + i,
          });
          setImages((prev) => [...prev, uploaded]);
        } catch {
          failedCount += 1;
        }
      }
      listingsRefreshBus.notifyChanged();
      if (failedCount > 0) {
        Alert.alert('Kısmi Yükleme', `${failedCount} fotoğraf yüklenemedi. Lütfen tekrar deneyin.`);
      }
    } finally {
      setUploadStatusText(null);
      setIsMutatingImage(false);
    }
  };

  const handleSetPrimaryImage = async (imageId: string) => {
    if (!listing || isMutatingImage) return;
    setIsMutatingImage(true);
    try {
      await listingService.setPrimaryImage(listing.id, imageId);
      setImages((prev) =>
        prev.map((img) => ({
          ...img,
          isPrimary: img.id === imageId,
        }))
      );
      listingsRefreshBus.notifyChanged();
    } catch (err) {
      Alert.alert('Kapak Görseli Güncellenemedi', getErrorMessage(err));
    } finally {
      setIsMutatingImage(false);
    }
  };

  const handleRemoveImage = async (imageId: string) => {
    if (!listing || isMutatingImage) return;
    setIsMutatingImage(true);
    try {
      await listingService.removeImage(listing.id, imageId);
      const refreshed = await listingService.getImages(listing.id);
      setImages(refreshed);
      listingsRefreshBus.notifyChanged();
    } catch (err) {
      Alert.alert('Görsel Silinemedi', getErrorMessage(err));
    } finally {
      setIsMutatingImage(false);
    }
  };

  const handleSubmit = async () => {
    if (!listing || isSubmitting) return;
    setErrorMessage(null);

    const trimmedTitle = title.trim();
    const trimmedDesc = description.trim();
    const trimmedLocation = location.trim();

    if (!trimmedTitle || trimmedTitle.length > 160) {
      setErrorMessage('İlan başlığı 1 ile 160 karakter arasında olmalıdır.');
      return;
    }
    if (!trimmedDesc) {
      setErrorMessage('Açıklama zorunludur.');
      return;
    }
    if (!trimmedLocation || trimmedLocation.length > 150) {
      setErrorMessage('Konum 1 ile 150 karakter arasında olmalıdır.');
      return;
    }

    let payload: UpdateListingRequest;

    if (listingType === 'Sale') {
      if (isFree) {
        payload = {
          title: trimmedTitle,
          description: trimmedDesc,
          category,
          type: 'Sale',
          condition,
          price: null,
          currency: 'TRY',
          isFree: true,
          rentalPeriod: null,
          durationText: null,
          durationDays: null,
          location: trimmedLocation,
        };
      } else {
        const num = Number(priceAmount.trim().replace(',', '.'));
        if (!Number.isFinite(num) || num <= 0 || num > 99_999_999.99) {
          setErrorMessage('Ücretli satılık ilan için 0’dan büyük geçerli bir fiyat girin.');
          return;
        }
        payload = {
          title: trimmedTitle,
          description: trimmedDesc,
          category,
          type: 'Sale',
          condition,
          price: Number(num.toFixed(2)),
          currency: 'TRY',
          isFree: false,
          rentalPeriod: null,
          durationText: null,
          durationDays: null,
          location: trimmedLocation,
        };
      }
    } else if (listingType === 'Rent') {
      const num = Number(priceAmount.trim().replace(',', '.'));
      if (!Number.isFinite(num) || num <= 0 || num > 99_999_999.99) {
        setErrorMessage('Kiralık ilan için 0’dan büyük geçerli bir ücret girin.');
        return;
      }
      const trimmedDuration = durationText.trim() || null;
      payload = {
        title: trimmedTitle,
        description: trimmedDesc,
        category,
        type: 'Rent',
        condition,
        price: Number(num.toFixed(2)),
        currency: 'TRY',
        isFree: false,
        rentalPeriod,
        durationText: trimmedDuration,
        durationDays: parseDurationDaysFromText(trimmedDuration),
        location: trimmedLocation,
      };
    } else {
      const trimmedDuration = durationText.trim();
      if (!trimmedDuration) {
        setErrorMessage('Ödünç talebi için süre bilgisi zorunludur.');
        return;
      }
      payload = {
        title: trimmedTitle,
        description: trimmedDesc,
        category,
        type: 'BorrowNeed',
        condition: null,
        price: null,
        currency: 'TRY',
        isFree: true,
        rentalPeriod: null,
        durationText: trimmedDuration,
        durationDays: parseDurationDaysFromText(trimmedDuration),
        location: trimmedLocation,
      };
    }

    setIsSubmitting(true);
    try {
      const updated = await listingService.update(listing.id, payload);
      const typeChanged = updated.type !== listing.type;
      listingsRefreshBus.notifyChanged();
      const targetPath =
        updated.type === 'BorrowNeed' ? '/borrow-request/[id]' : '/listing/[id]';
      Alert.alert('İlan Güncellendi', 'Değişiklikleriniz kaydedildi.', [
        {
          text: 'Tamam',
          onPress: () => {
            if (!typeChanged && router.canGoBack()) {
              router.back();
            } else {
              router.replace({
                pathname: targetPath,
                params: { id: updated.id },
              });
            }
          },
        },
      ]);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'İlan güncellenemedi.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <View style={styles.centerContainer}>
        <StatusBar style="dark" />
        <ActivityIndicator size="large" color="#0A2540" />
        <Text style={styles.centerText}>İlan bilgileri yükleniyor...</Text>
      </View>
    );
  }

  if (!listing || loadError) {
    return (
      <View style={styles.centerContainer}>
        <StatusBar style="dark" />
        <View style={styles.notFoundCard}>
          <AppIcon name="info" size={30} color="#DC2626" />
          <Text style={styles.notFoundTitle}>İlan Yüklenemedi</Text>
          <Text style={styles.notFoundText}>{loadError ?? 'İlan bulunamadı.'}</Text>
          <TouchableOpacity style={styles.backActionBtn} onPress={handleBack}>
            <Text style={styles.backActionBtnText}>Geri Dön</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (user?.id !== listing.ownerId) {
    return (
      <View style={styles.centerContainer}>
        <StatusBar style="dark" />
        <View style={styles.notFoundCard}>
          <AppIcon name="shield" size={30} color="#DC2626" />
          <Text style={styles.notFoundTitle}>Yetkisiz Erişim</Text>
          <Text style={styles.notFoundText}>
            Yalnızca kendi oluşturduğunuz ilanları düzenleyebilirsiniz.
          </Text>
          <TouchableOpacity style={styles.backActionBtn} onPress={handleBack}>
            <Text style={styles.backActionBtnText}>Geri Dön</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screenContainer}>
      <StatusBar style="dark" />

      <View style={[styles.header, { paddingTop: Math.max(insets.top + 8, 16) }]}>
        <TouchableOpacity style={styles.backButton} onPress={handleBack} disabled={isSubmitting}>
          <AppIcon name="arrow.left" size={18} color="#0A2540" />
        </TouchableOpacity>
        <View style={styles.headerTitles}>
          <Text style={styles.headerTitle}>İlanı Düzenle</Text>
          <Text style={styles.headerSubtitle}>İlan bilgilerini ve görsel URL&apos;lerini güncelle</Text>
        </View>
      </View>

      <KeyboardAvoidingView
        style={styles.flexOne}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flexOne}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom + 32, 44) },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {errorMessage && (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerText}>{errorMessage}</Text>
            </View>
          )}

          <Text style={styles.label}>İlan Türü *</Text>
          <View style={styles.typeRow}>
            {(
              [
                { value: 'Sale', label: 'SATILIK' },
                { value: 'Rent', label: 'KİRALIK' },
                { value: 'BorrowNeed', label: 'ÖDÜNÇ TALEBİ' },
              ] as const
            ).map((opt) => {
              const selected = listingType === opt.value;
              return (
                <TouchableOpacity
                  key={opt.value}
                  style={[styles.typeBtn, selected && styles.typeBtnSelected]}
                  onPress={() => {
                    setListingType(opt.value);
                    if (opt.value === 'Rent') setIsFree(false);
                  }}
                  disabled={isSubmitting}>
                  <Text style={[styles.typeBtnText, selected && styles.typeBtnTextSelected]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.label}>İlan Başlığı *</Text>
          <TextInput
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            maxLength={160}
            editable={!isSubmitting}
          />

          <Text style={styles.label}>Kategori *</Text>
          <View style={styles.chipGrid}>
            {LISTING_CATEGORIES.map((cat) => {
              const selected = category === cat.value;
              return (
                <TouchableOpacity
                  key={cat.value}
                  style={[styles.chip, selected && styles.chipSelected]}
                  onPress={() => setCategory(cat.value)}
                  disabled={isSubmitting}>
                  <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                    {cat.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {listingType !== 'BorrowNeed' && (
            <>
              <Text style={styles.label}>Ürün Durumu *</Text>
              <View style={styles.optionRow}>
                {(['New', 'Used'] as const).map((cond) => {
                  const selected = condition === cond;
                  return (
                    <TouchableOpacity
                      key={cond}
                      style={[styles.optionBtn, selected && styles.optionBtnSelected]}
                      onPress={() => setCondition(cond)}
                      disabled={isSubmitting}>
                      <Text style={[styles.optionBtnText, selected && styles.optionBtnTextSelected]}>
                        {LISTING_CONDITION_LABELS[cond]}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          )}

          {listingType === 'Sale' && (
            <>
              <View style={styles.labelRow}>
                <Text style={styles.label}>Satış Fiyatı (TRY) *</Text>
                <TouchableOpacity
                  style={[styles.freeToggle, isFree && styles.freeToggleActive]}
                  onPress={() => {
                    setIsFree(!isFree);
                    if (!isFree) setPriceAmount('');
                  }}>
                  <Text style={[styles.freeToggleText, isFree && styles.freeToggleTextActive]}>
                    {isFree ? '✓ Ücretsiz' : 'Ücretsiz Yap'}
                  </Text>
                </TouchableOpacity>
              </View>
              {!isFree && (
                <TextInput
                  style={styles.input}
                  keyboardType="decimal-pad"
                  value={priceAmount}
                  onChangeText={setPriceAmount}
                  editable={!isSubmitting}
                />
              )}
            </>
          )}

          {listingType === 'Rent' && (
            <>
              <Text style={styles.label}>Kiralama Ücreti (TRY) *</Text>
              <TextInput
                style={styles.input}
                keyboardType="decimal-pad"
                value={priceAmount}
                onChangeText={setPriceAmount}
                editable={!isSubmitting}
              />

              <Text style={styles.label}>Kiralama Periyodu *</Text>
              <View style={styles.optionRow}>
                {RENTAL_PERIOD_OPTIONS.map((opt) => {
                  const selected = rentalPeriod === opt.value;
                  return (
                    <TouchableOpacity
                      key={opt.value}
                      style={[styles.optionBtn, selected && styles.optionBtnSelected]}
                      onPress={() => setRentalPeriod(opt.value)}
                      disabled={isSubmitting}>
                      <Text style={[styles.optionBtnText, selected && styles.optionBtnTextSelected]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.label}>Süre Açıklaması (İsteğe Bağlı)</Text>
              <TextInput
                style={styles.input}
                value={durationText}
                onChangeText={setDurationText}
                maxLength={100}
                editable={!isSubmitting}
              />
            </>
          )}

          {listingType === 'BorrowNeed' && (
            <>
              <Text style={styles.label}>İhtiyaç Süresi *</Text>
              <TextInput
                style={styles.input}
                value={durationText}
                onChangeText={setDurationText}
                maxLength={100}
                editable={!isSubmitting}
              />
            </>
          )}

          <Text style={styles.label}>Konum / Kampüs *</Text>
          <View style={styles.chipGrid}>
            {COMMON_CAMPUSES.map((c) => (
              <TouchableOpacity
                key={c}
                style={[styles.chip, location === c && styles.chipSelected]}
                onPress={() => setLocation(c)}>
                <Text style={[styles.chipText, location === c && styles.chipTextSelected]}>{c}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TextInput
            style={[styles.input, { marginTop: 8 }]}
            value={location}
            onChangeText={setLocation}
            maxLength={150}
            editable={!isSubmitting}
          />

          <Text style={styles.label}>Açıklama *</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={description}
            onChangeText={setDescription}
            multiline
            textAlignVertical="top"
            editable={!isSubmitting}
          />

          {/* Görsel Yönetimi */}
          <Text style={styles.label}>
            İlan Fotoğrafları ({images.length}/{MAX_EDIT_IMAGES})
          </Text>

          <TouchableOpacity
            style={styles.galleryUploadBtn}
            onPress={() => void handleUploadFromGallery()}
            disabled={isMutatingImage || images.length >= MAX_EDIT_IMAGES}>
            {isMutatingImage && uploadStatusText ? (
              <>
                <ActivityIndicator color="#0A2540" size="small" />
                <Text style={styles.galleryUploadBtnText}>{uploadStatusText}</Text>
              </>
            ) : (
              <>
                <AppIcon name="photo" size={18} color="#0A2540" />
                <Text style={styles.galleryUploadBtnText}>Galeriden Fotoğraf Yükle</Text>
              </>
            )}
          </TouchableOpacity>

          {images.length > 0 && (
            <View style={styles.imageList}>
              {images.map((img) => {
                const imageSource = buildAuthorizedImageSource(img.imageUrl, authToken);
                return (
                  <View key={img.id} style={styles.imageRow}>
                    {imageSource ? (
                      <Image source={imageSource} style={styles.thumb} contentFit="cover" />
                    ) : (
                      <View style={styles.thumb} />
                    )}
                    <View style={styles.imageInfo}>
                      <Text style={styles.imageTag}>
                        {img.isPrimary ? 'Kapak Görseli' : `Sıra #${img.displayOrder + 1}`}
                      </Text>
                      <Text style={styles.imageUrlText} numberOfLines={1}>
                        {img.contentType || 'Görsel'}
                        {img.fileSizeBytes
                          ? ` • ${Math.max(1, Math.round(img.fileSizeBytes / 1024))} KB`
                          : ''}
                      </Text>
                    </View>
                    {!img.isPrimary && (
                      <TouchableOpacity
                        style={styles.starBtn}
                        onPress={() => void handleSetPrimaryImage(img.id)}
                        disabled={isMutatingImage}
                        accessibilityLabel="Kapak görseli yap">
                        <AppIcon name="star" size={17} color="#64748B" />
                      </TouchableOpacity>
                    )}
                    {img.isPrimary && (
                      <View style={styles.starBtn}>
                        <AppIcon name="star.fill" size={17} color="#F59E0B" />
                      </View>
                    )}
                    <TouchableOpacity
                      onPress={() => void handleRemoveImage(img.id)}
                      disabled={isMutatingImage}
                      accessibilityLabel="Görseli sil">
                      <AppIcon name="trash" size={16} color="#DC2626" />
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          )}

          <TouchableOpacity
            style={[styles.submitBtn, isSubmitting && styles.submitBtnDisabled]}
            onPress={() => void handleSubmit()}
            disabled={isSubmitting}>
            {isSubmitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitBtnText}>Değişiklikleri Kaydet</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
    backgroundColor: BrandColors.background,
  },
  flexOne: {
    flex: 1,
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
    paddingHorizontal: 16,
    paddingBottom: 14,
    backgroundColor: BrandColors.surface,
    borderBottomWidth: 1,
    borderBottomColor: BrandColors.border,
    gap: 12,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: BrandColors.background,
    borderWidth: 1,
    borderColor: BrandColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitles: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 19,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },
  scrollContent: {
    padding: 18,
  },
  errorBanner: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  errorBannerText: {
    color: '#991B1B',
    fontSize: 13,
    fontWeight: '600',
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
    marginTop: 14,
    marginBottom: 6,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 6,
  },
  typeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  typeBtn: {
    flex: 1,
    height: 42,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeBtnSelected: {
    backgroundColor: BrandColors.primary,
    borderColor: BrandColors.primary,
  },
  typeBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#475569',
  },
  typeBtnTextSelected: {
    color: '#FFFFFF',
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 46,
    fontSize: 14.5,
    color: '#0F172A',
  },
  textArea: {
    height: 110,
    paddingTop: 12,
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
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  chipSelected: {
    backgroundColor: BrandColors.primary,
    borderColor: BrandColors.primary,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  chipTextSelected: {
    color: '#FFFFFF',
  },
  optionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  optionBtn: {
    flex: 1,
    height: 42,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionBtnSelected: {
    backgroundColor: '#0F4C81',
    borderColor: '#0F4C81',
  },
  optionBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  optionBtnTextSelected: {
    color: '#FFFFFF',
  },
  freeToggle: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  freeToggleActive: {
    backgroundColor: '#ECFDF5',
    borderColor: '#10B981',
  },
  freeToggleText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  freeToggleTextActive: {
    color: '#059669',
  },
  urlAddRow: {
    flexDirection: 'row',
    gap: 8,
  },
  urlInput: {
    flex: 1,
  },
  urlAddBtn: {
    height: 46,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: '#0F4C81',
    alignItems: 'center',
    justifyContent: 'center',
  },
  urlAddBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13.5,
  },
  imageList: {
    marginTop: 10,
    gap: 8,
  },
  imageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 8,
    gap: 10,
  },
  thumb: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  imageInfo: {
    flex: 1,
  },
  imageTag: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0A2540',
  },
  imageUrlText: {
    fontSize: 11.5,
    color: '#64748B',
  },
  galleryUploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: BrandColors.surface,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: BrandColors.primary,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  galleryUploadBtnText: {
    color: BrandColors.primary,
    fontSize: 13.5,
    fontFamily: BrandFonts.semibold,
  },
  starBtn: {
    padding: 4,
    marginRight: 4,
  },
  submitBtn: {
    marginTop: 22,
    height: 52,
    borderRadius: 14,
    backgroundColor: BrandColors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnDisabled: {
    opacity: 0.7,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontFamily: BrandFonts.semibold,
  },
});
