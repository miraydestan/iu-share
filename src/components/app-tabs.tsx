import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { AppIcon } from '@/components/ui/app-icon';
import { BrandColors, BrandFonts } from '@/constants/theme';
import { useMessaging } from '@/context/messaging-context';

type TabRouteName = 'home' | 'borrow-requests' | 'messages' | 'profile';

export default function AppTabs({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const { totalUnreadCount } = useMessaging();
  const activeRouteName = state.routes[state.index]?.name as TabRouteName | undefined;

  const handleTabPress = (routeName: TabRouteName) => {
    const targetRoute = state.routes.find((route) => route.name === routeName);
    if (!targetRoute) return;

    const isFocused = activeRouteName === routeName;
    const event = emitter.emit({
      type: 'tabPress',
      target: targetRoute.key,
      canPreventDefault: true,
    });

    if (!isFocused && !event.defaultPrevented) {
      navigateToTab(targetRoute.key);
    }
  };

  const handleCreateListing = () => {
    router.push('/create-listing');
  };

  const isWeb = Platform.OS === 'web';

  return (
    <View
      style={[
        styles.bottomNavContainer,
        { paddingBottom: Math.max(insets.bottom, 12) },
      ]}>
      <View style={[styles.bottomNavInner, isWeb && styles.bottomNavInnerWeb]}>
        {/* 1. Ana Sayfa */}
        <TouchableOpacity
          style={[styles.navItem, isWeb && styles.webPointer]}
          activeOpacity={0.7}
          onPress={() => handleTabPress('home')}
          accessibilityLabel="Ana Sayfa"
          accessibilityRole="tab"
          accessibilityState={{ selected: activeRouteName === 'home' }}>
          <View
            style={[
              styles.navIconWrapper,
              activeRouteName === 'home' && styles.navIconWrapperActive,
            ]}>
            <AppIcon
              name="home"
              size={20}
              color={activeRouteName === 'home' ? BrandColors.primary : BrandColors.textMuted}
            />
          </View>
          <Text
            style={[
              styles.navLabel,
              activeRouteName === 'home' && styles.navLabelActive,
            ]}>
            Ana Sayfa
          </Text>
          {activeRouteName === 'home' && <View style={styles.navActiveDot} />}
        </TouchableOpacity>

        {/* 2. Ödünç */}
        <TouchableOpacity
          style={[styles.navItem, isWeb && styles.webPointer]}
          activeOpacity={0.7}
          onPress={() => handleTabPress('borrow-requests')}
          accessibilityLabel="Ödünç"
          accessibilityRole="tab"
          accessibilityState={{ selected: activeRouteName === 'borrow-requests' }}>
          <View
            style={[
              styles.navIconWrapper,
              activeRouteName === 'borrow-requests' && styles.navIconWrapperActive,
            ]}>
            <AppIcon
              name="handshake"
              size={20}
              color={
                activeRouteName === 'borrow-requests' ? BrandColors.primary : BrandColors.textMuted
              }
            />
          </View>
          <Text
            style={[
              styles.navLabel,
              activeRouteName === 'borrow-requests' && styles.navLabelActive,
            ]}>
            Ödünç
          </Text>
          {activeRouteName === 'borrow-requests' && <View style={styles.navActiveDot} />}
        </TouchableOpacity>

        {/* 3. İlan Ver (Merkez Vurgulu Buton) */}
        <TouchableOpacity
          style={[styles.navCenterItem, isWeb && styles.webPointer]}
          activeOpacity={0.85}
          onPress={handleCreateListing}
          accessibilityLabel="İlan Ver"
          accessibilityRole="button">
          <View style={styles.navCenterButton}>
            <AppIcon name="plus" size={20} color="#FFFFFF" />
          </View>
          <Text style={styles.navCenterLabel}>İlan Ver</Text>
        </TouchableOpacity>

        {/* 4. Mesajlar */}
        <TouchableOpacity
          style={[styles.navItem, isWeb && styles.webPointer]}
          activeOpacity={0.7}
          onPress={() => handleTabPress('messages')}
          accessibilityLabel="Mesajlar"
          accessibilityRole="tab"
          accessibilityState={{ selected: activeRouteName === 'messages' }}>
          <View
            style={[
              styles.navIconWrapper,
              activeRouteName === 'messages' && styles.navIconWrapperActive,
            ]}>
            <AppIcon
              name="chat"
              size={20}
              color={activeRouteName === 'messages' ? BrandColors.primary : BrandColors.textMuted}
            />
            {totalUnreadCount > 0 && (
              <View style={styles.navUnreadBadge}>
                <Text style={styles.navUnreadBadgeText}>
                  {totalUnreadCount > 99 ? '99+' : totalUnreadCount}
                </Text>
              </View>
            )}
          </View>
          <Text
            style={[
              styles.navLabel,
              activeRouteName === 'messages' && styles.navLabelActive,
            ]}>
            Mesajlar
          </Text>
          {activeRouteName === 'messages' && <View style={styles.navActiveDot} />}
        </TouchableOpacity>

        {/* 5. Profil */}
        <TouchableOpacity
          style={[styles.navItem, isWeb && styles.webPointer]}
          activeOpacity={0.7}
          onPress={() => handleTabPress('profile')}
          accessibilityLabel="Profil"
          accessibilityRole="tab"
          accessibilityState={{ selected: activeRouteName === 'profile' }}>
          <View
            style={[
              styles.navIconWrapper,
              activeRouteName === 'profile' && styles.navIconWrapperActive,
            ]}>
            <AppIcon
              name="user"
              size={20}
              color={activeRouteName === 'profile' ? BrandColors.primary : BrandColors.textMuted}
            />
          </View>
          <Text
            style={[
              styles.navLabel,
              activeRouteName === 'profile' && styles.navLabelActive,
            ]}>
            Profil
          </Text>
          {activeRouteName === 'profile' && <View style={styles.navActiveDot} />}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bottomNavContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: BrandColors.surface,
    borderTopWidth: 1,
    borderTopColor: BrandColors.border,
    shadowColor: BrandColors.primary,
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 8,
  },
  bottomNavInner: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingTop: 8,
    paddingHorizontal: 8,
  },
  bottomNavInnerWeb: {
    maxWidth: 768,
    alignSelf: 'center',
    width: '100%',
  },
  webPointer: {
    cursor: 'pointer',
  },
  navItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    paddingVertical: 2,
  },
  navIconWrapper: {
    width: 32,
    height: 26,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  navIconWrapperActive: {
    transform: [{ scale: 1.08 }],
  },
  navUnreadBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#EF4444',
    paddingHorizontal: 4,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  navUnreadBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
  navLabel: {
    fontSize: 10,
    fontFamily: BrandFonts.medium,
    color: BrandColors.textMuted,
    marginTop: 2,
  },
  navLabelActive: {
    color: BrandColors.primary,
    fontFamily: BrandFonts.semibold,
  },
  navActiveDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: BrandColors.accent,
    marginTop: 2,
  },
  navCenterItem: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -16,
    paddingHorizontal: 4,
  },
  navCenterButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: BrandColors.accent,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: BrandColors.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.32,
    shadowRadius: 6,
    elevation: 5,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
  },
  navCenterLabel: {
    fontSize: 10,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
    marginTop: 2,
  },
});
