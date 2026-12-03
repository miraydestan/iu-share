import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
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
import { BrandColors, BrandFonts } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { getErrorMessage } from '@/services/api-error';
import {
  validateEmailSyntax,
  validateOtpCode,
  validateStrongPassword,
} from '@/utils/auth-validation';

const RESEND_COOLDOWN_SECONDS = 60;

export default function ForgotPasswordScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ email?: string }>();
  const { forgotPassword, resetPassword } = useAuth();

  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [email, setEmail] = useState(typeof params.email === 'string' ? params.email : '');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  const handleRequestCode = async () => {
    if (isSubmitting || cooldownSeconds > 0) return;
    setErrorMessage(null);
    setInfoMessage(null);

    const emailError = validateEmailSyntax(email);
    if (emailError) {
      setErrorMessage(emailError);
      return;
    }

    setIsSubmitting(true);
    try {
      await forgotPassword(email);
      setStep('reset');
      setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
      setInfoMessage(
        'Eğer bu adrese bağlı doğrulanmış bir hesap varsa 6 haneli şifre sıfırlama kodu gönderildi.'
      );
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Şifre sıfırlama kodu gönderilemedi.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetPassword = async () => {
    if (isSubmitting) return;
    setErrorMessage(null);

    const emailError = validateEmailSyntax(email);
    if (emailError) {
      setErrorMessage(emailError);
      return;
    }

    const codeError = validateOtpCode(code);
    if (codeError) {
      setErrorMessage(codeError);
      return;
    }

    const passwordError = validateStrongPassword(newPassword, email);
    if (passwordError) {
      setErrorMessage(passwordError);
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage('Yeni şifre ve tekrarı eşleşmiyor.');
      return;
    }

    setIsSubmitting(true);
    try {
      await resetPassword(email, code, newPassword);
      router.replace({
        pathname: '/',
        params: { email: email.trim().toLowerCase(), reset: '1' },
      });
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Şifre sıfırlama işlemi başarısız oldu.'));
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
            <Text style={styles.topBarTitle}>Şifre Sıfırlama</Text>
            <View style={styles.topBarSpacer} />
          </View>

          <View style={styles.cardContainer}>
            <Text style={styles.cardTitle}>
              {step === 'request' ? 'Sıfırlama Kodu İste' : 'Yeni Şifre Belirle'}
            </Text>
            <Text style={styles.cardSubtitle}>
              {step === 'request'
                ? 'Kayıtlı ve doğrulanmış üniversite e-posta adresinizi girin.'
                : 'E-postanıza gelen 6 haneli kodu ve yeni şifrenizi girin. İşlem sonrası tüm açık oturumlar kapatılır.'}
            </Text>

            {infoMessage && (
              <View style={styles.infoBanner}>
                <Text style={styles.infoBannerText}>{infoMessage}</Text>
              </View>
            )}

            {errorMessage && (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{errorMessage}</Text>
              </View>
            )}

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Üniversite E-postası</Text>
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
            </View>

            {step === 'reset' && (
              <>
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>6 Haneli Sıfırlama Kodu</Text>
                  <View style={styles.inputWrapper}>
                    <TextInput
                      style={[styles.textInput, styles.otpInput]}
                      placeholder="000000"
                      placeholderTextColor="#94A3B8"
                      value={code}
                      onChangeText={(text) => setCode(text.replace(/\D/g, '').slice(0, 6))}
                      keyboardType="number-pad"
                      maxLength={6}
                      editable={!isSubmitting}
                    />
                  </View>
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Yeni Şifre</Text>
                  <View style={styles.inputWrapper}>
                    <TextInput
                      style={styles.textInput}
                      placeholder="En az 8 karakter, büyük/küçük harf, rakam ve sembol"
                      placeholderTextColor="#94A3B8"
                      value={newPassword}
                      onChangeText={setNewPassword}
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
                  <Text style={styles.inputLabel}>Yeni Şifre Tekrar</Text>
                  <View style={styles.inputWrapper}>
                    <TextInput
                      style={styles.textInput}
                      placeholder="Yeni şifrenizi tekrar girin"
                      placeholderTextColor="#94A3B8"
                      value={confirmPassword}
                      onChangeText={setConfirmPassword}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      editable={!isSubmitting}
                    />
                  </View>
                </View>
              </>
            )}

            {step === 'request' ? (
              <>
                <TouchableOpacity
                  style={[styles.primaryButton, isSubmitting && styles.buttonDisabled]}
                  activeOpacity={0.88}
                  onPress={() => void handleRequestCode()}
                  disabled={isSubmitting}>
                  {isSubmitting ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryButtonText}>Sıfırlama Kodu Gönder</Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.textLinkButton}
                  onPress={() => setStep('reset')}
                  disabled={isSubmitting}>
                  <Text style={styles.textLinkLabel}>Zaten kodum var, yeni şifre belirle</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <TouchableOpacity
                  style={[styles.primaryButton, isSubmitting && styles.buttonDisabled]}
                  activeOpacity={0.88}
                  onPress={() => void handleResetPassword()}
                  disabled={isSubmitting}>
                  {isSubmitting ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryButtonText}>Şifremi Güncelle</Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.secondaryButton,
                    (cooldownSeconds > 0 || isSubmitting) && styles.buttonDisabled,
                  ]}
                  activeOpacity={0.8}
                  onPress={() => void handleRequestCode()}
                  disabled={cooldownSeconds > 0 || isSubmitting}>
                  <Text style={styles.secondaryButtonText}>
                    {cooldownSeconds > 0
                      ? `Yeni Kod Gönder (${cooldownSeconds} sn)`
                      : 'Sıfırlama Kodunu Tekrar Gönder'}
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BrandColors.primaryDark,
  },
  backdropOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(20, 39, 66, 0.78)',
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
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderRadius: 24,
    paddingHorizontal: 22,
    paddingVertical: 24,
  },
  cardTitle: {
    fontSize: 21,
    fontWeight: '700',
    color: '#0F172A',
  },
  cardSubtitle: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 4,
    marginBottom: 16,
    lineHeight: 19,
  },
  infoBanner: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 12,
    padding: 10,
    marginBottom: 14,
  },
  infoBannerText: {
    fontSize: 12.5,
    color: '#065F46',
    fontWeight: '600',
    lineHeight: 18,
  },
  errorBanner: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    padding: 10,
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
  otpInput: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: 8,
    textAlign: 'center',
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
  primaryButton: {
    backgroundColor: BrandColors.accent,
    height: 50,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 6,
  },
  secondaryButton: {
    backgroundColor: BrandColors.background,
    borderWidth: 1,
    borderColor: BrandColors.border,
    height: 46,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 12,
  },
  secondaryButtonText: {
    color: BrandColors.primary,
    fontSize: 13.5,
    fontFamily: BrandFonts.semibold,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontFamily: BrandFonts.semibold,
  },
  textLinkButton: {
    alignItems: 'center',
    marginTop: 16,
  },
  textLinkLabel: {
    fontSize: 13,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
});
