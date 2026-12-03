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
  parseDurationDaysFromText,
} from '@/services/listing-mapper';
import { listingService } from '@/services/listing-service';
import { listingsRefreshBus } from '@/services/listings-refresh-bus';
import type { BackendListingCategory } from '@/types/api';

export default function CreateBorrowRequestScreen() {
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<BackendListingCategory>('Electronics');
  const [description, setDescription] = useState('');
  const [durationText, setDurationText] = useState('');
  const [location, setLocation] = useState('Beyazıt');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleBack = () => {
    if (isSubmitting) return;
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/borrow-requests');
    }
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;
    setErrorMessage(null);

    const trimmedTitle = title.trim();
    const trimmedDesc = description.trim();
    const trimmedDuration = durationText.trim();
    const trimmedLocation = location.trim();

    if (!trimmedTitle) {
      setErrorMessage('İhtiyaç duyulan ürün başlığı zorunludur.');
      return;
    }
    if (!trimmedDesc) {
      setErrorMessage('Kısa açıklama zorunludur.');
      return;
    }
    if (!trimmedDuration) {
      setErrorMessage('İhtiyaç süresi zorunludur (örn: 2 gün, 1 hafta).');
      return;
    }
    if (!trimmedLocation) {
      setErrorMessage('Konum/kampüs bilgisi zorunludur.');
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await listingService.create({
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
      });

      listingsRefreshBus.notifyChanged();

      Alert.alert(
        'Ödünç Talebiniz Yayınlandı',
        'İlanınız başarıyla yayınlandı!',
        [
          {
            text: 'Talebi Gör',
            onPress: () =>
              router.replace({
                pathname: '/borrow-request/[id]',
                params: { id: created.id },
              }),
          },
        ]
      );
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Ödünç talebi oluşturulamadı.'));
    } finally {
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
          <Text style={styles.headerTitle}>Ödünç Talebi Oluştur</Text>
          <Text style={styles.headerSubtitle}>
            Kısa süreli ihtiyacını belirt, kampüste paylaş
          </Text>
        </View>
      </View>

      <KeyboardAvoidingView
        style={styles.flexOne}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flexOne}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom + 30, 40) },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {errorMessage && (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerText}>{errorMessage}</Text>
            </View>
          )}

          <Text style={styles.label}>İhtiyaç Başlığı *</Text>
          <TextInput
            style={styles.input}
            placeholder="Örn: Final sınavı için hesap makinesi"
            placeholderTextColor="#94A3B8"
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

          <Text style={styles.label}>Ne Kadar Süreyle Gerekli? *</Text>
          <TextInput
            style={styles.input}
            placeholder="Örn: 2 gün, 1 hafta"
            placeholderTextColor="#94A3B8"
            value={durationText}
            onChangeText={setDurationText}
            maxLength={100}
            editable={!isSubmitting}
          />

          <Text style={styles.label}>Kampüs / Konum *</Text>
          <View style={styles.chipGrid}>
            {COMMON_CAMPUSES.map((c) => {
              const selected = location === c;
              return (
                <TouchableOpacity
                  key={c}
                  style={[styles.chip, selected && styles.chipSelected]}
                  onPress={() => setLocation(c)}
                  disabled={isSubmitting}>
                  <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{c}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <TextInput
            style={[styles.input, { marginTop: 8 }]}
            placeholder="Örn: Beyazıt Kampüsü"
            placeholderTextColor="#94A3B8"
            value={location}
            onChangeText={setLocation}
            maxLength={150}
            editable={!isSubmitting}
          />

          <Text style={styles.label}>Açıklama *</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            placeholder="Ürünü ne amaçla ve hangi tarihlerde kullanacağınızı belirtin..."
            placeholderTextColor="#94A3B8"
            value={description}
            onChangeText={setDescription}
            multiline
            textAlignVertical="top"
            editable={!isSubmitting}
          />

          <TouchableOpacity
            style={[styles.submitBtn, isSubmitting && styles.submitBtnDisabled]}
            onPress={() => void handleSubmit()}
            disabled={isSubmitting}>
            {isSubmitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitBtnText}>Ödünç Talebini Yayınla</Text>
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
    fontFamily: BrandFonts.medium,
    color: '#334155',
  },
  chipTextSelected: {
    color: '#FFFFFF',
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
