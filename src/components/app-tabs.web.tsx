import { router } from 'expo-router';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/ui/app-icon';

export type BottomTabKey = 'home' | 'explore' | 'create' | 'messages' | 'profile';

export interface AppTabsProps {
  activeTab?: BottomTabKey;
  onCreateListing?: () => void;
}

export default function AppTabs({ activeTab = 'home', onCreateListing }: AppTabsProps) {
  const insets = useSafeAreaInsets();

  const handleTabPress = (tab: BottomTabKey) => {
    if (tab === 'home') {
      if (activeTab !== 'home') {
        router.push('/home');
      }
      return;
    }

    if (tab === 'explore') {
      if (activeTab !== 'explore') {
        router.push('/explore');
      }
      return;
    }

    if (tab === 'create') {
      if (onCreateListing) {
        onCreateListing();
      } else {
        Alert.alert(
          'İlan Ver',
          'Satılık ürün ilanı oluşturma ekranı yakında eklenecektir.'
        );
      }
      return;
    }

    if (tab === 'messages') {
      Alert.alert(
        'Mesajlar',
        'Mesajlaşma altyapısı henüz aktif değildir. Yakında doğrudan uygulama içi mesajlaşma başlayacaktır.'
      );
      return;
    }

    if (tab === 'profile') {
      Alert.alert(
        'Profil',
        'Öğrenci profil ekranı yakında eklenecektir.'
      );
      return;
    }
  };

  return (
    <View
      style={[
        styles.bottomNavContainer,
        { paddingBottom: Math.max(insets.bottom, 12) },
      ]}>
      <View style={styles.bottomNavInner}>
        {/* 1. Ana Sayfa */}
        <TouchableOpacity
          style={styles.navItem}
          activeOpacity={0.7}
          onPress={() => handleTabPress('home')}
          accessibilityLabel="Ana Sayfa"
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'home' }}>
          <View
            style={[
              styles.navIconWrapper,
              activeTab === 'home' && styles.navIconWrapperActive,
            ]}>
            <AppIcon
              name="home"
              size={20}
              color={activeTab === 'home' ? '#0A2540' : '#64748B'}
            />
          </View>
          <Text
            style={[
              styles.navLabel,
              activeTab === 'home' && styles.navLabelActive,
            ]}>
            Ana Sayfa
          </Text>
          {activeTab === 'home' && <View style={styles.navActiveDot} />}
        </TouchableOpacity>

        {/* 2. Keşfet */}
        <TouchableOpacity
          style={styles.navItem}
          activeOpacity={0.7}
          onPress={() => handleTabPress('explore')}
          accessibilityLabel="Keşfet"
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'explore' }}>
          <View
            style={[
              styles.navIconWrapper,
              activeTab === 'explore' && styles.navIconWrapperActive,
            ]}>
            <AppIcon
              name="search"
              size={20}
              color={activeTab === 'explore' ? '#0A2540' : '#64748B'}
            />
          </View>
          <Text
            style={[
              styles.navLabel,
              activeTab === 'explore' && styles.navLabelActive,
            ]}>
            Keşfet
          </Text>
          {activeTab === 'explore' && <View style={styles.navActiveDot} />}
        </TouchableOpacity>

        {/* 3. İlan Ver (Merkez Vurgulu Buton) */}
        <TouchableOpacity
          style={styles.navCenterItem}
          activeOpacity={0.85}
          onPress={() => handleTabPress('create')}
          accessibilityLabel="İlan Ver"
          accessibilityRole="button">
          <View style={styles.navCenterButton}>
            <AppIcon name="plus" size={20} color="#FFFFFF" />
          </View>
          <Text style={styles.navCenterLabel}>İlan Ver</Text>
        </TouchableOpacity>

        {/* 4. Mesajlar */}
        <TouchableOpacity
          style={styles.navItem}
          activeOpacity={0.7}
          onPress={() => handleTabPress('messages')}
          accessibilityLabel="Mesajlar"
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'messages' }}>
          <View
            style={[
              styles.navIconWrapper,
              activeTab === 'messages' && styles.navIconWrapperActive,
            ]}>
            <AppIcon
              name="chat"
              size={20}
              color={activeTab === 'messages' ? '#0A2540' : '#64748B'}
            />
            <View style={styles.navBadgeDot} />
          </View>
          <Text
            style={[
              styles.navLabel,
              activeTab === 'messages' && styles.navLabelActive,
            ]}>
            Mesajlar
          </Text>
          {activeTab === 'messages' && <View style={styles.navActiveDot} />}
        </TouchableOpacity>

        {/* 5. Profil */}
        <TouchableOpacity
          style={styles.navItem}
          activeOpacity={0.7}
          onPress={() => handleTabPress('profile')}
          accessibilityLabel="Profil"
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'profile' }}>
          <View
            style={[
              styles.navIconWrapper,
              activeTab === 'profile' && styles.navIconWrapperActive,
            ]}>
            <AppIcon
              name="user"
              size={20}
              color={activeTab === 'profile' ? '#0A2540' : '#64748B'}
            />
          </View>
          <Text
            style={[
              styles.navLabel,
              activeTab === 'profile' && styles.navLabelActive,
            ]}>
            Profil
          </Text>
          {activeTab === 'profile' && <View style={styles.navActiveDot} />}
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
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    shadowColor: '#000000',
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
    maxWidth: 768,
    alignSelf: 'center',
    width: '100%',
  },
  navItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    paddingVertical: 2,
    cursor: 'pointer' as any,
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
  navBadgeDot: {
    position: 'absolute',
    top: 0,
    right: 2,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#0F4C81',
  },
  navLabel: {
    fontSize: 10,
    fontWeight: '500',
    color: '#64748B',
    marginTop: 2,
  },
  navLabelActive: {
    color: '#0A2540',
    fontWeight: '700',
  },
  navActiveDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#0A2540',
    marginTop: 2,
  },
  navCenterItem: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -16,
    paddingHorizontal: 4,
    cursor: 'pointer' as any,
  },
  navCenterButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#0A2540',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#0A2540',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 5,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
  },
  navCenterLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#0A2540',
    marginTop: 2,
  },
});
