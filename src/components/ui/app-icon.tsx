import { MaterialSymbols_400Regular_Filled } from '@expo-google-fonts/material-symbols/400Regular_Filled';
import { loadAsync } from 'expo-font';
import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols';
import { Platform, type StyleProp, type ViewStyle } from 'react-native';

const FILLED_WEIGHT = {
  name: 'MaterialSymbols_400Regular_Filled',
  font: MaterialSymbols_400Regular_Filled,
};

// Preload filled symbol font on client runtimes (skip during web static SSR)
if (Platform.OS !== 'web' || typeof window !== 'undefined') {
  loadAsync({
    [FILLED_WEIGHT.name]: FILLED_WEIGHT.font,
  }).catch(() => {});
}

export type AppIconName =
  | 'tag'
  | 'key'
  | 'book'
  | 'laptop'
  | 'shirt'
  | 'home'
  | 'school'
  | 'package'
  | 'sparkles'
  | 'heart'
  | 'heart.fill'
  | 'bell'
  | 'search'
  | 'clock'
  | 'location'
  | 'user'
  | 'chat'
  | 'plus'
  | 'handshake'
  | 'close'
  | 'arrow.left'
  | 'wave'
  | 'info'
  | 'sliders-horizontal'
  | 'arrow-up-down'
  | 'chevron.down'
  | 'chevron.right'
  | 'send'
  | 'reply'
  | 'check'
  | 'shield'
  | 'logout'
  | 'sliders'
  | 'edit'
  | 'trash'
  | 'photo'
  | 'star'
  | 'star.fill'
  | 'block';

interface IconConfig {
  ios: SFSymbol;
  android: AndroidSymbol;
  web: AndroidSymbol;
}

const ICON_MAPPING: Record<AppIconName, IconConfig> = {
  tag: { ios: 'tag', android: 'sell', web: 'sell' },
  block: { ios: 'nosign', android: 'block', web: 'block' },
  key: { ios: 'key', android: 'key', web: 'key' },
  book: { ios: 'book', android: 'book', web: 'book' },
  laptop: { ios: 'laptopcomputer', android: 'laptop', web: 'laptop' },
  shirt: { ios: 'tshirt', android: 'checkroom', web: 'checkroom' },
  home: { ios: 'house', android: 'home', web: 'home' },
  school: { ios: 'graduationcap', android: 'school', web: 'school' },
  package: { ios: 'shippingbox', android: 'inventory_2', web: 'inventory_2' },
  sparkles: { ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' },
  heart: { ios: 'heart', android: 'favorite_border', web: 'favorite_border' },
  'heart.fill': { ios: 'heart.fill', android: 'favorite', web: 'favorite' },
  bell: { ios: 'bell', android: 'notifications', web: 'notifications' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  clock: { ios: 'clock', android: 'schedule', web: 'schedule' },
  location: { ios: 'mappin.and.ellipse', android: 'location_on', web: 'location_on' },
  user: { ios: 'person', android: 'person', web: 'person' },
  chat: { ios: 'bubble.left', android: 'chat_bubble_outline', web: 'chat_bubble_outline' },
  plus: { ios: 'plus', android: 'add', web: 'add' },
  handshake: { ios: 'hands.and.sparkles', android: 'handshake', web: 'handshake' },
  close: { ios: 'xmark', android: 'close', web: 'close' },
  'arrow.left': { ios: 'arrow.left', android: 'arrow_back', web: 'arrow_back' },
  info: { ios: 'info.circle', android: 'info', web: 'info' },
  wave: { ios: 'hand.wave', android: 'waving_hand', web: 'waving_hand' },
  'sliders-horizontal': { ios: 'slider.horizontal.3', android: 'tune', web: 'tune' },
  'arrow-up-down': { ios: 'arrow.up.arrow.down', android: 'swap_vert', web: 'swap_vert' },
  'chevron.down': { ios: 'chevron.down', android: 'keyboard_arrow_down', web: 'keyboard_arrow_down' },
  'chevron.right': { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  send: { ios: 'paperplane.fill', android: 'send', web: 'send' },
  reply: { ios: 'arrowshape.turn.up.left', android: 'reply', web: 'reply' },
  check: { ios: 'checkmark', android: 'check', web: 'check' },
  shield: { ios: 'shield', android: 'shield', web: 'shield' },
  logout: { ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' },
  sliders: { ios: 'slider.horizontal.3', android: 'tune', web: 'tune' },
  edit: { ios: 'pencil', android: 'edit', web: 'edit' },
  trash: { ios: 'trash', android: 'delete', web: 'delete' },
  photo: { ios: 'photo', android: 'image', web: 'image' },
  star: { ios: 'star', android: 'star_border', web: 'star_border' },
  'star.fill': { ios: 'star.fill', android: 'star', web: 'star' },
};

interface AppIconProps {
  name: AppIconName | string;
  size?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
}

export function AppIcon({ name, size = 18, color = '#0A2540', style }: AppIconProps) {
  const config = ICON_MAPPING[name as AppIconName] ?? ICON_MAPPING.package;
  const isFilled = name === 'heart.fill' || (typeof name === 'string' && name.endsWith('.fill'));

  return (
    <SymbolView
      key={isFilled ? 'filled' : 'regular'}
      name={{
        ios: config.ios,
        android: config.android,
        web: config.web,
      }}
      weight={
        isFilled
          ? {
              ios: 'regular',
              android: FILLED_WEIGHT,
            }
          : undefined
      }
      size={size}
      tintColor={color}
      style={style}
    />
  );
}
