import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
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
import { reportService } from '@/services/report-service';
import type { ReportReason, ReportTargetType } from '@/types/api';

const MAX_DESCRIPTION_LENGTH = 1000;

interface ReasonOption {
  value: ReportReason;
  label: string;
}

const USER_REPORT_REASONS: ReasonOption[] = [
  { value: 'Harassment', label: 'Taciz veya rahatsız edici davranış' },
  { value: 'Spam', label: 'Spam' },
  { value: 'Fraud', label: 'Dolandırıcılık veya sahtecilik' },
  { value: 'InappropriateBehavior', label: 'Uygunsuz davranış' },
  { value: 'Other', label: 'Diğer' },
];

const LISTING_REPORT_REASONS: ReasonOption[] = [
  { value: 'MisleadingInfo', label: 'Yanıltıcı veya yanlış bilgi' },
  { value: 'ProhibitedItem', label: 'Yasaklı veya uygunsuz ürün' },
  { value: 'FakeListingOrFraud', label: 'Sahte ilan veya dolandırıcılık' },
  { value: 'SpamOrDuplicate', label: 'Spam veya tekrarlanan ilan' },
  { value: 'InappropriateMediaOrText', label: 'Uygunsuz görsel veya açıklama' },
  { value: 'Other', label: 'Diğer' },
];

interface ReportModalProps {
  visible: boolean;
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
  onClose: () => void;
}

export function ReportModal({
  visible,
  targetType,
  targetId,
  targetLabel,
  onClose,
}: ReportModalProps) {
  const insets = useSafeAreaInsets();
  const [selectedReason, setSelectedReason] = useState<ReportReason | null>(null);
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const resetForm = () => {
    setSelectedReason(null);
    setDescription('');
    setErrorMessage(null);
    setIsSubmitting(false);
  };

  const handleClose = () => {
    if (isSubmitting) return;
    resetForm();
    onClose();
  };

  const reasons = targetType === 'User' ? USER_REPORT_REASONS : LISTING_REPORT_REASONS;
  const title = targetType === 'User' ? 'Kullanıcıyı Şikâyet Et' : 'İlanı Şikâyet Et';

  const submitReport = async () => {
    if (!selectedReason || isSubmitting) return;
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      await reportService.createReport({
        targetType,
        targetId,
        reason: selectedReason,
        description: description.trim() || null,
      });

      resetForm();
      onClose();
      Alert.alert(
        'Şikâyetiniz Alındı',
        'Şikâyetiniz başarıyla kaydedildi. İnceleme sürecinde değerlendirilecektir.'
      );
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Şikâyet gönderilemedi. Lütfen tekrar deneyin.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmPress = () => {
    if (!selectedReason) {
      setErrorMessage('Lütfen bir şikâyet nedeni seçin.');
      return;
    }

    const reasonLabel = reasons.find((r) => r.value === selectedReason)?.label ?? '';
    Alert.alert(
      'Şikâyeti Gönder',
      `"${targetLabel}" için "${reasonLabel}" nedeniyle şikâyet göndermek istediğinize emin misiniz?`,
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Gönder',
          style: 'destructive',
          onPress: () => {
            void submitReport();
          },
        },
      ]
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
      onRequestClose={handleClose}>
      <KeyboardAvoidingView
        style={[
          styles.container,
          {
            paddingTop: Platform.OS === 'ios' ? 16 : insets.top + 12,
            paddingBottom: insets.bottom + 16,
          },
        ]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <View style={styles.headerTextWrap}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {targetLabel}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.closeButton}
            onPress={handleClose}
            disabled={isSubmitting}
            accessibilityLabel="Kapat">
            <AppIcon name="close" size={20} color={BrandColors.primary} />
          </TouchableOpacity>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled">
          {errorMessage ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerText}>{errorMessage}</Text>
            </View>
          ) : null}

          <Text style={styles.sectionLabel}>Şikâyet Nedeni *</Text>
          <View style={styles.reasonList}>
            {reasons.map((item) => {
              const selected = selectedReason === item.value;
              return (
                <TouchableOpacity
                  key={item.value}
                  style={[styles.reasonRow, selected && styles.reasonRowSelected]}
                  activeOpacity={0.8}
                  disabled={isSubmitting}
                  onPress={() => {
                    setSelectedReason(item.value);
                    setErrorMessage(null);
                  }}>
                  <View style={[styles.radioOuter, selected && styles.radioOuterSelected]}>
                    {selected ? <View style={styles.radioInner} /> : null}
                  </View>
                  <Text style={[styles.reasonText, selected && styles.reasonTextSelected]}>
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.descriptionHeader}>
            <Text style={styles.sectionLabel}>Açıklama (İsteğe bağlı)</Text>
            <Text style={styles.charCount}>
              {description.length}/{MAX_DESCRIPTION_LENGTH}
            </Text>
          </View>
          <TextInput
            style={styles.textArea}
            placeholder="Durumu kısaca açıklayabilirsiniz..."
            placeholderTextColor={BrandColors.placeholder}
            value={description}
            onChangeText={setDescription}
            multiline
            maxLength={MAX_DESCRIPTION_LENGTH}
            textAlignVertical="top"
            editable={!isSubmitting}
          />
        </ScrollView>

        <View style={styles.footer}>
          <TouchableOpacity
            style={[
              styles.submitButton,
              (!selectedReason || isSubmitting) && styles.submitButtonDisabled,
            ]}
            activeOpacity={0.88}
            disabled={isSubmitting}
            onPress={handleConfirmPress}>
            {isSubmitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitButtonText}>Şikâyeti Gönder</Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BrandColors.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: BrandColors.border,
    gap: 12,
  },
  headerTextWrap: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 18,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
  subtitle: {
    fontSize: 12.5,
    fontFamily: BrandFonts.medium,
    color: BrandColors.textMuted,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: BrandColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    gap: 12,
  },
  errorBanner: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    padding: 12,
  },
  errorBannerText: {
    fontSize: 13,
    fontFamily: BrandFonts.medium,
    color: '#B91C1C',
  },
  sectionLabel: {
    fontSize: 13.5,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
  reasonList: {
    gap: 8,
  },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: BrandColors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  reasonRowSelected: {
    borderColor: BrandColors.primary,
    backgroundColor: BrandColors.primarySoft,
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: BrandColors.placeholder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterSelected: {
    borderColor: BrandColors.primary,
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: BrandColors.primary,
  },
  reasonText: {
    flex: 1,
    fontSize: 13.5,
    fontFamily: BrandFonts.medium,
    color: BrandColors.text,
  },
  reasonTextSelected: {
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
  descriptionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  charCount: {
    fontSize: 11.5,
    fontFamily: BrandFonts.medium,
    color: BrandColors.textMuted,
  },
  textArea: {
    minHeight: 100,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: BrandColors.border,
    borderRadius: 12,
    padding: 12,
    fontSize: 13.5,
    fontFamily: BrandFonts.medium,
    color: BrandColors.text,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: BrandColors.border,
  },
  submitButton: {
    height: 48,
    borderRadius: 12,
    backgroundColor: BrandColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitButtonDisabled: {
    opacity: 0.65,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontFamily: BrandFonts.semibold,
  },
});
