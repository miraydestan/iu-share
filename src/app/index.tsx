import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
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

import { useAuth } from '@/context/auth-context';
import { getErrorMessage } from '@/services/api-error';
import { validateEmailSyntax } from '@/utils/auth-validation';

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ email?: string; verified?: string; reset?: string }>();
  const { login } = useAuth();

  const paramEmail = typeof params.email === 'string' ? params.email : '';
  const routeBannerKey =
    params.verified === '1'
      ? `verified:${paramEmail}`
      : params.reset === '1'
      ? `reset:${paramEmail}`
      : null;

  const [emailDraft, setEmailDraft] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isEmailFocused, setIsEmailFocused] = useState(false);
  const [isPasswordFocused, setIsPasswordFocused] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [dismissedBannerKey, setDismissedBannerKey] = useState<string | null>(null);

  const email = emailDraft ?? paramEmail;
  const infoBanner =
    routeBannerKey && dismissedBannerKey !== routeBannerKey
      ? params.verified === '1'
        ? 'E-posta adresiniz doğrulandı. Şimdi giriş yapabilirsiniz.'
        : 'Şifreniz başarıyla güncellendi. Yeni şifrenizle giriş yapabilirsiniz.'
      : null;

  const handleLogin = async () => {
    if (isSubmitting) return;

    setErrorMessage(null);
    if (routeBannerKey) {
      setDismissedBannerKey(routeBannerKey);
    }

    const emailError = validateEmailSyntax(email);
    if (emailError) {
      setErrorMessage(emailError);
      return;
    }

    if (!password) {
      setErrorMessage('Lütfen şifrenizi girin.');
      return;
    }

    setIsSubmitting(true);
    try {
      await login(email, password);
      // Stack.Protected automatically transitions to (tabs)/home once authenticated.
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Giriş yapılamadı. Lütfen bilgilerinizi kontrol edin.'));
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
        priority="high"
      />

      <View style={styles.backdropOverlay} />

      <KeyboardAvoidingView
        style={styles.keyboardAvoid}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingTop: Math.max(insets.top + 16, 32),
              paddingBottom: Math.max(insets.bottom + 20, 28),
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}>
          <View style={styles.headerContainer}>
            <View style={styles.universityBadge}>
              <Text style={styles.universityBadgeText}>İSTANBUL ÜNİVERSİTESİ • 1453</Text>
            </View>

            <Text style={styles.brandTitle}>IUShare</Text>
            <Text style={styles.brandTagline}>Al, sat, paylaş. Kampüste buluş.</Text>
          </View>

          <View style={styles.cardContainer}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>Hoş Geldiniz</Text>
              <Text style={styles.cardSubtitle}>
                İlanlara ve paylaşımlara erişmek için üniversite hesabınızla giriş yapın
              </Text>
            </View>

            {infoBanner && (
              <View style={styles.infoBanner}>
                <Text style={styles.infoBannerText}>{infoBanner}</Text>
              </View>
            )}

            {errorMessage && (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{errorMessage}</Text>
              </View>
            )}

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Üniversite E-postası</Text>
              <View
                style={[
                  styles.inputWrapper,
                  isEmailFocused && styles.inputWrapperFocused,
                ]}>
                <TextInput
                  style={styles.textInput}
                  placeholder="ad.soyad@ogr.iu.edu.tr"
                  placeholderTextColor="#94A3B8"
                  value={email}
                  onChangeText={(text) => {
                    setEmailDraft(text);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  onFocus={() => setIsEmailFocused(true)}
                  onBlur={() => setIsEmailFocused(false)}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  editable={!isSubmitting}
                />
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Şifre</Text>
              <View
                style={[
                  styles.inputWrapper,
                  isPasswordFocused && styles.inputWrapperFocused,
                ]}>
                <TextInput
                  style={[styles.textInput, styles.passwordInput]}
                  placeholder="Şifrenizi girin"
                  placeholderTextColor="#94A3B8"
                  value={password}
                  onChangeText={(text) => {
                    setPassword(text);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  onFocus={() => setIsPasswordFocused(true)}
                  onBlur={() => setIsPasswordFocused(false)}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  editable={!isSubmitting}
                  onSubmitEditing={() => void handleLogin()}
                  returnKeyType="done"
                />
                <TouchableOpacity
                  style={styles.eyeButton}
                  onPress={() => setShowPassword(!showPassword)}
                  activeOpacity={0.7}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                  <Text style={styles.eyeButtonText}>
                    {showPassword ? 'Gizle' : 'Göster'}
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.helperLinksRow}>
                <TouchableOpacity
                  onPress={() =>
                    router.push({
                      pathname: '/verify-email',
                      params: email.trim() ? { email: email.trim() } : {},
                    })
                  }
                  activeOpacity={0.7}
                  disabled={isSubmitting}>
                  <Text style={styles.secondaryLinkText}>E-posta Doğrula</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() =>
                    router.push({
                      pathname: '/forgot-password',
                      params: email.trim() ? { email: email.trim() } : {},
                    })
                  }
                  activeOpacity={0.7}
                  disabled={isSubmitting}>
                  <Text style={styles.forgotPasswordText}>Şifremi Unuttum</Text>
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity
              style={[styles.loginButton, isSubmitting && styles.loginButtonDisabled]}
              activeOpacity={0.88}
              onPress={() => void handleLogin()}
              disabled={isSubmitting}
              accessibilityLabel="Giriş Yap">
              {isSubmitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.loginButtonText}>Giriş Yap</Text>
              )}
            </TouchableOpacity>

            <View style={styles.signupContainer}>
              <Text style={styles.signupText}>Henüz hesabınız yok mu? </Text>
              <TouchableOpacity
                onPress={() => router.push('/register')}
                activeOpacity={0.7}
                disabled={isSubmitting}>
                <Text style={styles.signupLink}>Kayıt Ol</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.footerContainer}>
            <View style={styles.securityBadge}>
              <Text style={styles.securityText}>
                Sadece İstanbul Üniversitesi e-posta adresine sahip kullanıcılar kayıt olabilir.
              </Text>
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
    backgroundColor: '#091526',
  },
  backdropOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(7, 18, 38, 0.65)',
  },
  keyboardAvoid: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  headerContainer: {
    alignItems: 'center',
    marginBottom: 24,
  },
  universityBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    marginBottom: 12,
  },
  universityBadgeText: {
    color: '#F8FAFC',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  brandTitle: {
    fontSize: 40,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.8,
    textShadowColor: 'rgba(0, 0, 0, 0.4)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
  },
  brandTagline: {
    fontSize: 14,
    color: 'rgba(241, 245, 249, 0.9)',
    marginTop: 6,
    textAlign: 'center',
    fontWeight: '400',
    paddingHorizontal: 16,
  },
  cardContainer: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderRadius: 24,
    paddingHorizontal: 24,
    paddingVertical: 28,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.7)',
  },
  cardHeader: {
    marginBottom: 18,
  },
  cardTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  cardSubtitle: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 4,
    lineHeight: 18,
  },
  infoBanner: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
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
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1E293B',
    marginBottom: 6,
  },
  helperLinksRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
  },
  secondaryLinkText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  forgotPasswordText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F4C81',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 52,
  },
  inputWrapperFocused: {
    borderColor: '#0F4C81',
    backgroundColor: '#FFFFFF',
  },
  textInput: {
    flex: 1,
    fontSize: 15,
    color: '#0F172A',
    paddingVertical: 0,
  },
  passwordInput: {
    paddingRight: 8,
  },
  eyeButton: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  eyeButtonText: {
    fontSize: 13,
    color: '#0F4C81',
    fontWeight: '600',
  },
  loginButton: {
    backgroundColor: '#0A2540',
    height: 52,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
    shadowColor: '#0A2540',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  loginButtonDisabled: {
    opacity: 0.7,
  },
  loginButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  signupContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 18,
  },
  signupText: {
    fontSize: 13,
    color: '#64748B',
  },
  signupLink: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F4C81',
  },
  footerContainer: {
    marginTop: 24,
    alignItems: 'center',
    maxWidth: 420,
    alignSelf: 'center',
    width: '100%',
  },
  securityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  securityText: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '500',
    flexShrink: 1,
    textAlign: 'center',
  },
});
