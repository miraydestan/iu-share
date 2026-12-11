import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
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
import { BrandColors, BrandFonts } from '@/constants/theme';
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
import type {
  BackendListingCategory,
  BackendListingCondition,
  BackendListingType,
  BackendRentalPeriod,
  CreateListingRequest,
} from '@/types/api';
import { pickImagesFromGallery, type PickedImageFile } from '@/utils/media-picker';
import { showGalleryPermissionDeniedAlert } from '@/utils/media-permission-alert';

const MAX_IMAGES = 8;

export default function CreateListingScreen() {
  const insets = useSafeAreaInsets();

  const [listingType, setListingType] = useState<BackendListingType>('Sale');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<BackendListingCategory>('BooksAndResources');
  const [condition, setCondition] = useState<BackendListingCondition>('Used');
  const [isFree, setIsFree] = useState(false);
  const [priceAmount, setPriceAmount] = useState('');
  const [rentalPeriod, setRentalPeriod] = useState<BackendRentalPeriod>('Daily');
  const [durationText, setDurationText] = useState('');
  const [campus, setCampus] = useState<string>('Beyazıt');
  const [customLocation, setCustomLocation] = useState('');
  const [description, setDescription] = useState('');

  // Selected gallery photos + primary cover index
  const [selectedPhotos, setSelectedPhotos] = useState<PickedImageFile[]>([]);
  const [primaryPhotoIndex, setPrimaryPhotoIndex] = useState(0);
  const [uploadProgressText, setUploadProgressText] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleBack = () => {
    if (isSubmitting) return;
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/home');
    }
  };

  const handlePickPhotos = async () => {
    if (isSubmitting) return;
    const remaining = MAX_IMAGES - selectedPhotos.length;
    if (remaining <= 0) {
      Alert.alert('Limit', `Bir ilana en fazla ${MAX_IMAGES} fotoğraf ekleyebilirsiniz.`);
      return;
    }

    const result = await pickImagesFromGallery({
      allowsMultipleSelection: true,
      selectionLimit: remaining,
    });

    if (result.permissionDenied) {
      showGalleryPermissionDeniedAlert(
        'İlana fotoğraf eklemek için cihaz ayarlarından galeri izni vermeniz gerekiyor.'
      );
      return;
    }

    if (result.rejectedReason) {
      Alert.alert('Görsel Uyarısı', result.rejectedReason);
    }

    if (result.images.length > 0) {
      setSelectedPhotos((prev) => {
        const existingUris = new Set(prev.map((p) => p.uri));
        const uniqueNew = result.images.filter((img) => !existingUris.has(img.uri));
        return [...prev, ...uniqueNew].slice(0, MAX_IMAGES);
      });
    }
  };

  const handleRemovePhoto = (indexToRemove: number) => {
    setSelectedPhotos((prev) => {
      const next = prev.filter((_, idx) => idx !== indexToRemove);
      setPrimaryPhotoIndex((currentPrimary) => {
        if (next.length === 0) return 0;
        if (currentPrimary === indexToRemove) return 0;
        if (currentPrimary > indexToRemove) return currentPrimary - 1;
        return currentPrimary;
      });
      return next;
    });
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;
    setErrorMessage(null);

    const trimmedTitle = title.trim();
    const trimmedDesc = description.trim();
    const finalLocation = (customLocation.trim() || campus.trim()).trim();

    if (!trimmedTitle) {
      setErrorMessage('İlan başlığı zorunludur.');
      return;
    }
    if (trimmedTitle.length > 160) {
      setErrorMessage('İlan başlığı en fazla 160 karakter olabilir.');
      return;
    }
    if (!trimmedDesc) {
      setErrorMessage('İlan açıklaması zorunludur.');
      return;
    }
    if (!finalLocation) {
      setErrorMessage('Konum veya kampüs bilgisi zorunludur.');
      return;
    }
    if (finalLocation.length > 150) {
      setErrorMessage('Konum bilgisi en fazla 150 karakter olabilir.');
      return;
    }

    let payload: CreateListingRequest;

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
          location: finalLocation,
        };
      } else {
        const num = Number(priceAmount.trim().replace(',', '.'));
        if (!Number.isFinite(num) || num <= 0 || num > 99_999_999.99) {
          setErrorMessage('Ücretli satılık ilanlar için 0’dan büyük geçerli bir fiyat girin.');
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
          location: finalLocation,
        };
      }
    } else if (listingType === 'Rent') {
      const num = Number(priceAmount.trim().replace(',', '.'));
      if (!Number.isFinite(num) || num <= 0 || num > 99_999_999.99) {
        setErrorMessage('Kiralık ilanlar için 0’dan büyük geçerli bir kiralama ücreti girin.');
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
        location: finalLocation,
      };
    } else {
      // BorrowNeed: backend requires isFree=true, price=null, condition=null, rentalPeriod=null, durationText required
      const trimmedDuration = durationText.trim();
      if (!trimmedDuration) {
        setErrorMessage('Ödünç talebi ilanları için süre bilgisi zorunludur (örn: 3 gün).');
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
        location: finalLocation,
      };
    }

    setIsSubmitting(true);
    setUploadProgressText(null);
    try {
      const created = await listingService.create(payload);

      let failedImageCount = 0;
      for (let i = 0; i < selectedPhotos.length; i++) {
        setUploadProgressText(`Fotoğraflar yükleniyor (${i + 1}/${selectedPhotos.length})...`);
        try {
          await listingService.uploadImage(created.id, selectedPhotos[i], {
            isPrimary: i === primaryPhotoIndex,
            displayOrder: i,
          });
        } catch {
          failedImageCount += 1;
        }
      }

      listingsRefreshBus.notifyChanged();

      const targetPath =
        created.type === 'BorrowNeed' ? '/borrow-request/[id]' : '/listing/[id]';

      Alert.alert(
        'İlan Yayınlandı',
        failedImageCount > 0
          ? `İlanınız yayınlandı, ancak ${failedImageCount} fotoğraf yüklenemedi. İlanı düzenle ekranından tekrar ekleyebilirsiniz.`
          : 'İlanınız başarıyla yayınlandı!',
        [
          {
            text: 'İlanı Gör',
            onPress: () =>
              router.replace({
                pathname: targetPath,
                params: { id: created.id },
              }),
          },
        ]
      );
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'İlan oluşturulamadı.'));
    } finally {
      setUploadProgressText(null);
      setIsSubmitting(false);
    }
  };

  return (
    <View style={styles.screenContainer}>
      <StatusBar style="light" />

      <View style={[styles.header, { paddingTop: Math.max(insets.top + 8, 16) }]}>
        <TouchableOpacity style={styles.backButton} onPress={handleBack} disabled={isSubmitting}>
          <AppIcon name="arrow.left" size={18} color={BrandColors.onPrimary} />
        </TouchableOpacity>
        <View style={styles.headerTitles}>
          <Text style={styles.headerTitle}>Yeni İlan Oluştur</Text>
          <Text style={styles.headerSubtitle}>Satılık, kiralık veya ödünç talebi yayınla</Text>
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

          {/* 1. İlan Türü */}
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

          {/* 2. Başlık */}
          <Text style={styles.label}>İlan Başlığı *</Text>
          <TextInput
            style={styles.input}
            placeholder={
              listingType === 'BorrowNeed'
                ? 'Örn: Sınav için bilimsel hesap makinesi ihtiyacı'
                : 'Örn: Thomas Calculus Ders Kitabı'
            }
            placeholderTextColor="#94A3B8"
            value={title}
            onChangeText={setTitle}
            maxLength={160}
            editable={!isSubmitting}
          />

          {/* 3. Kategori */}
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

          {/* 4. Ürün Durumu (Sale & Rent) */}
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

          {/* 5. Fiyat / Kiralama / Ödünç Süresi */}
          {listingType === 'Sale' && (
            <>
              <View style={styles.labelRow}>
                <Text style={styles.label}>Satış Fiyatı (TRY) *</Text>
                <TouchableOpacity
                  style={[styles.freeToggle, isFree && styles.freeToggleActive]}
                  onPress={() => {
                    setIsFree(!isFree);
                    if (!isFree) setPriceAmount('');
                  }}
                  disabled={isSubmitting}>
                  <Text style={[styles.freeToggleText, isFree && styles.freeToggleTextActive]}>
                    {isFree ? '✓ Ücretsiz' : 'Ücretsiz Yap'}
                  </Text>
                </TouchableOpacity>
              </View>
              {!isFree && (
                <TextInput
                  style={styles.input}
                  placeholder="Örn: 250"
                  placeholderTextColor="#94A3B8"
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
                placeholder="Örn: 75"
                placeholderTextColor="#94A3B8"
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

              <Text style={styles.label}>Önerilen Süre (İsteğe Bağlı)</Text>
              <TextInput
                style={styles.input}
                placeholder="Örn: 1 hafta"
                placeholderTextColor="#94A3B8"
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
                placeholder="Örn: 3 gün, 1 hafta..."
                placeholderTextColor="#94A3B8"
                value={durationText}
                onChangeText={setDurationText}
                maxLength={100}
                editable={!isSubmitting}
              />
            </>
          )}

          {/* 6. Konum / Kampüs */}
          <Text style={styles.label}>Konum / Kampüs *</Text>
          <View style={styles.chipGrid}>
            {COMMON_CAMPUSES.map((c) => {
              const selected = !customLocation.trim() && campus === c;
              return (
                <TouchableOpacity
                  key={c}
                  style={[styles.chip, selected && styles.chipSelected]}
                  onPress={() => {
                    setCampus(c);
                    setCustomLocation('');
                  }}
                  disabled={isSubmitting}>
                  <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{c}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <TextInput
            style={[styles.input, { marginTop: 8 }]}
            placeholder="Veya özel kampüs/konum yazın (isteğe bağlı)"
            placeholderTextColor="#94A3B8"
            value={customLocation}
            onChangeText={setCustomLocation}
            maxLength={150}
            editable={!isSubmitting}
          />

          {/* 7. Açıklama */}
          <Text style={styles.label}>Açıklama *</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            placeholder="Ürün durumu, teslim noktası ve önemli detayları yazın..."
            placeholderTextColor="#94A3B8"
            value={description}
            onChangeText={setDescription}
            multiline
            textAlignVertical="top"
            editable={!isSubmitting}
          />

          {/* 8. İlan Fotoğrafları (Galeri Yükleme) */}
          <Text style={styles.label}>
            İlan Fotoğrafları (İsteğe Bağlı • En fazla {MAX_IMAGES} fotoğraf)
          </Text>
          <Text style={styles.helperHint}>
            JPG, PNG veya WebP formatında (en fazla 5 MB) fotoğraflar seçebilirsiniz. Yıldız
            ikonuna dokunarak kapak görselini belirleyebilirsiniz.
          </Text>

          <TouchableOpacity
            style={styles.galleryPickerBtn}
            activeOpacity={0.82}
            onPress={() => void handlePickPhotos()}
            disabled={isSubmitting || selectedPhotos.length >= MAX_IMAGES}>
            <AppIcon name="photo" size={18} color="#0A2540" />
            <Text style={styles.galleryPickerBtnText}>
              {selectedPhotos.length > 0
                ? `Galeriden Fotoğraf Ekle (${selectedPhotos.length}/${MAX_IMAGES})`
                : 'Galeriden Fotoğraf Seç'}
            </Text>
          </TouchableOpacity>

          {selectedPhotos.length > 0 && (
            <View style={styles.imagePreviewList}>
              {selectedPhotos.map((photo, idx) => {
                const isPrimary = idx === primaryPhotoIndex;
                return (
                  <View key={photo.uri} style={styles.imagePreviewItem}>
                    <Image
                      source={{ uri: photo.uri }}
                      style={styles.previewThumb}
                      contentFit="cover"
                    />
                    <View style={styles.previewInfo}>
                      <Text style={styles.previewTag}>
                        {isPrimary ? 'Kapak Görseli' : `Görsel ${idx + 1}`}
                      </Text>
                      <Text style={styles.previewUrl} numberOfLines={1}>
                        {photo.fileName}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.primaryStarBtn}
                      onPress={() => setPrimaryPhotoIndex(idx)}
                      disabled={isSubmitting}
                      accessibilityLabel="Kapak görseli yap">
                      <AppIcon
                        name={isPrimary ? 'star.fill' : 'star'}
                        size={17}
                        color={isPrimary ? '#F59E0B' : '#94A3B8'}
                      />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleRemovePhoto(idx)}
                      disabled={isSubmitting}
                      accessibilityLabel="Fotoğrafı kaldır">
                      <AppIcon name="trash" size={16} color="#DC2626" />
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          )}

          {uploadProgressText && (
            <View style={styles.uploadProgressRow}>
              <ActivityIndicator size="small" color="#0A2540" />
              <Text style={styles.uploadProgressText}>{uploadProgressText}</Text>
            </View>
          )}

          <TouchableOpacity
            style={[styles.submitBtn, isSubmitting && styles.submitBtnDisabled]}
            activeOpacity={0.88}
            onPress={() => void handleSubmit()}
            disabled={isSubmitting}>
            {isSubmitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitBtnText}>İlanı Yayınla</Text>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 14,
    backgroundColor: BrandColors.primary,
    gap: 12,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(250, 246, 239, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(250, 246, 239, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitles: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 19,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.onPrimary,
  },
  headerSubtitle: {
    fontSize: 12,
    fontFamily: BrandFonts.medium,
    color: '#D4DFEC',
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
  helperHint: {
    fontSize: 11.5,
    color: '#64748B',
    marginBottom: 8,
    lineHeight: 16,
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
  imagePreviewList: {
    marginTop: 10,
    gap: 8,
  },
  imagePreviewItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 8,
    gap: 10,
  },
  previewThumb: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  previewInfo: {
    flex: 1,
  },
  previewTag: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0A2540',
  },
  previewUrl: {
    fontSize: 11.5,
    color: '#64748B',
  },
  galleryPickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#0A2540',
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  galleryPickerBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0A2540',
  },
  primaryStarBtn: {
    padding: 4,
    marginRight: 4,
  },
  uploadProgressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
  },
  uploadProgressText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#0A2540',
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
