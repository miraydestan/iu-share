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
import { getErrorMessage } from '@/services/api-error';
import {
  COMMON_CAMPUSES,
  isValidHttpUrl,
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

const MAX_IMAGES = 5;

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

  // HTTP/HTTPS image metadata URLs
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [imageUrls, setImageUrls] = useState<string[]>([]);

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

  const handleAddImageUrl = () => {
    const trimmed = imageUrlInput.trim();
    if (!trimmed) return;

    if (!isValidHttpUrl(trimmed)) {
      Alert.alert(
        'Geçersiz Görsel URL',
        'Yalnızca geçerli http:// veya https:// görsel bağlantıları eklenebilir.'
      );
      return;
    }

    if (imageUrls.length >= MAX_IMAGES) {
      Alert.alert('Limit', `En fazla ${MAX_IMAGES} görsel URL'si ekleyebilirsiniz.`);
      return;
    }

    if (imageUrls.includes(trimmed)) {
      setImageUrlInput('');
      return;
    }

    setImageUrls((prev) => [...prev, trimmed]);
    setImageUrlInput('');
  };

  const handleRemoveImageUrl = (urlToRemove: string) => {
    setImageUrls((prev) => prev.filter((u) => u !== urlToRemove));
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
    try {
      const created = await listingService.create(payload);

      let failedImageCount = 0;
      for (let i = 0; i < imageUrls.length; i++) {
        try {
          await listingService.addImage(created.id, {
            imageUrl: imageUrls[i],
            displayOrder: i,
            isPrimary: i === 0,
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
          ? `İlanınız oluşturuldu, ancak ${failedImageCount} görsel bağlantısı eklenemedi.`
          : 'İlanınız başarıyla veritabanına kaydedildi ve yayına alındı.',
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
      setIsSubmitting(false);
    }
  };

  return (
    <View style={styles.screenContainer}>
      <StatusBar style="dark" />

      <View style={[styles.header, { paddingTop: Math.max(insets.top + 8, 16) }]}>
        <TouchableOpacity style={styles.backButton} onPress={handleBack} disabled={isSubmitting}>
          <AppIcon name="arrow.left" size={18} color="#0A2540" />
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

          {/* 8. Görsel URL Metadata (HTTP/HTTPS) */}
          <Text style={styles.label}>Görsel Bağlantıları (İsteğe Bağlı • HTTP/HTTPS URL)</Text>
          <Text style={styles.helperHint}>
            Not: Sunucu şu an yalnızca HTTP/HTTPS görsel URL metadata kaydını destekler. Cihazdan
            dosya yükleme bulut depolama entegrasyonu ile sonraki aşamada eklenecektir.
          </Text>
          <View style={styles.urlAddRow}>
            <TextInput
              style={[styles.input, styles.urlInput]}
              placeholder="https://example.com/foto.jpg"
              placeholderTextColor="#94A3B8"
              value={imageUrlInput}
              onChangeText={setImageUrlInput}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!isSubmitting}
            />
            <TouchableOpacity
              style={styles.urlAddBtn}
              onPress={handleAddImageUrl}
              disabled={isSubmitting}>
              <Text style={styles.urlAddBtnText}>Ekle</Text>
            </TouchableOpacity>
          </View>

          {imageUrls.length > 0 && (
            <View style={styles.imagePreviewList}>
              {imageUrls.map((url, idx) => (
                <View key={url} style={styles.imagePreviewItem}>
                  <Image source={{ uri: url }} style={styles.previewThumb} contentFit="cover" />
                  <View style={styles.previewInfo}>
                    <Text style={styles.previewTag}>
                      {idx === 0 ? 'Kapak Görseli' : `Görsel ${idx + 1}`}
                    </Text>
                    <Text style={styles.previewUrl} numberOfLines={1}>
                      {url}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => handleRemoveImageUrl(url)}
                    disabled={isSubmitting}>
                    <AppIcon name="trash" size={16} color="#DC2626" />
                  </TouchableOpacity>
                </View>
              ))}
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
    backgroundColor: '#F8FAFC',
  },
  flexOne: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 12,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitles: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0A2540',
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
    backgroundColor: '#0A2540',
    borderColor: '#0A2540',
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
  submitBtn: {
    marginTop: 22,
    height: 52,
    borderRadius: 14,
    backgroundColor: '#0A2540',
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnDisabled: {
    opacity: 0.7,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '700',
  },
});
