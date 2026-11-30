import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/ui/app-icon';
import {
  CATEGORIES,
  ListingCondition,
  MOCK_LISTINGS,
  RentalPeriod,
  updateListing,
} from '@/constants/mock-data';
import { isCurrentUser } from '@/constants/user';

const FORM_CATEGORIES = CATEGORIES.filter((c) => c.id !== 'all');

const COMMON_CAMPUSES = ['Beyazıt', 'Avcılar', 'Vezneciler', 'Cerrahpaşa'];

const RENTAL_PERIOD_OPTIONS: { id: RentalPeriod; label: string; unit: string }[] = [
  { id: 'günlük', label: 'Günlük', unit: 'gün' },
  { id: 'haftalık', label: 'Haftalık', unit: 'hafta' },
  { id: 'aylık', label: 'Aylık', unit: 'ay' },
];

const CONDITION_OPTIONS: ListingCondition[] = ['Yeni', 'İkinci el'];

// Fiyat dizesinden sayısal değeri ayıklama yardımcısı
function extractInitialNumericPrice(priceStr?: string): string {
  if (!priceStr) return '';
  const lower = priceStr.toLowerCase();
  if (lower.includes('ücretsiz') || lower.includes('bedava')) return '';
  const firstPart = priceStr.split('/')[0] || '';
  const cleaned = firstPart.replace(/[^\d.,]/g, '').trim();
  return cleaned;
}

export default function EditListingScreen() {
  const { id } = useLocalSearchParams<{ id: string | string[] }>();
  const insets = useSafeAreaInsets();
  const listingId = Array.isArray(id) ? id[0] : id;

  const listing = listingId
    ? MOCK_LISTINGS.find((item) => String(item.id) === String(listingId))
    : undefined;

  // Başlangıç değerlerinin tespiti
  const isInitiallyFree =
    listing?.type === 'SATILIK' &&
    !!listing?.price &&
    (listing.price.toLowerCase().includes('ücretsiz') ||
      listing.price.toLowerCase().includes('bedava'));

  const isLocationCommon = listing?.location
    ? COMMON_CAMPUSES.includes(listing.location)
    : false;

  // 1. İlan Türü
  const [listingType, setListingType] = useState<'SATILIK' | 'KIRALIK'>(
    listing?.type === 'KIRALIK' ? 'KIRALIK' : 'SATILIK'
  );

  // 2. Başlık
  const [title, setTitle] = useState(listing?.title || '');

  // 3. Kategori
  const [selectedCategory, setSelectedCategory] = useState(
    listing?.category || FORM_CATEGORIES[0].label
  );

  // 4. Ürün Durumu
  const [condition, setCondition] = useState<ListingCondition>(
    listing?.condition || 'İkinci el'
  );

  // 5. Fiyat / Kiralama
  const [isFree, setIsFree] = useState(isInitiallyFree);
  const [priceAmount, setPriceAmount] = useState(
    extractInitialNumericPrice(listing?.price)
  );
  const [rentalPeriod, setRentalPeriod] = useState<RentalPeriod>(
    listing?.rentalPeriod || 'günlük'
  );
  const [rentalDuration, setRentalDuration] = useState(listing?.duration || '');

  // 6. Konum
  const [locationCampus, setLocationCampus] = useState(
    isLocationCommon ? listing!.location : 'Beyazıt'
  );
  const [customLocation, setCustomLocation] = useState(
    isLocationCommon ? '' : listing?.location || ''
  );

  // 7. Açıklama
  const [description, setDescription] = useState(listing?.borrowNotice || '');

  // 8. Fotoğraf (URI)
  const [imageUri, setImageUri] = useState<string | null>(
    listing?.imageUrl || null
  );

  // İlan bulunamadı durumu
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
            Düzenlemek istediğiniz ilan yayından kaldırılmış veya mevcut olmayabilir.
          </Text>
          <TouchableOpacity
            style={styles.backToHomeButton}
            onPress={() => router.replace('/home')}
            activeOpacity={0.8}
            accessibilityLabel="Ana Sayfaya Dön">
            <AppIcon name="arrow.left" size={16} color="#0A2540" />
            <Text style={styles.backToHomeButtonText}>Ana Sayfaya Dön</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // Sahiplik kontrolü: Sadece ilanı oluşturan kullanıcı düzenleyebilir (ID bazlı)
  const isOwnListing = isCurrentUser(listing.ownerId);
  if (!isOwnListing) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <StatusBar style="dark" />
        <View style={styles.notFoundCard}>
          <View style={styles.notFoundIconCircle}>
            <AppIcon name="info" size={32} color="#DC2626" />
          </View>
          <Text style={styles.notFoundTitle}>Yetkisiz Erişim</Text>
          <Text style={styles.notFoundText}>
            Yalnızca kendi oluşturduğunuz ilanları düzenleyebilirsiniz.
          </Text>
          <TouchableOpacity
            style={styles.backToHomeButton}
            onPress={() => {
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace('/home');
              }
            }}
            activeOpacity={0.8}
            accessibilityLabel="Geri Dön">
            <AppIcon name="arrow.left" size={16} color="#0A2540" />
            <Text style={styles.backToHomeButtonText}>Geri Dön</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // Seçilen kategori objesi (ikon ve renk yedeği için)
  const selectedCatObj = FORM_CATEGORIES.find((c) => c.label === selectedCategory);

  // Değişiklik yapılıp yapılmadığını kontrol et
  const hasChanges =
    title.trim() !== (listing.title || '') ||
    description.trim() !== (listing.borrowNotice || '') ||
    listingType !== listing.type ||
    selectedCategory !== listing.category ||
    condition !== (listing.condition || 'İkinci el') ||
    imageUri !== (listing.imageUrl || null) ||
    priceAmount.trim() !== extractInitialNumericPrice(listing.price) ||
    isFree !== isInitiallyFree ||
    rentalPeriod !== (listing.rentalPeriod || 'günlük') ||
    rentalDuration.trim() !== (listing.duration || '') ||
    (customLocation.trim() || locationCampus.trim()) !== (listing.location || '');

  const handleBack = () => {
    if (hasChanges) {
      Alert.alert(
        'Değişikliklerden Vazgeç',
        'Yaptığınız değişiklikler kaydedilmeyecektir. Çıkmak istediğinize emin misiniz?',
        [
          { text: 'Düzenlemeye Devam Et', style: 'cancel' },
          {
            text: 'Çık',
            style: 'destructive',
            onPress: () => {
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace({
                  pathname: '/listing/[id]',
                  params: { id: listing.id },
                });
              }
            },
          },
        ]
      );
      return;
    }

    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace({
        pathname: '/listing/[id]',
        params: { id: listing.id },
      });
    }
  };

  const handlePickImage = async () => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Galeri İzni Gerekli',
          'İlanınıza fotoğraf ekleyebilmek için galeri erişim izni vermeniz gerekmektedir.'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        setImageUri(result.assets[0].uri);
      }
    } catch {
      Alert.alert(
        'Hata',
        'Fotoğraf seçilirken bir sorun oluştu. Lütfen tekrar deneyin.'
      );
    }
  };

  const handleRemoveImage = () => {
    setImageUri(null);
  };

  const handleSubmit = () => {
    // 1. Başlık doğrulaması
    if (!title.trim()) {
      Alert.alert('Eksik Bilgi', 'Lütfen ilan başlığını girin.');
      return;
    }

    // 2. Açıklama doğrulaması
    if (!description.trim()) {
      Alert.alert('Eksik Bilgi', 'Lütfen ürününüz hakkında bir açıklama girin.');
      return;
    }

    // 3. Konum doğrulaması
    const finalLocation = customLocation.trim() || locationCampus.trim();
    if (!finalLocation) {
      Alert.alert('Eksik Bilgi', 'Lütfen teslim alma veya kampüs konumunu belirtin.');
      return;
    }

    // 4. Fiyat doğrulaması ve biçimlendirmesi
    let formattedPrice: string;

    if (listingType === 'SATILIK') {
      if (isFree) {
        formattedPrice = 'Ücretsiz';
      } else {
        if (!priceAmount.trim()) {
          Alert.alert(
            'Eksik Bilgi',
            'Lütfen satış fiyatını girin veya ilanı ücretsiz olarak işaretleyin.'
          );
          return;
        }

        const cleaned = priceAmount.trim().replace(/[^\d.,]/g, '').replace(',', '.');
        const num = parseFloat(cleaned);
        if (isNaN(num) || num <= 0) {
          Alert.alert(
            'Geçersiz Fiyat',
            'Lütfen 0\'dan büyük geçerli bir satış fiyatı girin veya ücretsiz seçeneğini kullanın.'
          );
          return;
        }

        const formattedNumber = Number.isInteger(num) ? num.toString() : num.toFixed(2);
        formattedPrice = `${formattedNumber} TL`;
      }
    } else {
      // KIRALIK
      if (!priceAmount.trim()) {
        Alert.alert('Eksik Bilgi', 'Lütfen kiralama ücretini girin.');
        return;
      }

      const cleaned = priceAmount.trim().replace(/[^\d.,]/g, '').replace(',', '.');
      const num = parseFloat(cleaned);
      if (isNaN(num) || num <= 0) {
        Alert.alert('Geçersiz Ücret', 'Lütfen 0\'dan büyük geçerli bir kiralama ücreti girin.');
        return;
      }

      const periodConfig = RENTAL_PERIOD_OPTIONS.find((p) => p.id === rentalPeriod);
      const unit = periodConfig?.unit || 'gün';
      const formattedNumber = Number.isInteger(num) ? num.toString() : num.toFixed(2);
      formattedPrice = `${formattedNumber} TL / ${unit}`;
    }

    // 5. İlanı güncelle
    const updated = updateListing(listing.id, {
      title: title.trim(),
      category: selectedCategory,
      type: listingType,
      price: formattedPrice,
      rentalPeriod: listingType === 'KIRALIK' ? rentalPeriod : undefined,
      duration:
        listingType === 'KIRALIK' && rentalDuration.trim()
          ? rentalDuration.trim()
          : undefined,
      borrowNotice: description.trim(),
      location: finalLocation,
      condition,
      icon: selectedCatObj?.icon || 'package',
      cardColor: '#F8FAFC',
      imageUrl: imageUri || undefined,
    });

    if (!updated) {
      Alert.alert(
        'Hata',
        'İlan güncellenirken bir sorun oluştu veya bu ilanı düzenleme yetkiniz yok.'
      );
      return;
    }

    // 6. Başarılı bildirim ve detay sayfasına yönlendirme
    Alert.alert(
      'İlanınız Güncellendi',
      'Yaptığınız değişiklikler başarıyla kaydedildi.',
      [
        {
          text: 'İlanı Gör',
          onPress: () => {
            router.replace({
              pathname: '/listing/[id]',
              params: { id: listing.id },
            });
          },
        },
      ]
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
          <AppIcon name="arrow.left" size={18} color="#0A2540" />
        </TouchableOpacity>

        <View style={styles.headerTitleContainer}>
          <Text style={styles.headerTitle}>İlanı Düzenle</Text>
          <Text style={styles.headerSubtitle}>
            İlan bilgilerini ve koşullarını güncelleyin.
          </Text>
        </View>
      </View>

      <KeyboardAvoidingView
        style={styles.keyboardAvoid}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom + 28, 36) },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled">
          {/* Bilgilendirme Notu */}
          <View style={styles.noticeBox}>
            <AppIcon name="info" size={20} color="#1E40AF" />
            <Text style={styles.noticeText}>
              İlanınız üzerinde yaptığınız güncellemeler kaydedildikten sonra anında
              kampüs akışında ve detay sayfasında güncellenecektir.
            </Text>
          </View>

          {/* Form Alanı */}
          <View style={styles.formContainer}>
            {/* 1. İlan Türü Seçimi (SATILIK / KIRALIK) */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                İlan Türü <Text style={styles.requiredStar}>*</Text>
              </Text>
              <View style={styles.typeSelectorRow}>
                <TouchableOpacity
                  style={[
                    styles.typeSelectorButton,
                    listingType === 'SATILIK' && styles.typeSelectorButtonActive,
                  ]}
                  onPress={() => setListingType('SATILIK')}
                  activeOpacity={0.8}
                  accessibilityLabel="Satılık İlan">
                  <AppIcon
                    name="tag"
                    size={16}
                    color={listingType === 'SATILIK' ? '#FFFFFF' : '#475569'}
                  />
                  <Text
                    style={[
                      styles.typeSelectorButtonText,
                      listingType === 'SATILIK' && styles.typeSelectorButtonTextActive,
                    ]}>
                    SATILIK
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.typeSelectorButton,
                    listingType === 'KIRALIK' && styles.typeSelectorButtonActiveKiralik,
                  ]}
                  onPress={() => setListingType('KIRALIK')}
                  activeOpacity={0.8}
                  accessibilityLabel="Kiralık İlan">
                  <AppIcon
                    name="key"
                    size={16}
                    color={listingType === 'KIRALIK' ? '#FFFFFF' : '#475569'}
                  />
                  <Text
                    style={[
                      styles.typeSelectorButtonText,
                      listingType === 'KIRALIK' && styles.typeSelectorButtonTextActive,
                    ]}>
                    KİRALIK
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* 2. Başlık */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                İlan Başlığı <Text style={styles.requiredStar}>*</Text>
              </Text>
              <TextInput
                style={styles.textInput}
                placeholder={
                  listingType === 'SATILIK'
                    ? 'Örn: Calculus Ders Kitabı, Kablosuz Mouse...'
                    : 'Örn: Grafik Çizim Tableti, Kamp Çadırı...'
                }
                placeholderTextColor="#94A3B8"
                value={title}
                onChangeText={setTitle}
              />
            </View>

            {/* 3. Kategori Seçimi */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                Kategori <Text style={styles.requiredStar}>*</Text>
              </Text>
              <View style={styles.categoryGrid}>
                {FORM_CATEGORIES.map((cat) => {
                  const isSelected = selectedCategory === cat.label;
                  return (
                    <TouchableOpacity
                      key={cat.id}
                      style={[
                        styles.categoryOption,
                        isSelected && styles.categoryOptionSelected,
                      ]}
                      onPress={() => setSelectedCategory(cat.label)}
                      activeOpacity={0.75}>
                      <AppIcon
                        name={cat.icon}
                        size={14}
                        color={isSelected ? '#FFFFFF' : '#475569'}
                      />
                      <Text
                        style={[
                          styles.categoryOptionLabel,
                          isSelected && styles.categoryOptionLabelSelected,
                        ]}>
                        {cat.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* 4. Ürün Durumu */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                Ürün Durumu <Text style={styles.requiredStar}>*</Text>
              </Text>
              <View style={styles.conditionRow}>
                {CONDITION_OPTIONS.map((cond) => {
                  const isSelected = condition === cond;
                  return (
                    <TouchableOpacity
                      key={cond}
                      style={[
                        styles.conditionButton,
                        isSelected && styles.conditionButtonSelected,
                      ]}
                      onPress={() => setCondition(cond)}
                      activeOpacity={0.75}>
                      {isSelected && (
                        <AppIcon name="check" size={13} color="#FFFFFF" />
                      )}
                      <Text
                        style={[
                          styles.conditionButtonText,
                          isSelected && styles.conditionButtonTextSelected,
                        ]}>
                        {cond}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* 5. Fiyat / Kiralama Koşulları */}
            {listingType === 'SATILIK' ? (
              <View style={styles.inputGroup}>
                <View style={styles.labelRowBetween}>
                  <Text style={styles.inputLabel}>
                    Satış Fiyatı <Text style={styles.requiredStar}>*</Text>
                  </Text>
                  {/* Ücretsiz İlan Seçeneği */}
                  <TouchableOpacity
                    style={[
                      styles.freeToggleBadge,
                      isFree && styles.freeToggleBadgeActive,
                    ]}
                    onPress={() => {
                      setIsFree(!isFree);
                      if (!isFree) {
                        setPriceAmount('');
                      }
                    }}
                    activeOpacity={0.8}>
                    <View
                      style={[
                        styles.checkboxSquare,
                        isFree && styles.checkboxSquareActive,
                      ]}>
                      {isFree && <AppIcon name="check" size={10} color="#FFFFFF" />}
                    </View>
                    <Text
                      style={[
                        styles.freeToggleText,
                        isFree && styles.freeToggleTextActive,
                      ]}>
                      Ücretsiz İlan (Öğrenci Dayanışması)
                    </Text>
                  </TouchableOpacity>
                </View>

                {isFree ? (
                  <View style={styles.freeNoticeCard}>
                    <AppIcon name="sparkles" size={16} color="#059669" />
                    <Text style={styles.freeNoticeCardText}>
                      Bu ilan diğer öğrencilere ücretsiz olarak sunulacaktır.
                    </Text>
                  </View>
                ) : (
                  <View style={styles.priceInputWrapper}>
                    <TextInput
                      style={[styles.textInput, styles.priceInput]}
                      placeholder="Örn: 150"
                      placeholderTextColor="#94A3B8"
                      value={priceAmount}
                      onChangeText={setPriceAmount}
                      keyboardType="decimal-pad"
                    />
                    <View style={styles.currencySuffix}>
                      <Text style={styles.currencySuffixText}>TL</Text>
                    </View>
                  </View>
                )}
              </View>
            ) : (
              /* KİRALIK Alanları: Kiralama Ücreti, Periyot, Opsiyonel Süre */
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>
                  Kiralama Ücreti <Text style={styles.requiredStar}>*</Text>
                </Text>
                <View style={styles.priceInputWrapper}>
                  <TextInput
                    style={[styles.textInput, styles.priceInput]}
                    placeholder="Örn: 80"
                    placeholderTextColor="#94A3B8"
                    value={priceAmount}
                    onChangeText={setPriceAmount}
                    keyboardType="decimal-pad"
                  />
                  <View style={styles.currencySuffix}>
                    <Text style={styles.currencySuffixText}>TL</Text>
                  </View>
                </View>

                {/* Kiralama Periyodu */}
                <Text style={[styles.inputSubLabel, { marginTop: 12 }]}>
                  Kiralama Periyodu <Text style={styles.requiredStar}>*</Text>
                </Text>
                <View style={styles.periodRow}>
                  {RENTAL_PERIOD_OPTIONS.map((period) => {
                    const isSelected = rentalPeriod === period.id;
                    return (
                      <TouchableOpacity
                        key={period.id}
                        style={[
                          styles.periodButton,
                          isSelected && styles.periodButtonSelected,
                        ]}
                        onPress={() => setRentalPeriod(period.id)}
                        activeOpacity={0.75}>
                        <AppIcon
                          name="clock"
                          size={13}
                          color={isSelected ? '#FFFFFF' : '#475569'}
                        />
                        <Text
                          style={[
                            styles.periodButtonText,
                            isSelected && styles.periodButtonTextSelected,
                          ]}>
                          {period.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Kiralama Süresi / Esneklik Notu */}
                <Text style={[styles.inputSubLabel, { marginTop: 12 }]}>
                  Kiralama Süresi / Koşulu (İsteğe Bağlı)
                </Text>
                <TextInput
                  style={[styles.textInput, { marginTop: 4 }]}
                  placeholder="Örn: Günlük veya haftalık, en az 2 gün..."
                  placeholderTextColor="#94A3B8"
                  value={rentalDuration}
                  onChangeText={setRentalDuration}
                />
              </View>
            )}

            {/* 6. Konum */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                Teslim Alma / Kampüs Konumu <Text style={styles.requiredStar}>*</Text>
              </Text>
              <View style={styles.locationChipsRow}>
                {COMMON_CAMPUSES.map((camp) => {
                  const isSelected = locationCampus === camp && !customLocation;
                  return (
                    <TouchableOpacity
                      key={camp}
                      style={[
                        styles.locationChip,
                        isSelected && styles.locationChipSelected,
                      ]}
                      onPress={() => {
                        setLocationCampus(camp);
                        setCustomLocation('');
                      }}
                      activeOpacity={0.75}>
                      <AppIcon
                        name="location"
                        size={11}
                        color={isSelected ? '#FFFFFF' : '#475569'}
                      />
                      <Text
                        style={[
                          styles.locationChipText,
                          isSelected && styles.locationChipTextSelected,
                        ]}>
                        {camp}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <TextInput
                style={[styles.textInput, { marginTop: 8 }]}
                placeholder="Özel konum veya fakülte (örn: Beyazıt Fen Fakültesi)"
                placeholderTextColor="#94A3B8"
                value={customLocation}
                onChangeText={setCustomLocation}
              />
            </View>

            {/* 7. Açıklama */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                İlan Açıklaması <Text style={styles.requiredStar}>*</Text>
              </Text>
              <TextInput
                style={[styles.textInput, styles.textArea]}
                placeholder="Ürünün durumu, içeriği, teslimat yeri veya kullanım koşulları hakkında bilgi verin..."
                placeholderTextColor="#94A3B8"
                value={description}
                onChangeText={setDescription}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
              />
            </View>

            {/* 8. Fotoğraf Ekleme / Değiştirme Alanı */}
            <View style={styles.inputGroup}>
              <View style={styles.labelRowBetween}>
                <Text style={styles.inputLabel}>İlan Fotoğrafı</Text>
                <View style={styles.optionalBadge}>
                  <Text style={styles.optionalBadgeText}>İsteğe Bağlı</Text>
                </View>
              </View>

              {imageUri ? (
                /* Seçilen Fotoğraf Önizlemesi ve Kontrolleri */
                <View style={styles.photoPreviewCard}>
                  <View style={styles.photoPreviewWrapper}>
                    <Image
                      source={{ uri: imageUri }}
                      style={styles.photoPreviewImage}
                      contentFit="cover"
                      accessibilityLabel="İlan Fotoğrafı"
                    />
                    <TouchableOpacity
                      style={styles.photoRemoveFloatingButton}
                      onPress={handleRemoveImage}
                      activeOpacity={0.8}
                      accessibilityLabel="Fotoğrafı Kaldır">
                      <AppIcon name="close" size={13} color="#FFFFFF" />
                      <Text style={styles.photoRemoveFloatingButtonText}>Kaldır</Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.photoActionsRow}>
                    <TouchableOpacity
                      style={styles.photoChangeButton}
                      onPress={handlePickImage}
                      activeOpacity={0.8}
                      accessibilityLabel="Fotoğrafı Değiştir">
                      <AppIcon name="sparkles" size={14} color="#0A2540" />
                      <Text style={styles.photoChangeButtonText}>Fotoğrafı Değiştir</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.photoRemoveButton}
                      onPress={handleRemoveImage}
                      activeOpacity={0.8}
                      accessibilityLabel="Fotoğrafı Kaldır">
                      <AppIcon name="close" size={13} color="#DC2626" />
                      <Text style={styles.photoRemoveButtonText}>Kaldır</Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.photoSuccessHelperText}>
                    Fotoğraf başarıyla belirlendi. Değişiklikleri kaydettiğinizde bu görsel geçerli olacaktır.
                  </Text>
                </View>
              ) : (
                /* Fotoğraf Seçilmemiş Durum */
                <View style={styles.photoUploadContainer}>
                  <TouchableOpacity
                    style={styles.photoUploadButton}
                    onPress={handlePickImage}
                    activeOpacity={0.8}
                    accessibilityLabel="Galeriden Fotoğraf Seç">
                    <View style={styles.photoUploadIconCircle}>
                      <AppIcon name="plus" size={20} color="#0A2540" />
                    </View>
                    <Text style={styles.photoUploadTitle}>Galeriden Fotoğraf Seç</Text>
                    <Text style={styles.photoUploadSubtitle}>
                      Telefonunuzdan ürünün bir fotoğrafını yükleyebilirsiniz.
                    </Text>
                  </TouchableOpacity>

                  {/* Kategori Simgesi Yedeği */}
                  <View style={styles.imageFallbackRow}>
                    <View style={styles.imageFallbackIconCircle}>
                      <AppIcon
                        name={selectedCatObj?.icon || 'package'}
                        size={15}
                        color="#0A2540"
                      />
                    </View>
                    <Text style={styles.imageFallbackText}>
                      Fotoğraf seçilmezse ilanınız kategori simgesi ({selectedCategory}) ile gösterilir.
                    </Text>
                  </View>
                </View>
              )}
            </View>

            {/* 9. Değişiklikleri Kaydet Butonu */}
            <TouchableOpacity
              style={styles.submitButton}
              activeOpacity={0.88}
              onPress={handleSubmit}>
              <AppIcon name="check" size={17} color="#FFFFFF" />
              <Text style={styles.submitButtonText}>Değişiklikleri Kaydet</Text>
            </TouchableOpacity>
          </View>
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
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 18,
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
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0A2540',
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 3,
    lineHeight: 16,
  },
  keyboardAvoid: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 16,
  },

  /* Bilgilendirme Notu */
  noticeBox: {
    flexDirection: 'row',
    backgroundColor: '#EFF6FF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    marginBottom: 18,
    alignItems: 'center',
    gap: 10,
  },
  noticeText: {
    flex: 1,
    fontSize: 12,
    color: '#1E40AF',
    lineHeight: 17,
  },

  /* Form Alanları */
  formContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  inputGroup: {
    marginBottom: 18,
  },
  labelRowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    flexWrap: 'wrap',
    gap: 6,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
    marginBottom: 8,
  },
  inputSubLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
    marginBottom: 6,
  },
  requiredStar: {
    color: '#EF4444',
  },
  textInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
    fontSize: 14,
    color: '#0F172A',
  },
  textArea: {
    height: 100,
    paddingTop: 12,
    paddingBottom: 12,
  },

  /* İlan Türü Seçicisi */
  typeSelectorRow: {
    flexDirection: 'row',
    gap: 10,
  },
  typeSelectorButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 44,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    gap: 7,
  },
  typeSelectorButtonActive: {
    backgroundColor: '#0A2540',
    borderColor: '#0A2540',
  },
  typeSelectorButtonActiveKiralik: {
    backgroundColor: '#0F4C81',
    borderColor: '#0F4C81',
  },
  typeSelectorButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
    letterSpacing: 0.3,
  },
  typeSelectorButtonTextActive: {
    color: '#FFFFFF',
  },

  /* Kategori Seçenekleri */
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  categoryOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    gap: 6,
  },
  categoryOptionSelected: {
    backgroundColor: '#0A2540',
    borderColor: '#0A2540',
  },
  categoryOptionLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  categoryOptionLabelSelected: {
    color: '#FFFFFF',
  },

  /* Ürün Durumu */
  conditionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  conditionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 42,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  conditionButtonSelected: {
    backgroundColor: '#0A2540',
    borderColor: '#0A2540',
  },
  conditionButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  conditionButtonTextSelected: {
    color: '#FFFFFF',
    fontWeight: '700',
  },

  /* Ücretsiz İlan Geçişi */
  freeToggleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    gap: 6,
  },
  freeToggleBadgeActive: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  checkboxSquare: {
    width: 16,
    height: 16,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  checkboxSquareActive: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  freeToggleText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  freeToggleTextActive: {
    color: '#065F46',
  },
  freeNoticeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    padding: 12,
    borderRadius: 12,
    gap: 8,
  },
  freeNoticeCardText: {
    fontSize: 12,
    color: '#065F46',
    fontWeight: '600',
    flex: 1,
  },

  /* Fiyat Giriş Alanı */
  priceInputWrapper: {
    position: 'relative',
    justifyContent: 'center',
  },
  priceInput: {
    paddingRight: 48,
  },
  currencySuffix: {
    position: 'absolute',
    right: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  currencySuffixText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#64748B',
  },

  /* Kiralama Periyodu Butonları */
  periodRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  periodButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 40,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  periodButtonSelected: {
    backgroundColor: '#0F4C81',
    borderColor: '#0F4C81',
  },
  periodButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  periodButtonTextSelected: {
    color: '#FFFFFF',
    fontWeight: '700',
  },

  /* Konum Çipleri */
  locationChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 4,
  },
  locationChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  locationChipSelected: {
    backgroundColor: '#0F4C81',
    borderColor: '#0F4C81',
  },
  locationChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  locationChipTextSelected: {
    color: '#FFFFFF',
  },

  /* İsteğe Bağlı Etiketi */
  optionalBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  optionalBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },

  /* Fotoğraf Önizleme Kartı */
  photoPreviewCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    gap: 10,
  },
  photoPreviewWrapper: {
    width: '100%',
    height: 190,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#E2E8F0',
  },
  photoPreviewImage: {
    width: '100%',
    height: '100%',
  },
  photoRemoveFloatingButton: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  photoRemoveFloatingButtonText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  photoActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  photoChangeButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 40,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    gap: 6,
  },
  photoChangeButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0A2540',
  },
  photoRemoveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    gap: 5,
  },
  photoRemoveButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#DC2626',
  },
  photoSuccessHelperText: {
    fontSize: 11,
    color: '#059669',
    fontWeight: '600',
    textAlign: 'center',
  },

  /* Fotoğraf Seçim Alanı */
  photoUploadContainer: {
    gap: 8,
  },
  photoUploadButton: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderStyle: 'dashed',
    borderRadius: 14,
    paddingVertical: 20,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoUploadIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    shadowColor: '#0A2540',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  photoUploadTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0A2540',
    marginBottom: 4,
  },
  photoUploadSubtitle: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
  },
  imageFallbackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
  },
  imageFallbackIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageFallbackText: {
    fontSize: 11,
    color: '#64748B',
    flex: 1,
    lineHeight: 15,
  },

  /* Gönder Butonu */
  submitButton: {
    backgroundColor: '#0A2540',
    height: 50,
    borderRadius: 14,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    shadowColor: '#0A2540',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.3,
  },

  /* Bulunamadı ve Yetkisiz Durumları */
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
  backToHomeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  backToHomeButtonText: {
    color: '#0A2540',
    fontSize: 13,
    fontWeight: '600',
  },
});
