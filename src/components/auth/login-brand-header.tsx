import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { IuGateIllustration } from '@/components/auth/iu-gate-illustration';
import { BrandWordmark } from '@/components/ui/brand-wordmark';

interface LoginBrandHeaderProps {
  topInset: number;
  screenWidth: number;
  screenHeight: number;
  horizontalPadding: number;
  contentMaxWidth: number;
}

/**
 * Top navy brand header featuring the Vefalaş logo row and the Istanbul University gate illustration.
 */
export function LoginBrandHeader({
  topInset,
  screenWidth,
  screenHeight,
  horizontalPadding,
  contentMaxWidth,
}: LoginBrandHeaderProps) {
  const isCompactHeight = screenHeight < 720;
  const isVeryCompactHeight = screenHeight < 640;

  const iconSize = isCompactHeight ? 42 : 46;
  const wordmarkSize = isCompactHeight ? 26 : 28;
  const maxIllustrationWidth = isVeryCompactHeight ? 210 : isCompactHeight ? 245 : 300;
  const illustrationWidth = Math.min(screenWidth - horizontalPadding * 2, maxIllustrationWidth);
  const illustrationHeight = Math.round(illustrationWidth * (176 / 320));

  const paddingTop = Math.max(topInset + (isCompactHeight ? 12 : 20), isCompactHeight ? 28 : 42);
  const brandRowMarginBottom = isVeryCompactHeight ? 14 : isCompactHeight ? 20 : 28;
  const paddingBottom = isVeryCompactHeight ? 18 : isCompactHeight ? 24 : 32;

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop,
          paddingBottom,
          paddingHorizontal: horizontalPadding,
        },
      ]}>
      <View style={[styles.inner, { maxWidth: contentMaxWidth }]}>
        <View style={[styles.brandRow, { marginBottom: brandRowMarginBottom }]}>
          <Image
            source={require('@/assets/images/symbol-dark-bg.png')}
            style={[
              styles.brandSymbol,
              {
                width: iconSize,
                height: iconSize,
                borderRadius: Math.round(iconSize * 0.28),
              },
            ]}
            contentFit="contain"
          />
          <BrandWordmark size={wordmarkSize} variant="darkBg" style={styles.wordmark} />
        </View>

        <View style={styles.illustrationWrapper}>
          <IuGateIllustration width={illustrationWidth} height={illustrationHeight} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    alignItems: 'center',
  },
  inner: {
    width: '100%',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  brandSymbol: {
    overflow: 'hidden',
  },
  wordmark: {
    letterSpacing: -0.5,
  },
  illustrationWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
