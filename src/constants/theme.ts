/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const BrandColors = {
  primary: '#1F3A5F',
  primaryDark: '#162B47',
  primarySoft: '#EBF0F6',
  accent: '#F2994A',
  accentSoft: '#FDF1E4',
  accentText: '#C26A1B',
  background: '#FAF6EF',
  surface: '#FFFFFF',
  surfaceMuted: '#F3ECE1',
  border: '#E5DDD0',
  borderSubtle: '#EFE8DC',
  text: '#1F3A5F',
  textBody: '#2D3748',
  textMuted: '#64748B',
  placeholder: '#94A3B8',
  onPrimary: '#FAF6EF',
  onAccent: '#FFFFFF',
  danger: '#DC2626',
  dangerSoft: '#FEF2F2',
  dangerBorder: '#FECACA',
  success: '#059669',
  successSoft: '#ECFDF5',
  successBorder: '#A7F3D0',
} as const;

export const BrandFonts = {
  medium: 'Poppins_500Medium',
  semibold: 'Poppins_600SemiBold',
} as const;

export const BrandCopy = {
  name: 'Vefalaş',
  prefix: 'Vefa',
  suffix: 'laş',
  sloganLine1: 'Al, Sat, Paylaş.',
  sloganLine2: 'Kampüste buluş.',
  slogan: 'Al, Sat, Paylaş. Kampüste buluş.',
} as const;

export const Colors = {
  light: {
    text: BrandColors.text,
    background: BrandColors.background,
    backgroundElement: BrandColors.surfaceMuted,
    backgroundSelected: BrandColors.primarySoft,
    textSecondary: BrandColors.textMuted,
  },
  dark: {
    text: '#FAF6EF',
    background: '#111C2D',
    backgroundElement: '#1B2A42',
    backgroundSelected: '#253957',
    textSecondary: '#B0B4BA',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
