import Svg, { Line, Path, Polygon, Rect } from 'react-native-svg';

import { BrandColors } from '@/constants/theme';

interface IuGateIllustrationProps {
  width?: number;
  height?: number;
}

const DOME_FILL = '#F6C896';

/**
 * Minimalist flat vector illustration of the historic Istanbul University Beyazıt Gate.
 */
export function IuGateIllustration({
  width = 272,
  height = 150,
}: IuGateIllustrationProps) {
  return (
    <Svg
      width={width}
      height={height}
      viewBox="0 0 320 176"
      fill="none"
      accessible
      accessibilityRole="image"
      accessibilityLabel="İstanbul Üniversitesi tarihi giriş kapısı illüstrasyonu">
      {/* Semicircular dome behind central tower */}
      <Path
        d="M 118 56 A 42 36 0 0 1 202 56 Z"
        fill={DOME_FILL}
      />

      {/* Flagpole stem extending up from behind the center merlon */}
      <Line
        x1="160"
        y1="44"
        x2="160"
        y2="4"
        stroke={BrandColors.onPrimary}
        strokeWidth="3.5"
        strokeLinecap="round"
      />

      {/* Orange pennant flag */}
      <Polygon
        points="161,4 185,10 161,16"
        fill={BrandColors.accent}
      />

      {/* Left and right side wings */}
      <Rect
        x="28"
        y="112"
        width="264"
        height="53"
        fill={BrandColors.onPrimary}
      />

      {/* Central tower main body */}
      <Rect
        x="108"
        y="52"
        width="104"
        height="113"
        fill={BrandColors.onPrimary}
      />

      {/* Five battlements (merlons) along top of central tower */}
      <Rect x="108" y="41" width="12" height="12" fill={BrandColors.onPrimary} />
      <Rect x="131" y="41" width="12" height="12" fill={BrandColors.onPrimary} />
      <Rect x="154" y="41" width="12" height="12" fill={BrandColors.onPrimary} />
      <Rect x="177" y="41" width="12" height="12" fill={BrandColors.onPrimary} />
      <Rect x="200" y="41" width="12" height="12" fill={BrandColors.onPrimary} />

      {/* Central arched portal cutout */}
      <Path
        d="M 132 165 L 132 112 A 28 28 0 0 1 188 112 L 188 165 Z"
        fill={BrandColors.primary}
      />

      {/* Left wing arched windows */}
      <Path
        d="M 49 158 L 49 130 A 6.5 6.5 0 0 1 62 130 L 62 158 Z"
        fill={BrandColors.primary}
      />
      <Path
        d="M 70 158 L 70 130 A 6.5 6.5 0 0 1 83 130 L 83 158 Z"
        fill={BrandColors.primary}
      />

      {/* Right wing arched windows */}
      <Path
        d="M 237 158 L 237 130 A 6.5 6.5 0 0 1 250 130 L 250 158 Z"
        fill={BrandColors.primary}
      />
      <Path
        d="M 258 158 L 258 130 A 6.5 6.5 0 0 1 271 130 L 271 158 Z"
        fill={BrandColors.primary}
      />

      {/* Ground baseline */}
      <Line
        x1="12"
        y1="166"
        x2="308"
        y2="166"
        stroke={BrandColors.onPrimary}
        strokeWidth="5.5"
        strokeLinecap="round"
      />
    </Svg>
  );
}
