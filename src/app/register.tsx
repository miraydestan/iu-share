import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import {
  ActivityIndicator,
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
import { ACTIVE_TERMS_VERSION, openLegalUrl } from '@/constants/legal';
import { BrandColors, BrandFonts } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { getErrorMessage } from '@/services/api-error';
import {
  formatBirthDateInput,
  validateAdultBirthDate,
  validateStrongPassword,
  validateUniversityEmail,
} from '@/utils/auth-validation';

export default function RegisterScreen() {
  const insets = useSafeAreaInsets();
  const { register } = useAuth();

  const [fullName, setFullName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [faculty, setFaculty] = useState('');
  const [department, setDepartment] = useState('');
  const [grade, setGrade] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  const handleRegister = async () => {
    if (isSubmitting) return;
    setErrorMessage(null);

    const trimmedName = fullName.trim();
    if (trimmedName.length < 2 || trimmedName.length > 120) {
      setErrorMessage('Ad ve soyad 2 ile 120 karakter arasında olmalıdır.');
      return;
    }

    const birthDateResult = validateAdultBirthDate(birthDate);
    if (birthDateResult.error || !birthDateResult.isoDate) {
      setErrorMessage(birthDateResult.error ?? 'Geçerli bir doğum tarihi girin.');
      return;
    }

    const emailError = validateUniversityEmail(email);
    if (emailError) {
      setErrorMessage(emailError);
      return;
    }

    const passwordError = validateStrongPassword(password, email);
    if (passwordError) {
      setErrorMessage(passwordError);
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage('Şifre ve şifre tekrarı birbiriyle eşleşmiyor.');
      return;
    }

    if (faculty.trim().length > 150) {
      setErrorMessage('Fakülte adı 150 karakteri geçemez.');
      return;
    }

    if (department.trim().length > 150) {
      setErrorMessage('Bölüm adı 150 karakteri geçemez.');
      return;
    }

    if (grade.trim().length > 50) {
      setErrorMessage('Sınıf bilgisi 50 karakteri geçemez.');
      return;
    }

    if (!acceptedTerms) {
      setErrorMessage('Kayıt olabilmek için Kullanım Koşulları’nı okuyup kabul etmelisiniz.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await register({
        fullName: trimmedName,
        birthDate: birthDateResult.isoDate,
        email: email.trim(),
        password,
        faculty: faculty.trim() || null,
        department: department.trim() || null,
        grade: grade.trim() || null,
        acceptedTermsVersion: ACTIVE_TERMS_VERSION,
      });

      router.replace({
        pathname: '/verify-email',
        params: {
          email: response.email,
          fromRegister: '1',
        },
      });
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Kayıt işlemi tamamlanamadı.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      <Image
        source={require('@/assets/images/iu-gate.jpg')}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
      />
      <View style={styles.backdropOverlay} />

      <KeyboardAvoidingView
        style={styles.keyboardAvoid}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingTop: Math.max(insets.top + 12, 24),
              paddingBottom: Math.max(insets.bottom + 24, 32),
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.topBar}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={handleBack}
              activeOpacity={0.75}
              accessibilityLabel="Geri Dön">
              <AppIcon name="arrow.left" size={18} color="#FFFFFF" />
            </TouchableOpacity>
            <Text style={styles.topBarTitle}>Hesap Oluştur</Text>
            <View style={styles.topBarSpacer} />
          </View>

          <View style={styles.cardContainer}>
            <Text style={styles.cardTitle}>
              Vefa<Text style={styles.cardTitleAccent}>laş</Text>&apos;a Katıl
            </Text>
            <Text style={styles.cardSubtitle}>
              İstanbul Üniversitesi e-posta adresinle kayıt ol ve e-postanı doğrula
            </Text>

            {errorMessage && (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{errorMessage}</Text>
              </View>
            )}

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Ad Soyad *</Text>
              <View style={styles.inputWrapper}>
                <TextInput
                  style={styles.textInput}
                  placeholder="Örn: Deniz Yılmaz"
                  placeholderTextColor="#94A3B8"
                  value={fullName}
                  onChangeText={setFullName}
                  autoCapitalize="words"
                  editable={!isSubmitting}
                />
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Doğum Tarihi *</Text>
              <View style={styles.inputWrapper}>
                <TextInput
                  style={styles.textInput}
                  placeholder="GG.AA.YYYY (Örn: 15.05.2004)"
                  placeholderTextColor="#94A3B8"
                  value={birthDate}
                  onChangeText={(text) => setBirthDate(formatBirthDateInput(text))}
                  keyboardType="number-pad"
                  maxLength={10}
                  editable={!isSubmitting}
                />
              </View>
              <Text style={styles.fieldHint}>
                Vefalaş&apos;a yalnızca 18 yaşını doldurmuş kişiler üye olabilir.
              </Text>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Üniversite E-postası *</Text>
              <View style={styles.inputWrapper}>
                <TextInput
                  style={styles.textInput}
                  placeholder="ad.soyad@ogr.iu.edu.tr"
                  placeholderTextColor="#94A3B8"
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!isSubmitting}
                />
              </View>
              <Text style={styles.fieldHint}>
                Yalnızca ASCII karakterli @ogr.iu.edu.tr veya @istanbul.edu.tr
              </Text>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Şifre *</Text>
              <View style={styles.inputWrapper}>
                <TextInput
                  style={styles.textInput}
                  placeholder="En az 8 karakter, büyük/küçük harf, rakam ve sembol"
                  placeholderTextColor="#94A3B8"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  editable={!isSubmitting}
                />
                <TouchableOpacity
                  style={styles.eyeButton}
                  onPress={() => setShowPassword(!showPassword)}>
                  <Text style={styles.eyeButtonText}>
                    {showPassword ? 'Gizle' : 'Göster'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Şifre Tekrar *</Text>
              <View style={styles.inputWrapper}>
                <TextInput
                  style={styles.textInput}
                  placeholder="Şifrenizi tekrar girin"
                  placeholderTextColor="#94A3B8"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry={!showConfirmPassword}
                  autoCapitalize="none"
                  editable={!isSubmitting}
                />
                <TouchableOpacity
                  style={styles.eyeButton}
                  onPress={() => setShowConfirmPassword(!showConfirmPassword)}>
                  <Text style={styles.eyeButtonText}>
                    {showConfirmPassword ? 'Gizle' : 'Göster'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.optionalDivider}>
              <Text style={styles.optionalDividerText}>İsteğe Bağlı Akademik Bilgiler</Text>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Fakülte</Text>
              <View style={styles.inputWrapper}>
                <TextInput
                  style={styles.textInput}
                  placeholder="Örn: İktisat Fakültesi"
                  placeholderTextColor="#94A3B8"
                  value={faculty}
                  onChangeText={setFaculty}
                  editable={!isSubmitting}
                />
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Bölüm</Text>
              <View style={styles.inputWrapper}>
                <TextInput
                  style={styles.textInput}
                  placeholder="Örn: Yönetim Bilişim Sistemleri"
                  placeholderTextColor="#94A3B8"
                  value={department}
                  onChangeText={setDepartment}
                  editable={!isSubmitting}
                />
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Sınıf</Text>
              <View style={styles.inputWrapper}>
                <TextInput
                  style={styles.textInput}
                  placeholder="Örn: 3. Sınıf"
                  placeholderTextColor="#94A3B8"
                  value={grade}
                  onChangeText={setGrade}
                  editable={!isSubmitting}
                />
              </View>
            </View>

            <View style={styles.legalSection}>
              <View style={styles.termsRow}>
                <TouchableOpacity
                  style={[styles.checkbox, acceptedTerms && styles.checkboxChecked]}
                  activeOpacity={0.8}
                  onPress={() => {
                    setAcceptedTerms((prev) => !prev);
                    setErrorMessage(null);
                  }}
                  disabled={isSubmitting}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: acceptedTerms }}
                  accessibilityLabel="Kullanım Koşullarını okudum ve kabul ediyorum">
                  {acceptedTerms ? (
                    <AppIcon name="check" size={14} color="#FFFFFF" />
                  ) : null}
                </TouchableOpacity>
                <Text style={styles.termsText}>
                  <Text
                    style={styles.legalLink}
                    onPress={() => void openLegalUrl('terms')}>
                    Kullanım Koşulları
                  </Text>
                  &apos;nı (Sürüm {ACTIVE_TERMS_VERSION}) okudum ve kabul ediyorum.
                </Text>
              </View>

              <Text style={styles.infoLinksText}>
                Kişisel verilerinizin işlenmesine dair{' '}
                <Text
                  style={styles.legalLink}
                  onPress={() => void openLegalUrl('kvkk')}>
                  KVKK Aydınlatma Metni
                </Text>
                {' '}ve{' '}
                <Text
                  style={styles.legalLink}
                  onPress={() => void openLegalUrl('privacy')}>
                  Gizlilik Politikası
                </Text>
                &apos;nı inceleyebilirsiniz.
              </Text>
            </View>

            <TouchableOpacity
              style={[
                styles.primaryButton,
                (isSubmitting || !acceptedTerms) && styles.primaryButtonDisabled,
              ]}
              activeOpacity={0.88}
              onPress={() => void handleRegister()}
              disabled={isSubmitting}>
              {isSubmitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryButtonText}>Kayıt Ol ve Doğrulama Kodu Gönder</Text>
              )}
            </TouchableOpacity>

            <View style={styles.bottomLinkRow}>
              <Text style={styles.bottomLinkText}>Zaten hesabın var mı? </Text>
              <TouchableOpacity onPress={handleBack} disabled={isSubmitting}>
                <Text style={styles.bottomLinkAction}>Giriş Yap</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BrandColors.primary,
  },
  backdropOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(31, 58, 95, 0.76)',
  },
  keyboardAvoid: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center',
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  topBarSpacer: {
    width: 40,
  },
  cardContainer: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    backgroundColor: 'rgba(250, 246, 239, 0.97)',
    borderRadius: 24,
    paddingHorizontal: 22,
    paddingVertical: 24,
  },
  cardTitle: {
    fontSize: 22,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
  cardTitleAccent: {
    color: BrandColors.accent,
  },
  cardSubtitle: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 4,
    marginBottom: 16,
    lineHeight: 18,
  },
  errorBanner: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
  },
  errorBannerText: {
    fontSize: 12.5,
    color: '#991B1B',
    fontWeight: '600',
    lineHeight: 18,
  },
  inputGroup: {
    marginBottom: 14,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1E293B',
    marginBottom: 6,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 13,
    paddingHorizontal: 14,
    height: 48,
  },
  textInput: {
    flex: 1,
    fontSize: 14.5,
    color: '#0F172A',
    paddingVertical: 0,
  },
  fieldHint: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 4,
  },
  eyeButton: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  eyeButtonText: {
    fontSize: 12.5,
    color: '#0F4C81',
    fontWeight: '600',
  },
  optionalDivider: {
    marginTop: 4,
    marginBottom: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  optionalDividerText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  legalSection: {
    marginTop: 4,
    marginBottom: 8,
    gap: 10,
  },
  termsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: BrandColors.primary,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxChecked: {
    backgroundColor: BrandColors.primary,
  },
  termsText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    fontFamily: BrandFonts.medium,
    color: BrandColors.text,
  },
  infoLinksText: {
    fontSize: 12,
    lineHeight: 18,
    fontFamily: BrandFonts.medium,
    color: BrandColors.textMuted,
  },
  legalLink: {
    color: BrandColors.primary,
    fontFamily: BrandFonts.semibold,
    textDecorationLine: 'underline',
  },
  primaryButton: {
    backgroundColor: BrandColors.accent,
    height: 50,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  primaryButtonDisabled: {
    opacity: 0.7,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontFamily: BrandFonts.semibold,
  },
  bottomLinkRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 16,
  },
  bottomLinkText: {
    fontSize: 13,
    fontFamily: BrandFonts.medium,
    color: BrandColors.textMuted,
  },
  bottomLinkAction: {
    fontSize: 13,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
});
