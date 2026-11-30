import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import {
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

import { CATEGORIES, addBorrowRequest } from '@/constants/mock-data';
import { AppIcon } from '@/components/ui/app-icon';

const FORM_CATEGORIES = CATEGORIES.filter((c) => c.id !== 'all');

const COMMON_CAMPUSES = ['Beyazıt', 'Avcılar', 'Vezneciler', 'Cerrahpaşa'];

export default function CreateBorrowRequestScreen() {
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(FORM_CATEGORIES[0].label);
  const [description, setDescription] = useState('');
  const [duration, setDuration] = useState('');
  const [location, setLocation] = useState('Beyazıt');

  const handleSubmit = () => {
    if (!title.trim()) {
      Alert.alert('Eksik Bilgi', 'Lütfen ihtiyacınız olan ürün veya eşya başlığını girin.');
      return;
    }

    if (!description.trim()) {
      Alert.alert('Eksik Bilgi', 'Lütfen ihtiyacınız hakkında kısa bir açıklama yazın.');
      return;
    }

    if (!duration.trim()) {
      Alert.alert('Eksik Bilgi', 'Lütfen ürünün ne kadar süreyle gerekli olduğunu belirtin (örn: 2 gün).');
      return;
    }

    const catObj = FORM_CATEGORIES.find((c) => c.label === selectedCategory);

    // Mock veriye ekle
    addBorrowRequest({
      title: title.trim(),
      category: selectedCategory,
      borrowNotice: description.trim(),
      duration: duration.trim(),
      location: location.trim() || 'Beyazıt',
      icon: catObj?.icon || 'package',
    });

    Alert.alert(
      'Talebiniz Oluşturuldu',
      'Ödünç eşya talebiniz başarıyla yayınlandı. Kampüsteki diğer öğrenciler talebinizi görebilir.',
      [
        {
          text: 'Talepleri Gör',
          onPress: () => {
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace('/borrow-requests');
            }
          },
        },
      ]
    );
  };

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/borrow-requests');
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
          <Text style={styles.headerTitle}>Ödünç Talebi Oluştur</Text>
          <Text style={styles.headerSubtitle}>
            İhtiyacın olan ürünü belirt, kampüsteki arkadaşlarından destek al.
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
              Ödünç talepleri, öğrencilerin geçici süreyle ihtiyaç duyduğu eşyaları
              bulmasını sağlar. Lütfen ne zaman ve ne kadar süreyle ihtiyacınız olduğunu
              açıkça belirtin.
            </Text>
          </View>

          {/* Form Alanı */}
          <View style={styles.formContainer}>
            {/* 1. Ürün / İhtiyaç Başlığı */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                Ürün / İhtiyaç <Text style={styles.requiredStar}>*</Text>
              </Text>
              <TextInput
                style={styles.textInput}
                placeholder="Örn: Laptop İhtiyacı, Calculus Kitabı..."
                placeholderTextColor="#94A3B8"
                value={title}
                onChangeText={setTitle}
              />
            </View>

            {/* 2. Kategori Seçimi */}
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

            {/* 3. Açıklama */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                Açıklama <Text style={styles.requiredStar}>*</Text>
              </Text>
              <TextInput
                style={[styles.textInput, styles.textArea]}
                placeholder="Örn: Final haftasında 2 günlüğüne laptop arıyorum. Ders çalışmak ve sunum hazırlamak için gerekli."
                placeholderTextColor="#94A3B8"
                value={description}
                onChangeText={setDescription}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
              />
            </View>

            {/* 4. Ne Kadar Süreyle Gerekli */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                Ne Kadar Süreyle Gerekli? <Text style={styles.requiredStar}>*</Text>
              </Text>
              <TextInput
                style={styles.textInput}
                placeholder="Örn: 2 gün, 1 hafta, Final haftası boyunca..."
                placeholderTextColor="#94A3B8"
                value={duration}
                onChangeText={setDuration}
              />
            </View>

            {/* 5. Konum */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                Teslim Alma / Kampüs Konumu <Text style={styles.requiredStar}>*</Text>
              </Text>
              <View style={styles.locationChipsRow}>
                {COMMON_CAMPUSES.map((camp) => {
                  const isSelected = location === camp;
                  return (
                    <TouchableOpacity
                      key={camp}
                      style={[
                        styles.locationChip,
                        isSelected && styles.locationChipSelected,
                      ]}
                      onPress={() => setLocation(camp)}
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
                value={location}
                onChangeText={setLocation}
              />
            </View>

            {/* Buton: Ödünç Talebi Oluştur */}
            <TouchableOpacity
              style={styles.submitButton}
              activeOpacity={0.88}
              onPress={handleSubmit}>
              <Text style={styles.submitButtonText}>Ödünç Talebi Oluştur</Text>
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
  backButtonIcon: {
    fontSize: 20,
    color: '#0A2540',
    fontWeight: '700',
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
    marginBottom: 20,
    alignItems: 'center',
    gap: 10,
  },
  noticeIcon: {
    fontSize: 20,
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
  inputLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
    marginBottom: 8,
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
  categoryOptionIcon: {
    fontSize: 14,
  },
  categoryOptionLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  categoryOptionLabelSelected: {
    color: '#FFFFFF',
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

  /* Gönder Butonu */
  submitButton: {
    backgroundColor: '#0A2540',
    height: 50,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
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
});
