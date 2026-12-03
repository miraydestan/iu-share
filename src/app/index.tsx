import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { type ComponentRef, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LoginBrandHeader } from '@/components/auth/login-brand-header';
import { BrandColors, BrandCopy, BrandFonts } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { getErrorMessage } from '@/services/api-error';
import { validateEmailSyntax } from '@/utils/auth-validation';

const CONTENT_MAX_WIDTH = 440;
const INPUT_BORDER_COLOR = '#DDD6CA';
const INPUT_PLACEHOLDER_COLOR = '#73706A';
const MUTED_CAPTION_COLOR = '#6C6E73';

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const params = useLocalSearchParams<{ email?: string; verified?: string; reset?: string }>();
  const { login } = useAuth();
  const passwordInputRef = useRef<ComponentRef<typeof TextInput>>(null);

  const paramEmail = typeof params.email === 'string' ? params.email : '';
  const routeBannerKey =
    params.verified === '1'
      ? `verified:${paramEmail}`
      : params.reset === '1'
      ? `reset:${paramEmail}`
      : null;

  const [emailDraft, setEmailDraft] = useState<string | null>(null);
  const [password, setPassword] = useState('');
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

  const isCompactHeight = height < 720;
  const horizontalPadding = width < 360 ? 20 : 28;
  const hasBanner = Boolean(infoBanner || errorMessage);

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

      <KeyboardAvoidingView
        style={styles.keyboardAvoid}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}>
          <LoginBrandHeader
            topInset={insets.top}
            screenWidth={width}
            screenHeight={height}
            horizontalPadding={horizontalPadding}
            contentMaxWidth={CONTENT_MAX_WIDTH}
          />

          <View
            style={[
              styles.sheetContainer,
              {
                paddingHorizontal: horizontalPadding,
                paddingTop: isCompactHeight ? 26 : 36,
                paddingBottom: Math.max(insets.bottom + 24, 32),
              },
            ]}>
            <View style={styles.sheetInner}>
              <View
                style={[
                  styles.sloganContainer,
                  {
                    marginBottom: hasBanner ? 18 : isCompactHeight ? 24 : 34,
                  },
                ]}>
                <Text style={[styles.sloganPrimary, isCompactHeight && styles.sloganCompact]}>
                  {BrandCopy.sloganLine1}
                </Text>
                <Text style={[styles.sloganAccent, isCompactHeight && styles.sloganCompact]}>
                  {BrandCopy.sloganLine2}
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

              <View
                style={[
                  styles.inputWrapper,
                  isEmailFocused && styles.inputWrapperFocused,
                ]}>
                <TextInput
                  style={styles.textInput}
                  placeholder="Öğrenci e-postası (@ogr.iu.edu.tr)"
                  placeholderTextColor={INPUT_PLACEHOLDER_COLOR}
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
                  returnKeyType="next"
                  onSubmitEditing={() => passwordInputRef.current?.focus()}
                />
              </View>

              <View
                style={[
                  styles.inputWrapper,
                  styles.passwordWrapper,
                  isPasswordFocused && styles.inputWrapperFocused,
                ]}>
                <TextInput
                  ref={passwordInputRef}
                  style={styles.textInput}
                  placeholder="Şifre"
                  placeholderTextColor={INPUT_PLACEHOLDER_COLOR}
                  value={password}
                  onChangeText={(text) => {
                    setPassword(text);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  onFocus={() => setIsPasswordFocused(true)}
                  onBlur={() => setIsPasswordFocused(false)}
                  secureTextEntry
                  autoCapitalize="none"
                  autoComplete="password"
                  editable={!isSubmitting}
                  onSubmitEditing={() => void handleLogin()}
                  returnKeyType="done"
                />
              </View>

              <TouchableOpacity
                style={[styles.loginButton, isSubmitting && styles.loginButtonDisabled]}
                activeOpacity={0.86}
                onPress={() => void handleLogin()}
                disabled={isSubmitting}
                accessibilityRole="button"
                accessibilityLabel="Giriş yap">
                {isSubmitting ? (
                  <ActivityIndicator color={BrandColors.primary} />
                ) : (
                  <Text style={styles.loginButtonText}>Giriş yap</Text>
                )}
              </TouchableOpacity>

              <View style={styles.signupContainer}>
                <Text style={styles.signupText}>Hesabın yok mu? </Text>
                <TouchableOpacity
                  onPress={() => router.push('/register')}
                  activeOpacity={0.7}
                  disabled={isSubmitting}>
                  <Text style={styles.signupLink}>Kayıt ol</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.footerText}>
                Sadece İstanbul Üniversitesi e-posta{'\n'}adresiyle kayıt olunabilir.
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
    backgroundColor: BrandColors.primary,
  },
  keyboardAvoid: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  sheetContainer: {
    flex: 1,
    width: '100%',
    backgroundColor: BrandColors.background,
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
  },
  sheetInner: {
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
    alignSelf: 'center',
  },
  sloganContainer: {
    alignItems: 'flex-start',
  },
  sloganPrimary: {
    fontSize: 27,
    lineHeight: 34,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
    letterSpacing: -0.5,
  },
  sloganAccent: {
    fontSize: 27,
    lineHeight: 34,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.accent,
    letterSpacing: -0.5,
  },
  sloganCompact: {
    fontSize: 24,
    lineHeight: 30,
  },
  infoBanner: {
    backgroundColor: BrandColors.successSoft,
    borderWidth: 1,
    borderColor: BrandColors.successBorder,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 14,
  },
  infoBannerText: {
    fontSize: 12.5,
    fontFamily: BrandFonts.medium,
    color: '#065F46',
    lineHeight: 18,
  },
  errorBanner: {
    backgroundColor: BrandColors.dangerSoft,
    borderWidth: 1,
    borderColor: BrandColors.dangerBorder,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 14,
  },
  errorBannerText: {
    fontSize: 12.5,
    fontFamily: BrandFonts.medium,
    color: '#991B1B',
    lineHeight: 18,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: BrandColors.surface,
    borderWidth: 1.5,
    borderColor: INPUT_BORDER_COLOR,
    borderRadius: 15,
    paddingHorizontal: 18,
    height: 54,
  },
  passwordWrapper: {
    marginTop: 14,
  },
  inputWrapperFocused: {
    borderColor: BrandColors.primary,
  },
  textInput: {
    flex: 1,
    fontSize: 15,
    fontFamily: BrandFonts.medium,
    color: BrandColors.primary,
    paddingVertical: 0,
  },
  loginButton: {
    backgroundColor: BrandColors.accent,
    height: 54,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 22,
  },
  loginButtonDisabled: {
    opacity: 0.7,
  },
  loginButtonText: {
    color: BrandColors.primary,
    fontSize: 16.5,
    fontFamily: BrandFonts.semibold,
    letterSpacing: -0.1,
  },
  signupContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 22,
  },
  signupText: {
    fontSize: 13.5,
    fontFamily: BrandFonts.medium,
    color: MUTED_CAPTION_COLOR,
  },
  signupLink: {
    fontSize: 13.5,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
  footerText: {
    marginTop: 18,
    fontSize: 12.5,
    lineHeight: 18,
    fontFamily: BrandFonts.medium,
    color: MUTED_CAPTION_COLOR,
    textAlign: 'center',
  },
});
