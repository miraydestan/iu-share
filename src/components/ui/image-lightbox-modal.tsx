import { Image } from 'expo-image';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  Modal,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/ui/app-icon';
import { BrandFonts } from '@/constants/theme';

export interface LightboxImageItem {
  id: string;
  source: { uri: string; headers?: Record<string, string> };
  accessibilityLabel?: string;
}

interface ImageLightboxModalProps {
  visible: boolean;
  images: LightboxImageItem[];
  initialIndex?: number;
  onClose: () => void;
}

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

export function ImageLightboxModal({
  visible,
  images,
  initialIndex = 0,
  onClose,
}: ImageLightboxModalProps) {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const clampedInitial = Math.max(0, Math.min(initialIndex, Math.max(images.length - 1, 0)));
  const sessionKey = `${visible ? '1' : '0'}:${clampedInitial}:${images.length}`;
  const [swipedState, setSwipedState] = useState<{ key: string; index: number } | null>(null);
  const activeIndex = swipedState?.key === sessionKey ? swipedState.index : clampedInitial;

  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => {
      scrollRef.current?.scrollTo({ x: clampedInitial * SCREEN_WIDTH, animated: false });
    }, 0);
    return () => clearTimeout(timer);
  }, [visible, clampedInitial]);

  const handleMomentumScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetX = event.nativeEvent.contentOffset.x;
    const index = Math.round(offsetX / SCREEN_WIDTH);
    if (index >= 0 && index < images.length) {
      setSwipedState({ key: sessionKey, index });
    }
  };

  if (!visible || images.length === 0) {
    return null;
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.topBar, { paddingTop: Math.max(insets.top + 10, 22) }]}>
          {images.length > 1 ? (
            <View style={styles.counterPill}>
              <Text style={styles.counterText}>
                {activeIndex + 1} / {images.length}
              </Text>
            </View>
          ) : (
            <View />
          )}

          <TouchableOpacity
            style={styles.closeButton}
            onPress={onClose}
            activeOpacity={0.8}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel="Görseli kapat">
            <AppIcon name="close" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        <ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={handleMomentumScrollEnd}
          contentContainerStyle={styles.scrollContent}>
          {images.map((item) => (
            <View key={item.id} style={styles.slide}>
              <Image
                source={item.source}
                style={styles.fullImage}
                contentFit="contain"
                accessibilityLabel={item.accessibilityLabel ?? 'İlan fotoğrafı'}
              />
            </View>
          ))}
        </ScrollView>

        {images.length > 1 && (
          <View style={[styles.dotsRow, { paddingBottom: Math.max(insets.bottom + 16, 24) }]}>
            {images.map((item, idx) => (
              <View
                key={item.id}
                style={[styles.dot, idx === activeIndex && styles.dotActive]}
              />
            ))}
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 20, 35, 0.96)',
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  counterPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  counterText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontFamily: BrandFonts.semibold,
  },
  closeButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    alignItems: 'center',
  },
  slide: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  fullImage: {
    width: SCREEN_WIDTH - 20,
    height: SCREEN_HEIGHT * 0.78,
  },
  dotsRow: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: 'rgba(255, 255, 255, 0.35)',
  },
  dotActive: {
    width: 20,
    backgroundColor: '#F2994A',
  },
});
