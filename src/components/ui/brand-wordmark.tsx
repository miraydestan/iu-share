import { StyleSheet, Text, type TextStyle } from 'react-native';

import { BrandColors, BrandCopy, BrandFonts } from '@/constants/theme';

interface BrandWordmarkProps {
  size?: number;
  variant?: 'lightBg' | 'darkBg';
  style?: TextStyle;
}

export function BrandWordmark({
  size = 26,
  variant = 'lightBg',
  style,
}: BrandWordmarkProps) {
  const prefixColor = variant === 'darkBg' ? BrandColors.onPrimary : BrandColors.primary;

  return (
    <Text
      style={[
        styles.base,
        { fontSize: size, lineHeight: Math.round(size * 1.25), color: prefixColor },
        style,
      ]}
      accessibilityRole="header"
      accessibilityLabel={BrandCopy.name}>
      {BrandCopy.prefix}
      <Text style={styles.accent}>{BrandCopy.suffix}</Text>
    </Text>
  );
}

const styles = StyleSheet.create({
  base: {
    fontFamily: BrandFonts.semibold,
    letterSpacing: -0.4,
  },
  accent: {
    color: BrandColors.accent,
  },
});
