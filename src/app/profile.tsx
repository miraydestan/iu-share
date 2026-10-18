import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AppTabs from '@/components/app-tabs';
import { AppIcon } from '@/components/ui/app-icon';
import {
  CURRENT_USER,
  CURRENT_USER_NAME,
  getFavorites,
  MOCK_LISTINGS,
  subscribeBorrowRequests,
  subscribeFavorites,
  subscribeListings,
} from '@/constants/mock-data';

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const [favorites, setFavorites] = useState<Record<string, boolean>>(getFavorites());
  const [, setListingsVersion] = useState(0);

  useEffect(() => {
    const unsubFav = subscribeFavorites(() => {
      setFavorites(getFavorites());
    });
    const unsubList = subscribeListings(() => {
      setListingsVersion((v) => v + 1);
    });
    const unsubBorrow = subscribeBorrowRequests(() => {
      setListingsVersion((v) => v + 1);
    });

    return () => {
      unsubFav();
      unsubList();
      unsubBorrow();
    };
  }, []);

  // 1. Kullanıcının Kendi İlanları (SATILIK veya KIRALIK)
  const myListings = MOCK_LISTINGS.filter(
    (item) => item.userName === CURRENT_USER_NAME && item.type !== 'ODUNC_TALEBI'
  );

  // 2. Kullanıcının Favori İlanları
  const favoriteCount = Object.values(favorites).filter(Boolean).length;

  // 3. Kullanıcının Kendi Ödünç Talepleri
  const myBorrowRequests = MOCK_LISTINGS.filter(
    (item) => item.userName === CURRENT_USER_NAME && item.type === 'ODUNC_TALEBI'
  );

  // İki harfli avatar baş harfleri
  const initials = CURRENT_USER.name
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  // Düzenleme bildirimi
  const handleEditProfile = () => {
    Alert.alert(
      'Profil Düzenle',
      'Öğrenci profili bilgileri üniversite kayıt sistemi ile eşleşmektedir. Değişiklik talepleri için öğrenci işleri ile iletişime geçebilirsiniz.',
      [{ text: 'Tamam' }]
    );
  };

  // Çıkış yap aksiyonu
  const handleLogout = () => {
    Alert.alert(
      'Çıkış Yap',
      'Hesabınızdan çıkış yapmak istediğinize emin misiniz?',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Çıkış Yap',
          style: 'destructive',
          onPress: () => {
            if (router.canDismiss()) {
              router.dismissAll();
            }
            router.replace('/');
          },
        },
      ]
    );
  };

  return (
    <View style={styles.screenContainer}>
      <StatusBar style="dark" />

      {/* Üst Başlık Barı */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top + 8, 16) }]}>
        <Text style={styles.headerTitle}>Profilim</Text>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 88, 108) },
        ]}
        showsVerticalScrollIndicator={false}>
        {/* 1. Yatay Öğrenci Profil Alanı */}
        <View style={styles.profileCard}>
          {/* Sol Dairesel Avatar */}
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>

          {/* Orta Kullanıcı Bilgileri */}
          <View style={styles.profileInfo}>
            <View style={styles.nameRow}>
              <Text style={styles.userName} numberOfLines={1}>
                {CURRENT_USER.name}
              </Text>
              {CURRENT_USER.isVerifiedStudent && (
                <View style={styles.verifiedIconWrap}>
                  <AppIcon name="check" size={12} color="#4F46E5" />
                </View>
              )}
            </View>

            <Text style={styles.universityText} numberOfLines={1}>
              {CURRENT_USER.university}
            </Text>

            <Text style={styles.facultyText} numberOfLines={1}>
              {CURRENT_USER.faculty} • {CURRENT_USER.department}
            </Text>

            <View style={styles.metaRow}>
              <Text style={styles.gradeText}>{CURRENT_USER.grade}</Text>
              <View style={styles.roleBadge}>
                <Text style={styles.roleBadgeText}>{CURRENT_USER.roleLabel}</Text>
              </View>
            </View>
          </View>

          {/* Sağ Düzenleme İkonu / Buton */}
          <TouchableOpacity
            style={styles.editButton}
            onPress={handleEditProfile}
            activeOpacity={0.7}
            accessibilityLabel="Profili Düzenle">
            <AppIcon name="chevron.right" size={16} color="#94A3B8" />
          </TouchableOpacity>
        </View>

        {/* 2. Hesabım İstatistik Kartları */}
        <View style={styles.sectionContainer}>
          <Text style={styles.sectionHeader}>Hesabım</Text>
          <View style={styles.statsRow}>
            {/* İlanlarım Kartı */}
            <TouchableOpacity
              style={styles.statCard}
              activeOpacity={0.75}
              onPress={() => router.push('/home')}
              accessibilityLabel="İlanlarım">
              <View style={styles.statIconCircle}>
                <AppIcon name="package" size={18} color="#4F46E5" />
              </View>
              <Text style={styles.statNumber}>{myListings.length}</Text>
              <Text style={styles.statLabel}>İlanlarım</Text>
            </TouchableOpacity>

            {/* Favorilerim Kartı */}
            <TouchableOpacity
              style={styles.statCard}
              activeOpacity={0.75}
              onPress={() => router.push('/favorites')}
              accessibilityLabel="Favorilerim">
              <View style={styles.statIconCircle}>
                <AppIcon name="heart" size={18} color="#4F46E5" />
              </View>
              <Text style={styles.statNumber}>{favoriteCount}</Text>
              <Text style={styles.statLabel}>Favorilerim</Text>
            </TouchableOpacity>

            {/* Ödünç Taleplerim Kartı */}
            <TouchableOpacity
              style={styles.statCard}
              activeOpacity={0.75}
              onPress={() => router.push('/borrow-requests')}
              accessibilityLabel="Ödünç Taleplerim">
              <View style={styles.statIconCircle}>
                <AppIcon name="handshake" size={18} color="#4F46E5" />
              </View>
              <Text style={styles.statNumber}>{myBorrowRequests.length}</Text>
              <Text style={styles.statLabel} numberOfLines={1}>
                Ödünç Taleplerim
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 3. İşlemler Menü Bölümü */}
        <View style={styles.sectionContainer}>
          <Text style={styles.sectionHeader}>İşlemler</Text>
          <View style={styles.menuCard}>
            {/* İlanlarım */}
            <TouchableOpacity
              style={styles.menuRow}
              activeOpacity={0.7}
              onPress={() => router.push('/home')}
              accessibilityLabel="İlanlarım">
              <View style={styles.menuIconContainer}>
                <AppIcon name="package" size={17} color="#4F46E5" />
              </View>
              <View style={styles.menuTextContainer}>
                <Text style={styles.menuTitle}>İlanlarım</Text>
                <Text style={styles.menuSubtitle}>İlanlarını görüntüle ve yönet</Text>
              </View>
              <AppIcon name="chevron.right" size={14} color="#94A3B8" />
            </TouchableOpacity>

            <View style={styles.divider} />

            {/* Favorilerim */}
            <TouchableOpacity
              style={styles.menuRow}
              activeOpacity={0.7}
              onPress={() => router.push('/favorites')}
              accessibilityLabel="Favorilerim">
              <View style={styles.menuIconContainer}>
                <AppIcon name="heart" size={17} color="#4F46E5" />
              </View>
              <View style={styles.menuTextContainer}>
                <Text style={styles.menuTitle}>Favorilerim</Text>
                <Text style={styles.menuSubtitle}>Kaydettiğin ilanlar</Text>
              </View>
              <AppIcon name="chevron.right" size={14} color="#94A3B8" />
            </TouchableOpacity>

            <View style={styles.divider} />

            {/* Ödünç Taleplerim */}
            <TouchableOpacity
              style={styles.menuRow}
              activeOpacity={0.7}
              onPress={() => router.push('/borrow-requests')}
              accessibilityLabel="Ödünç Taleplerim">
              <View style={styles.menuIconContainer}>
                <AppIcon name="handshake" size={17} color="#4F46E5" />
              </View>
              <View style={styles.menuTextContainer}>
                <Text style={styles.menuTitle}>Ödünç Taleplerim</Text>
                <Text style={styles.menuSubtitle}>Taleplerinin durumunu takip et</Text>
              </View>
              <AppIcon name="chevron.right" size={14} color="#94A3B8" />
            </TouchableOpacity>

            <View style={styles.divider} />

            {/* Bildirimler */}
            <TouchableOpacity
              style={styles.menuRow}
              activeOpacity={0.7}
              onPress={() => {
                Alert.alert('Bildirimler', 'Mesajlar ve ilan hareketleri günceldir.');
              }}
              accessibilityLabel="Bildirimler">
              <View style={styles.menuIconContainer}>
                <AppIcon name="bell" size={17} color="#4F46E5" />
              </View>
              <View style={styles.menuTextContainer}>
                <View style={styles.menuTitleRow}>
                  <Text style={styles.menuTitle}>Bildirimler</Text>
                  <View style={styles.notificationDot} />
                </View>
                <Text style={styles.menuSubtitle}>Mesajlar ve ilan hareketleri</Text>
              </View>
              <AppIcon name="chevron.right" size={14} color="#94A3B8" />
            </TouchableOpacity>
          </View>
        </View>

        {/* 4. Tercihler Menü Bölümü */}
        <View style={styles.sectionContainer}>
          <Text style={styles.sectionHeader}>Tercihler</Text>
          <View style={styles.menuCard}>
            {/* Ayarlar */}
            <TouchableOpacity
              style={styles.menuRow}
              activeOpacity={0.7}
              onPress={() => {
                Alert.alert(
                  'Ayarlar',
                  'Hesap ve uygulama tercihleri (tema, bildirim sıklığı ve dil) İÜ portalı ile senkronize çalışır.',
                  [{ text: 'Tamam' }]
                );
              }}
              accessibilityLabel="Ayarlar">
              <View style={styles.menuIconContainer}>
                <AppIcon name="sliders" size={17} color="#4F46E5" />
              </View>
              <View style={styles.menuTextContainer}>
                <Text style={styles.menuTitle}>Ayarlar</Text>
                <Text style={styles.menuSubtitle}>Hesap ve uygulama tercihleri</Text>
              </View>
              <AppIcon name="chevron.right" size={14} color="#94A3B8" />
            </TouchableOpacity>

            <View style={styles.divider} />

            {/* Gizlilik ve Güvenlik */}
            <TouchableOpacity
              style={styles.menuRow}
              activeOpacity={0.7}
              onPress={() => {
                Alert.alert(
                  'Gizlilik ve Güvenlik',
                  'İstanbul Üniversitesi öğrenci hesabı verileriniz ve ilan iletişimleriniz güvenli şifreleme ile korunmaktadır.',
                  [{ text: 'Tamam' }]
                );
              }}
              accessibilityLabel="Gizlilik ve Güvenlik">
              <View style={styles.menuIconContainer}>
                <AppIcon name="shield" size={17} color="#4F46E5" />
              </View>
              <View style={styles.menuTextContainer}>
                <Text style={styles.menuTitle}>Gizlilik ve Güvenlik</Text>
                <Text style={styles.menuSubtitle}>Hesap bilgilerini koru</Text>
              </View>
              <AppIcon name="chevron.right" size={14} color="#94A3B8" />
            </TouchableOpacity>
          </View>
        </View>

        {/* 5. Çıkış Yap Satırı */}
        <View style={styles.logoutContainer}>
          <TouchableOpacity
            style={styles.logoutButton}
            activeOpacity={0.75}
            onPress={handleLogout}
            accessibilityLabel="Çıkış Yap">
            <View style={styles.logoutIconWrap}>
              <AppIcon name="logout" size={18} color="#DC2626" />
            </View>
            <Text style={styles.logoutText}>Çıkış Yap</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Alt Navigasyon Çubuğu */}
      <AppTabs activeTab="profile" />
    </View>
  );
}

const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0A2540',
    letterSpacing: -0.4,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
  },

  /* 1. Profil Kartı */
  profileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 18,
  },
  avatarCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#E0E7FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  avatarText: {
    fontSize: 20,
    fontWeight: '700',
    color: '#4F46E5',
    letterSpacing: 0.5,
  },
  profileInfo: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  userName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0A2540',
  },
  verifiedIconWrap: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  universityText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4F46E5',
    marginBottom: 2,
  },
  facultyText: {
    fontSize: 12,
    color: '#475569',
    marginBottom: 6,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  gradeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  roleBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  roleBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#475569',
  },
  editButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 6,
  },

  /* 2. Bölüm ve İstatistik Kartları */
  sectionContainer: {
    marginBottom: 18,
  },
  sectionHeader: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 8,
    paddingLeft: 2,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  statNumber: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0A2540',
    marginBottom: 2,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
    textAlign: 'center',
  },

  /* 3 & 4. Menü Kartları */
  menuCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  menuIconContainer: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  menuTextContainer: {
    flex: 1,
    marginRight: 8,
  },
  menuTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  menuTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0A2540',
    marginBottom: 2,
  },
  notificationDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#4F46E5',
  },
  menuSubtitle: {
    fontSize: 12,
    color: '#64748B',
  },
  divider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginLeft: 60,
  },

  /* 5. Çıkış Yap Butonu */
  logoutContainer: {
    marginTop: 6,
    marginBottom: 16,
  },
  logoutButton: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FEE2E2',
    paddingVertical: 13,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  logoutIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FEF2F2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoutText: {
    color: '#DC2626',
    fontSize: 14,
    fontWeight: '700',
  },
});
