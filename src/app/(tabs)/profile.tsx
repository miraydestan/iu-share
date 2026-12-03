import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/ui/app-icon';
import { resolveMediaUrl } from '@/config/api';
import { useAuth } from '@/context/auth-context';
import { useFavorites } from '@/context/favorites-context';
import { getErrorMessage } from '@/services/api-error';
import {
  formatListingPrice,
  getCategoryIcon,
  getCategoryLabel,
  getInitials,
  isValidHttpUrl,
  LISTING_TYPE_SHORT_LABELS,
} from '@/services/listing-mapper';
import { listingsRefreshBus } from '@/services/listings-refresh-bus';
import { userService } from '@/services/user-service';
import type { ListingSummaryDto } from '@/types/api';

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { user, refreshProfile, updateProfile, logout } = useAuth();
  const { totalCount: favoriteCount, refreshFavorites } = useFavorites();

  const [myListings, setMyListings] = useState<ListingSummaryDto[]>([]);
  const [isLoadingListings, setIsLoadingListings] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [listingsError, setListingsError] = useState<string | null>(null);

  // Profile Edit Modal state
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editFullName, setEditFullName] = useState('');
  const [editFaculty, setEditFaculty] = useState('');
  const [editDepartment, setEditDepartment] = useState('');
  const [editGrade, setEditGrade] = useState('');
  const [editAvatarUrl, setEditAvatarUrl] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const userId = user?.id;

  const loadMyListings = useCallback(async () => {
    if (!userId) return;
    setListingsError(null);
    try {
      const result = await userService.getUserListings(userId, { page: 1, pageSize: 50 });
      setMyListings(result.items);
    } catch (err) {
      setListingsError(getErrorMessage(err, 'İlanlarınız yüklenemedi.'));
    } finally {
      setIsLoadingListings(false);
    }
  }, [userId]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void loadMyListings();
      }
    });
    const unsub = listingsRefreshBus.subscribe(() => {
      void loadMyListings();
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [loadMyListings]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([refreshProfile(), loadMyListings(), refreshFavorites()]);
    } catch {
      // Errors are surfaced via section states.
    } finally {
      setIsRefreshing(false);
    }
  };

  const openEditModal = () => {
    if (!user) return;
    setEditFullName(user.fullName);
    setEditFaculty(user.faculty ?? '');
    setEditDepartment(user.department ?? '');
    setEditGrade(user.grade ?? '');
    setEditAvatarUrl(user.avatarUrl ?? '');
    setEditError(null);
    setIsEditOpen(true);
  };

  const handleSaveProfile = async () => {
    if (isSavingProfile) return;
    setEditError(null);

    const trimmedName = editFullName.trim();
    if (!trimmedName || trimmedName.length > 120) {
      setEditError('Ad ve soyad 1 ile 120 karakter arasında olmalıdır.');
      return;
    }

    if (editFaculty.trim().length > 150) {
      setEditError('Fakülte adı 150 karakteri geçemez.');
      return;
    }

    if (editDepartment.trim().length > 150) {
      setEditError('Bölüm adı 150 karakteri geçemez.');
      return;
    }

    if (editGrade.trim().length > 50) {
      setEditError('Sınıf bilgisi 50 karakteri geçemez.');
      return;
    }

    const trimmedAvatar = editAvatarUrl.trim();
    if (trimmedAvatar && (!isValidHttpUrl(trimmedAvatar) || trimmedAvatar.length > 500)) {
      setEditError('Profil fotoğrafı URL adresi geçerli bir HTTP/HTTPS adresi olmalıdır (maks. 500 karakter).');
      return;
    }

    setIsSavingProfile(true);
    try {
      await updateProfile({
        fullName: trimmedName,
        faculty: editFaculty.trim() || null,
        department: editDepartment.trim() || null,
        grade: editGrade.trim() || null,
        avatarUrl: trimmedAvatar || null,
      });
      setIsEditOpen(false);
      Alert.alert('Profil Güncellendi', 'Profil bilgileriniz başarıyla kaydedildi.');
    } catch (err) {
      setEditError(getErrorMessage(err, 'Profil güncellenemedi.'));
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleLogout = (allDevices: boolean) => {
    Alert.alert(
      allDevices ? 'Tüm Cihazlardan Çıkış Yap' : 'Çıkış Yap',
      allDevices
        ? 'Tüm cihazlarınızdaki açık oturumlar sonlandırılacak. Devam etmek istiyor musunuz?'
        : 'Hesabınızdan çıkış yapmak istediğinize emin misiniz?',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Çıkış Yap',
          style: 'destructive',
          onPress: async () => {
            setIsLoggingOut(true);
            try {
              await logout(allDevices);
            } finally {
              setIsLoggingOut(false);
            }
          },
        },
      ]
    );
  };

  const marketplaceListings = myListings.filter((item) => item.type !== 'BorrowNeed');
  const borrowListings = myListings.filter((item) => item.type === 'BorrowNeed');
  const initials = getInitials(user?.fullName);

  const openListingItem = (item: ListingSummaryDto) => {
    if (item.type === 'BorrowNeed') {
      router.push({ pathname: '/borrow-request/[id]', params: { id: item.id } });
    } else {
      router.push({ pathname: '/listing/[id]', params: { id: item.id } });
    }
  };

  return (
    <View style={styles.screenContainer}>
      <StatusBar style="dark" />

      <View style={[styles.header, { paddingTop: Math.max(insets.top + 8, 16) }]}>
        <Text style={styles.headerTitle}>Profilim</Text>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 96, 112) },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={() => void handleRefresh()} />
        }>
        {/* 1. Gerçek Kullanıcı Profil Kartı */}
        <View style={styles.profileCard}>
          <View style={styles.avatarCircle}>
            {user?.avatarUrl ? (
              <Image
                source={{ uri: user.avatarUrl }}
                style={styles.avatarImage}
                contentFit="cover"
              />
            ) : (
              <Text style={styles.avatarText}>{initials}</Text>
            )}
          </View>

          <View style={styles.profileInfo}>
            <View style={styles.nameRow}>
              <Text style={styles.userName} numberOfLines={1}>
                {user?.fullName ?? 'Kullanıcı'}
              </Text>
              {user?.isVerifiedStudent && (
                <View style={styles.verifiedIconWrap} accessibilityLabel="Doğrulanmış Öğrenci">
                  <AppIcon name="check" size={12} color="#4F46E5" />
                </View>
              )}
            </View>

            <Text style={styles.emailText} numberOfLines={1}>
              {user?.email ?? ''}
            </Text>

            <Text style={styles.universityText} numberOfLines={1}>
              {user?.university ?? 'İstanbul Üniversitesi'}
            </Text>

            {(user?.faculty || user?.department) && (
              <Text style={styles.facultyText} numberOfLines={2}>
                {[user.faculty, user.department].filter(Boolean).join(' • ')}
              </Text>
            )}

            <View style={styles.badgesWrap}>
              {user?.grade && (
                <View style={styles.neutralBadge}>
                  <Text style={styles.neutralBadgeText}>{user.grade}</Text>
                </View>
              )}

              <View style={styles.roleBadge}>
                <Text style={styles.roleBadgeText}>
                  {user?.role === 'Admin' ? 'Yönetici' : 'Öğrenci'}
                </Text>
              </View>

              {user?.isEmailVerified && (
                <View style={styles.emailVerifiedBadge}>
                  <Text style={styles.emailVerifiedBadgeText}>E-posta Doğrulandı</Text>
                </View>
              )}

              {user?.isVerifiedStudent && (
                <View style={styles.studentVerifiedBadge}>
                  <Text style={styles.studentVerifiedBadgeText}>Doğrulanmış Öğrenci</Text>
                </View>
              )}
            </View>
          </View>

          <TouchableOpacity
            style={styles.editButton}
            onPress={openEditModal}
            activeOpacity={0.7}
            accessibilityLabel="Profili Düzenle">
            <AppIcon name="edit" size={16} color="#0A2540" />
          </TouchableOpacity>
        </View>

        {/* 2. Gerçek İstatistik Kartları */}
        <View style={styles.sectionContainer}>
          <Text style={styles.sectionHeader}>Hesabım</Text>
          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <View style={styles.statIconCircle}>
                <AppIcon name="package" size={18} color="#4F46E5" />
              </View>
              <Text style={styles.statNumber}>{marketplaceListings.length}</Text>
              <Text style={styles.statLabel}>İlanlarım</Text>
            </View>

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

            <TouchableOpacity
              style={styles.statCard}
              activeOpacity={0.75}
              onPress={() => router.navigate('/borrow-requests')}
              accessibilityLabel="Ödünç Taleplerim">
              <View style={styles.statIconCircle}>
                <AppIcon name="handshake" size={18} color="#4F46E5" />
              </View>
              <Text style={styles.statNumber}>{borrowListings.length}</Text>
              <Text style={styles.statLabel} numberOfLines={1}>
                Ödünç Taleplerim
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 3. Kullanıcının Gerçek İlanları */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionHeader}>Yayınladığım İlanlar ({myListings.length})</Text>
            <TouchableOpacity onPress={() => router.push('/create-listing')} activeOpacity={0.7}>
              <Text style={styles.sectionActionLink}>+ Yeni İlan</Text>
            </TouchableOpacity>
          </View>

          {isLoadingListings ? (
            <View style={styles.stateCard}>
              <ActivityIndicator color="#0A2540" />
              <Text style={styles.stateText}>İlanlarınız yükleniyor...</Text>
            </View>
          ) : listingsError ? (
            <View style={styles.stateCard}>
              <Text style={styles.errorText}>{listingsError}</Text>
              <TouchableOpacity style={styles.retryButton} onPress={() => void loadMyListings()}>
                <Text style={styles.retryButtonText}>Tekrar Dene</Text>
              </TouchableOpacity>
            </View>
          ) : myListings.length === 0 ? (
            <View style={styles.stateCard}>
              <AppIcon name="package" size={26} color="#94A3B8" />
              <Text style={styles.stateTitle}>Henüz aktif ilanınız yok</Text>
              <Text style={styles.stateText}>
                Satılık, kiralık veya ödünç talebi ilanlarınız burada listelenir.
              </Text>
            </View>
          ) : (
            <View style={styles.myListingsCard}>
              {myListings.map((item, idx) => (
                <View key={item.id}>
                  {idx > 0 && <View style={styles.divider} />}
                  <TouchableOpacity
                    style={styles.myListingRow}
                    activeOpacity={0.75}
                    onPress={() => openListingItem(item)}>
                    <View style={styles.myListingThumb}>
                      {resolveMediaUrl(item.primaryImageUrl) ? (
                        <Image
                          source={{ uri: resolveMediaUrl(item.primaryImageUrl)! }}
                          style={styles.myListingThumbImage}
                          contentFit="cover"
                        />
                      ) : (
                        <AppIcon name={getCategoryIcon(item.category)} size={20} color="#0A2540" />
                      )}
                    </View>
                    <View style={styles.myListingInfo}>
                      <View style={styles.myListingTopRow}>
                        <Text style={styles.myListingType}>
                          {LISTING_TYPE_SHORT_LABELS[item.type]}
                        </Text>
                        <Text style={styles.myListingCategory} numberOfLines={1}>
                          • {getCategoryLabel(item.category)}
                        </Text>
                      </View>
                      <Text style={styles.myListingTitle} numberOfLines={1}>
                        {item.title}
                      </Text>
                      <Text style={styles.myListingPrice}>
                        {item.type === 'BorrowNeed'
                          ? item.durationText || 'Ödünç Talebi'
                          : formatListingPrice(item)}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.inlineEditBtn}
                      onPress={() =>
                        router.push({ pathname: '/edit-listing/[id]', params: { id: item.id } })
                      }
                      accessibilityLabel="İlanı Düzenle">
                      <AppIcon name="edit" size={15} color="#0F4C81" />
                    </TouchableOpacity>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* 4. Hesap İşlemleri */}
        <View style={styles.sectionContainer}>
          <Text style={styles.sectionHeader}>Hesap İşlemleri</Text>
          <View style={styles.menuCard}>
            <TouchableOpacity style={styles.menuRow} activeOpacity={0.7} onPress={openEditModal}>
              <View style={styles.menuIconContainer}>
                <AppIcon name="edit" size={17} color="#4F46E5" />
              </View>
              <View style={styles.menuTextContainer}>
                <Text style={styles.menuTitle}>Profili Düzenle</Text>
                <Text style={styles.menuSubtitle}>Ad, fakülte, bölüm, sınıf ve avatar URL</Text>
              </View>
              <AppIcon name="chevron.right" size={14} color="#94A3B8" />
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity
              style={styles.menuRow}
              activeOpacity={0.7}
              onPress={() => router.push('/favorites')}>
              <View style={styles.menuIconContainer}>
                <AppIcon name="heart" size={17} color="#4F46E5" />
              </View>
              <View style={styles.menuTextContainer}>
                <Text style={styles.menuTitle}>Favorilerim</Text>
                <Text style={styles.menuSubtitle}>Kaydettiğin kampüs ilanları</Text>
              </View>
              <AppIcon name="chevron.right" size={14} color="#94A3B8" />
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity
              style={styles.menuRow}
              activeOpacity={0.7}
              disabled={isLoggingOut}
              onPress={() => handleLogout(true)}>
              <View style={styles.menuIconContainer}>
                <AppIcon name="shield" size={17} color="#4F46E5" />
              </View>
              <View style={styles.menuTextContainer}>
                <Text style={styles.menuTitle}>Tüm Cihazlardan Çıkış Yap</Text>
                <Text style={styles.menuSubtitle}>Tüm aktif oturum ve tokenları iptal et</Text>
              </View>
              <AppIcon name="chevron.right" size={14} color="#94A3B8" />
            </TouchableOpacity>
          </View>
        </View>

        {/* 5. Çıkış Yap */}
        <View style={styles.logoutContainer}>
          <TouchableOpacity
            style={styles.logoutButton}
            activeOpacity={0.75}
            disabled={isLoggingOut}
            onPress={() => handleLogout(false)}
            accessibilityLabel="Çıkış Yap">
            {isLoggingOut ? (
              <ActivityIndicator color="#DC2626" />
            ) : (
              <>
                <View style={styles.logoutIconWrap}>
                  <AppIcon name="logout" size={18} color="#DC2626" />
                </View>
                <Text style={styles.logoutText}>Çıkış Yap</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Profil Düzenleme Modalı */}
      <Modal
        visible={isEditOpen}
        animationType="slide"
        transparent
        onRequestClose={() => {
          if (!isSavingProfile) {
            setIsEditOpen(false);
          }
        }}>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom + 16, 24) }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Profili Düzenle</Text>
              <TouchableOpacity
                onPress={() => !isSavingProfile && setIsEditOpen(false)}
                accessibilityLabel="Kapat">
                <AppIcon name="close" size={20} color="#475569" />
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {editError && (
                <View style={styles.editErrorBox}>
                  <Text style={styles.editErrorText}>{editError}</Text>
                </View>
              )}

              <View style={styles.formField}>
                <Text style={styles.formLabel}>Ad Soyad *</Text>
                <TextInput
                  style={styles.formInput}
                  value={editFullName}
                  onChangeText={setEditFullName}
                  placeholder="Ad Soyad"
                  placeholderTextColor="#94A3B8"
                  editable={!isSavingProfile}
                />
              </View>

              <View style={styles.formField}>
                <Text style={styles.formLabel}>Fakülte</Text>
                <TextInput
                  style={styles.formInput}
                  value={editFaculty}
                  onChangeText={setEditFaculty}
                  placeholder="Örn: İktisat Fakültesi"
                  placeholderTextColor="#94A3B8"
                  editable={!isSavingProfile}
                />
              </View>

              <View style={styles.formField}>
                <Text style={styles.formLabel}>Bölüm</Text>
                <TextInput
                  style={styles.formInput}
                  value={editDepartment}
                  onChangeText={setEditDepartment}
                  placeholder="Örn: Yönetim Bilişim Sistemleri"
                  placeholderTextColor="#94A3B8"
                  editable={!isSavingProfile}
                />
              </View>

              <View style={styles.formField}>
                <Text style={styles.formLabel}>Sınıf</Text>
                <TextInput
                  style={styles.formInput}
                  value={editGrade}
                  onChangeText={setEditGrade}
                  placeholder="Örn: 3. Sınıf"
                  placeholderTextColor="#94A3B8"
                  editable={!isSavingProfile}
                />
              </View>

              <View style={styles.formField}>
                <Text style={styles.formLabel}>Profil Fotoğrafı URL (HTTP/HTTPS)</Text>
                <TextInput
                  style={styles.formInput}
                  value={editAvatarUrl}
                  onChangeText={setEditAvatarUrl}
                  placeholder="https://..."
                  placeholderTextColor="#94A3B8"
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!isSavingProfile}
                />
              </View>

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={styles.cancelBtn}
                  onPress={() => setIsEditOpen(false)}
                  disabled={isSavingProfile}>
                  <Text style={styles.cancelBtnText}>İptal</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.saveBtn, isSavingProfile && styles.saveBtnDisabled]}
                  onPress={() => void handleSaveProfile()}
                  disabled={isSavingProfile}>
                  {isSavingProfile ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.saveBtnText}>Kaydet</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
  profileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 18,
  },
  avatarCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#E0E7FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarText: {
    fontSize: 19,
    fontWeight: '700',
    color: '#4F46E5',
  },
  profileInfo: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  userName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0A2540',
    flexShrink: 1,
  },
  verifiedIconWrap: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  emailText: {
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 2,
  },
  universityText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F4C81',
    marginTop: 3,
  },
  facultyText: {
    fontSize: 12,
    color: '#475569',
    marginTop: 2,
  },
  badgesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  neutralBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  neutralBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  roleBadge: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  roleBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4F46E5',
  },
  emailVerifiedBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  emailVerifiedBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#065F46',
  },
  studentVerifiedBadge: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  studentVerifiedBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  editButton: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
  sectionContainer: {
    marginBottom: 18,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sectionHeader: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  sectionActionLink: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F4C81',
    marginBottom: 8,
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
    paddingHorizontal: 8,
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
  },
  statLabel: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '500',
    marginTop: 2,
  },
  stateCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  stateTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  stateText: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
  },
  errorText: {
    fontSize: 13,
    color: '#DC2626',
    textAlign: 'center',
    fontWeight: '600',
  },
  retryButton: {
    marginTop: 6,
    backgroundColor: '#0A2540',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  myListingsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  myListingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    gap: 12,
  },
  myListingThumb: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  myListingThumbImage: {
    width: '100%',
    height: '100%',
  },
  myListingInfo: {
    flex: 1,
  },
  myListingTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  myListingType: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#0F4C81',
  },
  myListingCategory: {
    fontSize: 11,
    color: '#64748B',
    flexShrink: 1,
  },
  myListingTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 2,
  },
  myListingPrice: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0A2540',
    marginTop: 2,
  },
  inlineEditBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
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
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  menuIconContainer: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  menuTextContainer: {
    flex: 1,
  },
  menuTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
  menuSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },
  divider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginLeft: 14,
  },
  logoutContainer: {
    marginTop: 2,
  },
  logoutButton: {
    backgroundColor: '#FEF2F2',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FECACA',
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  logoutIconWrap: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoutText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#DC2626',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 18,
    maxHeight: '88%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0A2540',
  },
  editErrorBox: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  editErrorText: {
    color: '#991B1B',
    fontSize: 12.5,
    fontWeight: '600',
  },
  formField: {
    marginBottom: 12,
  },
  formLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 6,
  },
  formInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 46,
    fontSize: 14,
    color: '#0F172A',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  cancelBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  saveBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#0A2540',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnDisabled: {
    opacity: 0.7,
  },
  saveBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
