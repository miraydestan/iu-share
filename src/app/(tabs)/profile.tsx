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
import { openLegalUrl } from '@/constants/legal';
import { BrandColors, BrandFonts } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useFavorites } from '@/context/favorites-context';
import { useMessaging } from '@/context/messaging-context';
import { getErrorMessage } from '@/services/api-error';
import {
  formatListingPrice,
  getCategoryIcon,
  getCategoryLabel,
  getInitials,
  LISTING_TYPE_SHORT_LABELS,
} from '@/services/listing-mapper';
import { listingsRefreshBus } from '@/services/listings-refresh-bus';
import { userService } from '@/services/user-service';
import type { ListingSummaryDto } from '@/types/api';
import { pickImagesFromGallery, type PickedImageFile } from '@/utils/media-picker';
import { showGalleryPermissionDeniedAlert } from '@/utils/media-permission-alert';

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { user, refreshProfile, updateProfile, uploadAvatar, deleteAvatar, deleteAccount, logout } =
    useAuth();
  const { totalCount: favoriteCount, refreshFavorites } = useFavorites();
  const { refreshConversations } = useMessaging();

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
  const [selectedAvatar, setSelectedAvatar] = useState<PickedImageFile | null>(null);
  const [isPickingAvatar, setIsPickingAvatar] = useState(false);
  const [isRemovingAvatar, setIsRemovingAvatar] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Account Deletion Second Confirmation Modal state
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);

  const userId = user?.id;
  const resolvedAvatarUrl = resolveMediaUrl(user?.avatarUrl);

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
    setSelectedAvatar(null);
    setEditError(null);
    setIsEditOpen(true);
  };

  const closeEditModal = () => {
    if (isSavingProfile || isPickingAvatar || isRemovingAvatar) return;
    setIsEditOpen(false);
    setSelectedAvatar(null);
    setEditError(null);
  };

  const executeRemoveAvatar = async () => {
    if (isRemovingAvatar || isSavingProfile || isPickingAvatar) return;
    setIsRemovingAvatar(true);
    setEditError(null);
    try {
      await deleteAvatar();
      setSelectedAvatar(null);
      void Image.clearMemoryCache().catch(() => {});
      void refreshConversations();
    } catch (err) {
      const message = getErrorMessage(err, 'Profil fotoğrafı kaldırılamadı.');
      if (isEditOpen) {
        setEditError(message);
      } else {
        Alert.alert('İşlem Başarısız', message);
      }
    } finally {
      setIsRemovingAvatar(false);
    }
  };

  const confirmRemoveAvatar = () => {
    if (!resolvedAvatarUrl || isRemovingAvatar || isSavingProfile || isPickingAvatar) return;
    Alert.alert(
      'Profil fotoğrafını kaldır?',
      'Profil fotoğrafın kaldırılacak. Devam etmek istiyor musun?',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Kaldır',
          style: 'destructive',
          onPress: () => void executeRemoveAvatar(),
        },
      ]
    );
  };

  const handlePickAvatar = async () => {
    if (isSavingProfile || isPickingAvatar || isRemovingAvatar) return;
    setEditError(null);
    setIsPickingAvatar(true);

    try {
      const result = await pickImagesFromGallery({
        allowsMultipleSelection: false,
        selectionLimit: 1,
        quality: 0.85,
      });

      if (result.permissionDenied) {
        showGalleryPermissionDeniedAlert(
          'Profil fotoğrafı seçebilmek için cihazınızın fotoğraf galerisine erişim izni vermeniz gerekir.'
        );
        return;
      }

      if (result.rejectedReason) {
        setEditError(result.rejectedReason);
      }

      if (!result.canceled && result.images.length > 0) {
        setSelectedAvatar(result.images[0]);
      }
    } catch (err) {
      setEditError(getErrorMessage(err, 'Fotoğraf seçilirken bir hata oluştu.'));
    } finally {
      setIsPickingAvatar(false);
    }
  };

  const handleSaveProfile = async () => {
    if (isSavingProfile || isPickingAvatar || isRemovingAvatar) return;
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

    setIsSavingProfile(true);
    try {
      let latestAvatarUrl = user?.avatarUrl ?? null;

      if (selectedAvatar) {
        const uploadedProfile = await uploadAvatar(selectedAvatar);
        latestAvatarUrl = uploadedProfile.avatarUrl;
        setSelectedAvatar(null);
        void Image.clearMemoryCache().catch(() => {});
        void refreshConversations();
      }

      await updateProfile({
        fullName: trimmedName,
        faculty: editFaculty.trim() || null,
        department: editDepartment.trim() || null,
        grade: editGrade.trim() || null,
        avatarUrl: latestAvatarUrl,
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

  const handleRequestDeleteAccount = () => {
    Alert.alert(
      'Hesabımı Sil',
      'Hesabınızı sildiğinizde profiliniz, ilanlarınız, favorileriniz, bildirimleriniz ve tüm aktif oturumlarınız kalıcı olarak silinir. Bu işlem geri alınamaz. Devam etmek istiyor musunuz?',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Devam Et',
          style: 'destructive',
          onPress: () => {
            setDeleteConfirmText('');
            setDeleteError(null);
            setIsDeleteModalOpen(true);
          },
        },
      ]
    );
  };

  const closeDeleteModal = () => {
    if (isDeletingAccount) return;
    setIsDeleteModalOpen(false);
    setDeleteConfirmText('');
    setDeleteError(null);
  };

  const isDeleteConfirmed = ['SİL', 'SIL'].includes(deleteConfirmText.trim().toLocaleUpperCase('tr-TR'));

  const handleConfirmDeleteAccount = async () => {
    if (!isDeleteConfirmed || isDeletingAccount) {
      return;
    }

    setDeleteError(null);
    setIsDeletingAccount(true);
    try {
      await deleteAccount();
      setIsDeleteModalOpen(false);
      router.replace('/');
    } catch (err) {
      setDeleteError(
        getErrorMessage(err, 'Hesabınız silinirken bir hata oluştu. Lütfen tekrar deneyin.')
      );
    } finally {
      setIsDeletingAccount(false);
    }
  };

  const marketplaceListings = myListings.filter((item) => item.type !== 'BorrowNeed');
  const borrowListings = myListings.filter((item) => item.type === 'BorrowNeed');
  const initials = getInitials(user?.fullName);
  const modalAvatarPreviewUri = selectedAvatar?.uri ?? resolvedAvatarUrl;

  const openListingItem = (item: ListingSummaryDto) => {
    if (item.type === 'BorrowNeed') {
      router.push({ pathname: '/borrow-request/[id]', params: { id: item.id } });
    } else {
      router.push({ pathname: '/listing/[id]', params: { id: item.id } });
    }
  };

  return (
    <View style={styles.screenContainer}>
      <StatusBar style="light" />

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
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={BrandColors.primary}
          />
        }>
        {/* 1. Gerçek Kullanıcı Profil Kartı */}
        <View style={styles.profileCard}>
          <View style={styles.avatarCircle}>
            {resolvedAvatarUrl ? (
              <Image
                source={{ uri: resolvedAvatarUrl }}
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
                  <AppIcon name="check" size={12} color={BrandColors.primary} />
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
            <AppIcon name="edit" size={16} color={BrandColors.primary} />
          </TouchableOpacity>
        </View>

        {/* 2. Gerçek İstatistik Kartları */}
        <View style={styles.sectionContainer}>
          <Text style={styles.sectionHeader}>Hesabım</Text>
          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <View style={styles.statIconCircle}>
                <AppIcon name="package" size={18} color={BrandColors.primary} />
              </View>
              <Text style={styles.statNumber}>{marketplaceListings.length}</Text>
              <Text style={styles.statLabel}>İlanlarım</Text>
            </View>

            <TouchableOpacity
              style={styles.statCard}
              activeOpacity={0.75}
              onPress={() => router.push('/favorites')}
              accessibilityLabel="Favorilerim">
              <View style={styles.statIconCircleAccent}>
                <AppIcon
                  name={favoriteCount > 0 ? 'heart.fill' : 'heart'}
                  size={18}
                  color={BrandColors.accent}
                />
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
                <AppIcon name="handshake" size={18} color={BrandColors.primary} />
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
              <ActivityIndicator color={BrandColors.primary} />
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
              <AppIcon name="package" size={26} color={BrandColors.placeholder} />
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
                        <AppIcon name={getCategoryIcon(item.category)} size={20} color={BrandColors.primary} />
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
                      <AppIcon name="edit" size={15} color={BrandColors.primary} />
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
                <AppIcon name="edit" size={17} color={BrandColors.primary} />
              </View>
              <View style={styles.menuTextContainer}>
                <Text style={styles.menuTitle}>Profili Düzenle</Text>
                <Text style={styles.menuSubtitle}>Ad, fakülte, bölüm, sınıf ve profil fotoğrafı</Text>
              </View>
              <AppIcon name="chevron.right" size={14} color={BrandColors.placeholder} />
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity
              style={styles.menuRow}
              activeOpacity={0.7}
              onPress={() => router.push('/favorites')}>
              <View style={styles.menuIconContainerAccent}>
                <AppIcon
                  name={favoriteCount > 0 ? 'heart.fill' : 'heart'}
                  size={17}
                  color={BrandColors.accent}
                />
              </View>
              <View style={styles.menuTextContainer}>
                <Text style={styles.menuTitle}>Favorilerim</Text>
                <Text style={styles.menuSubtitle}>Kaydettiğin kampüs ilanları</Text>
              </View>
              <AppIcon name="chevron.right" size={14} color={BrandColors.placeholder} />
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity
              style={styles.menuRow}
              activeOpacity={0.7}
              onPress={() => router.push('/blocked-users' as never)}
              accessibilityLabel="Engellenen Kullanıcılar">
              <View style={styles.menuIconContainer}>
                <AppIcon name="block" size={17} color={BrandColors.primary} />
              </View>
              <View style={styles.menuTextContainer}>
                <Text style={styles.menuTitle}>Engellenen Kullanıcılar</Text>
                <Text style={styles.menuSubtitle}>Engellediğin kullanıcıları yönet</Text>
              </View>
              <AppIcon name="chevron.right" size={14} color={BrandColors.placeholder} />
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity
              style={styles.menuRow}
              activeOpacity={0.7}
              onPress={() => void openLegalUrl('terms')}
              accessibilityLabel="Kullanım Koşulları">
              <View style={styles.menuIconContainer}>
                <AppIcon name="info" size={17} color={BrandColors.primary} />
              </View>
              <View style={styles.menuTextContainer}>
                <Text style={styles.menuTitle}>Kullanım Koşulları</Text>
                <Text style={styles.menuSubtitle}>Platform kullanım şartlarını görüntüle</Text>
              </View>
              <AppIcon name="chevron.right" size={14} color={BrandColors.placeholder} />
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity
              style={styles.menuRow}
              activeOpacity={0.7}
              onPress={() => void openLegalUrl('privacy')}
              accessibilityLabel="Gizlilik Politikası">
              <View style={styles.menuIconContainer}>
                <AppIcon name="shield" size={17} color={BrandColors.primary} />
              </View>
              <View style={styles.menuTextContainer}>
                <Text style={styles.menuTitle}>Gizlilik Politikası</Text>
                <Text style={styles.menuSubtitle}>Veri güvenliği ve gizlilik ilkeleri</Text>
              </View>
              <AppIcon name="chevron.right" size={14} color={BrandColors.placeholder} />
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity
              style={styles.menuRow}
              activeOpacity={0.7}
              onPress={() => void openLegalUrl('kvkk')}
              accessibilityLabel="KVKK Aydınlatma Metni">
              <View style={styles.menuIconContainer}>
                <AppIcon name="info" size={17} color={BrandColors.primary} />
              </View>
              <View style={styles.menuTextContainer}>
                <Text style={styles.menuTitle}>KVKK Aydınlatma Metni</Text>
                <Text style={styles.menuSubtitle}>6698 sayılı Kanun kapsamında bilgilendirme</Text>
              </View>
              <AppIcon name="chevron.right" size={14} color={BrandColors.placeholder} />
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity
              style={styles.menuRow}
              activeOpacity={0.7}
              disabled={isLoggingOut}
              onPress={() => handleLogout(true)}>
              <View style={styles.menuIconContainer}>
                <AppIcon name="shield" size={17} color={BrandColors.primary} />
              </View>
              <View style={styles.menuTextContainer}>
                <Text style={styles.menuTitle}>Tüm Cihazlardan Çıkış Yap</Text>
                <Text style={styles.menuSubtitle}>Tüm aktif oturum ve tokenları iptal et</Text>
              </View>
              <AppIcon name="chevron.right" size={14} color={BrandColors.placeholder} />
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity
              style={styles.menuRow}
              activeOpacity={0.7}
              disabled={isLoggingOut || isDeletingAccount}
              onPress={handleRequestDeleteAccount}
              accessibilityLabel="Hesabımı Sil">
              <View style={styles.menuIconContainerDanger}>
                <AppIcon name="trash" size={17} color={BrandColors.danger} />
              </View>
              <View style={styles.menuTextContainer}>
                <Text style={styles.menuTitleDanger}>Hesabımı Sil</Text>
                <Text style={styles.menuSubtitle}>
                  Hesabını ve kişisel verilerini kalıcı olarak sil
                </Text>
              </View>
              <AppIcon name="chevron.right" size={14} color={BrandColors.placeholder} />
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
        onRequestClose={closeEditModal}>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom + 16, 24) }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Profili Düzenle</Text>
              <TouchableOpacity
                onPress={closeEditModal}
                disabled={isSavingProfile || isPickingAvatar || isRemovingAvatar}
                accessibilityLabel="Kapat">
                <AppIcon name="close" size={20} color={BrandColors.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {editError && (
                <View style={styles.editErrorBox}>
                  <Text style={styles.editErrorText}>{editError}</Text>
                </View>
              )}

              {/* Profil Fotoğrafı Seçimi */}
              <View style={styles.avatarEditorCard}>
                <View style={styles.avatarPreviewCircle}>
                  {modalAvatarPreviewUri ? (
                    <Image
                      source={{ uri: modalAvatarPreviewUri }}
                      style={styles.avatarImage}
                      contentFit="cover"
                    />
                  ) : (
                    <Text style={styles.avatarPreviewText}>{initials}</Text>
                  )}
                </View>

                <View style={styles.avatarEditorInfo}>
                  <Text style={styles.avatarEditorTitle}>Profil Fotoğrafı</Text>
                  <Text style={styles.avatarEditorHint}>
                    {selectedAvatar
                      ? 'Yeni fotoğraf seçildi. Kaydet dediğinizde yüklenecek.'
                      : 'Galeriden JPG, PNG veya WebP (maks. 5 MB) seçin.'}
                  </Text>
                  <View style={styles.avatarEditorActions}>
                    <TouchableOpacity
                      style={[
                        styles.pickAvatarBtn,
                        (isSavingProfile || isPickingAvatar || isRemovingAvatar) &&
                          styles.saveBtnDisabled,
                      ]}
                      onPress={() => void handlePickAvatar()}
                      disabled={isSavingProfile || isPickingAvatar || isRemovingAvatar}
                      activeOpacity={0.8}>
                      {isPickingAvatar ? (
                        <ActivityIndicator size="small" color={BrandColors.primary} />
                      ) : (
                        <>
                          <AppIcon name="photo" size={15} color={BrandColors.primary} />
                          <Text style={styles.pickAvatarBtnText}>
                            {selectedAvatar ? 'Değiştir' : 'Galeriden Seç'}
                          </Text>
                        </>
                      )}
                    </TouchableOpacity>

                    {selectedAvatar && !isSavingProfile && !isRemovingAvatar && (
                      <TouchableOpacity
                        style={styles.clearAvatarSelectionBtn}
                        onPress={() => setSelectedAvatar(null)}
                        activeOpacity={0.8}>
                        <Text style={styles.clearAvatarSelectionText}>Vazgeç</Text>
                      </TouchableOpacity>
                    )}

                    {resolvedAvatarUrl && (
                      <TouchableOpacity
                        style={[
                          styles.removeAvatarBtn,
                          (isSavingProfile || isPickingAvatar || isRemovingAvatar) &&
                            styles.saveBtnDisabled,
                        ]}
                        onPress={confirmRemoveAvatar}
                        disabled={isSavingProfile || isPickingAvatar || isRemovingAvatar}
                        activeOpacity={0.8}
                        accessibilityRole="button"
                        accessibilityLabel="Profil fotoğrafını kaldır">
                        {isRemovingAvatar ? (
                          <ActivityIndicator size="small" color={BrandColors.danger} />
                        ) : (
                          <>
                            <AppIcon name="trash" size={14} color={BrandColors.danger} />
                            <Text style={styles.removeAvatarBtnText}>
                              Profil fotoğrafını kaldır
                            </Text>
                          </>
                        )}
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              </View>

              <View style={styles.formField}>
                <Text style={styles.formLabel}>Ad Soyad *</Text>
                <TextInput
                  style={styles.formInput}
                  value={editFullName}
                  onChangeText={setEditFullName}
                  placeholder="Ad Soyad"
                  placeholderTextColor={BrandColors.placeholder}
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
                  placeholderTextColor={BrandColors.placeholder}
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
                  placeholderTextColor={BrandColors.placeholder}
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
                  placeholderTextColor={BrandColors.placeholder}
                  editable={!isSavingProfile}
                />
              </View>

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={styles.cancelBtn}
                  onPress={closeEditModal}
                  disabled={isSavingProfile || isPickingAvatar || isRemovingAvatar}>
                  <Text style={styles.cancelBtnText}>İptal</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.saveBtn,
                    (isSavingProfile || isPickingAvatar || isRemovingAvatar) &&
                      styles.saveBtnDisabled,
                  ]}
                  onPress={() => void handleSaveProfile()}
                  disabled={isSavingProfile || isPickingAvatar || isRemovingAvatar}>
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

      {/* İkinci Hesap Silme Onay Modalı */}
      <Modal
        visible={isDeleteModalOpen}
        animationType="fade"
        transparent
        onRequestClose={closeDeleteModal}>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom + 16, 24) }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.deleteModalTitle}>Hesabı Kalıcı Olarak Sil</Text>
              <TouchableOpacity
                onPress={closeDeleteModal}
                disabled={isDeletingAccount}
                accessibilityLabel="Kapat">
                <AppIcon name="close" size={20} color={BrandColors.textMuted} />
              </TouchableOpacity>
            </View>

            <View style={styles.deleteWarningBox}>
              <Text style={styles.deleteWarningText}>
                Bu işlem geri alınamaz. Profil bilgileriniz anonimleştirilecek, ilanlarınız,
                favorileriniz, bildirimleriniz, profil fotoğrafınız ve tüm oturum tokenlarınız
                kalıcı olarak silinecektir.
              </Text>
            </View>

            {deleteError && (
              <View style={styles.editErrorBox}>
                <Text style={styles.editErrorText}>{deleteError}</Text>
              </View>
            )}

            <View style={styles.formField}>
              <Text style={styles.formLabel}>Onaylamak için aşağıya SİL yazın</Text>
              <TextInput
                style={styles.formInput}
                value={deleteConfirmText}
                onChangeText={setDeleteConfirmText}
                placeholder="SİL"
                placeholderTextColor={BrandColors.placeholder}
                autoCapitalize="characters"
                autoCorrect={false}
                editable={!isDeletingAccount}
              />
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={closeDeleteModal}
                disabled={isDeletingAccount}>
                <Text style={styles.cancelBtnText}>Vazgeç</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.deleteConfirmBtn,
                  (!isDeleteConfirmed || isDeletingAccount) && styles.saveBtnDisabled,
                ]}
                onPress={() => void handleConfirmDeleteAccount()}
                disabled={!isDeleteConfirmed || isDeletingAccount}
                accessibilityLabel="Hesabımı Kalıcı Olarak Sil">
                {isDeletingAccount ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.saveBtnText}>Hesabı Sil</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
    backgroundColor: BrandColors.background,
  },
  header: {
    backgroundColor: BrandColors.primary,
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  headerTitle: {
    fontSize: 22,
    fontFamily: BrandFonts.semibold,
    color: '#FFFFFF',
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
    backgroundColor: BrandColors.surface,
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
    borderColor: BrandColors.border,
    marginBottom: 18,
  },
  avatarCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: BrandColors.primarySoft,
    borderWidth: 1.5,
    borderColor: BrandColors.border,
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
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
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
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
    flexShrink: 1,
  },
  verifiedIconWrap: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: BrandColors.primarySoft,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emailText: {
    fontSize: 12.5,
    color: BrandColors.textMuted,
    marginTop: 2,
  },
  universityText: {
    fontSize: 12,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
    marginTop: 3,
  },
  facultyText: {
    fontSize: 12,
    color: BrandColors.textMuted,
    marginTop: 2,
  },
  badgesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  neutralBadge: {
    backgroundColor: BrandColors.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  neutralBadgeText: {
    fontSize: 11,
    fontFamily: BrandFonts.medium,
    color: BrandColors.textMuted,
  },
  roleBadge: {
    backgroundColor: BrandColors.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  roleBadgeText: {
    fontSize: 11,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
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
    backgroundColor: BrandColors.accentSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#FCD9B6',
  },
  studentVerifiedBadgeText: {
    fontSize: 11,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.accentText,
  },
  editButton: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: BrandColors.surfaceMuted,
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
    fontSize: 12.5,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  sectionActionLink: {
    fontSize: 13,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.accentText,
    marginBottom: 8,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  statCard: {
    flex: 1,
    backgroundColor: BrandColors.surface,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: BrandColors.border,
  },
  statIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: BrandColors.primarySoft,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  statIconCircleAccent: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: BrandColors.accentSoft,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  statNumber: {
    fontSize: 18,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
  statLabel: {
    fontSize: 11.5,
    color: BrandColors.textMuted,
    fontFamily: BrandFonts.medium,
    marginTop: 2,
  },
  stateCard: {
    backgroundColor: BrandColors.surface,
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: BrandColors.border,
    gap: 6,
  },
  stateTitle: {
    fontSize: 14,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
  stateText: {
    fontSize: 12.5,
    color: BrandColors.textMuted,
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
    backgroundColor: BrandColors.accent,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontFamily: BrandFonts.semibold,
  },
  myListingsCard: {
    backgroundColor: BrandColors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BrandColors.border,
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
    backgroundColor: BrandColors.surfaceMuted,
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
    fontFamily: BrandFonts.semibold,
    color: BrandColors.accentText,
  },
  myListingCategory: {
    fontSize: 11,
    color: BrandColors.textMuted,
    flexShrink: 1,
  },
  myListingTitle: {
    fontSize: 14,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.text,
    marginTop: 2,
  },
  myListingPrice: {
    fontSize: 12.5,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
    marginTop: 2,
  },
  inlineEditBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: BrandColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuCard: {
    backgroundColor: BrandColors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BrandColors.border,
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
    backgroundColor: BrandColors.primarySoft,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  menuIconContainerAccent: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: BrandColors.accentSoft,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  menuTextContainer: {
    flex: 1,
  },
  menuTitle: {
    fontSize: 14,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.text,
  },
  menuSubtitle: {
    fontSize: 12,
    color: BrandColors.textMuted,
    marginTop: 1,
  },
  divider: {
    height: 1,
    backgroundColor: BrandColors.borderSubtle,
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
    fontFamily: BrandFonts.semibold,
    color: '#DC2626',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: BrandColors.surface,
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
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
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
  avatarEditorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: BrandColors.background,
    borderWidth: 1,
    borderColor: BrandColors.border,
    borderRadius: 14,
    padding: 12,
    gap: 14,
    marginBottom: 16,
  },
  avatarPreviewCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: BrandColors.primarySoft,
    borderWidth: 2,
    borderColor: BrandColors.border,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarPreviewText: {
    fontSize: 22,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
  avatarEditorInfo: {
    flex: 1,
  },
  avatarEditorTitle: {
    fontSize: 13.5,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
  avatarEditorHint: {
    fontSize: 11.5,
    color: BrandColors.textMuted,
    marginTop: 2,
    lineHeight: 16,
  },
  avatarEditorActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    flexWrap: 'wrap',
  },
  pickAvatarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: BrandColors.primarySoft,
    borderWidth: 1,
    borderColor: '#CBD8E8',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  pickAvatarBtnText: {
    fontSize: 12.5,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
  clearAvatarSelectionBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: BrandColors.border,
    backgroundColor: BrandColors.surface,
  },
  clearAvatarSelectionText: {
    fontSize: 12,
    fontFamily: BrandFonts.medium,
    color: BrandColors.textMuted,
  },
  removeAvatarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: BrandColors.dangerBorder,
    backgroundColor: BrandColors.dangerSoft,
  },
  removeAvatarBtnText: {
    fontSize: 12,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.danger,
  },
  formField: {
    marginBottom: 12,
  },
  formLabel: {
    fontSize: 12.5,
    fontFamily: BrandFonts.medium,
    color: BrandColors.primary,
    marginBottom: 6,
  },
  formInput: {
    backgroundColor: BrandColors.background,
    borderWidth: 1.5,
    borderColor: BrandColors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 46,
    fontSize: 14,
    color: BrandColors.text,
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
    borderColor: BrandColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 14,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.textMuted,
  },
  saveBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: BrandColors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnDisabled: {
    opacity: 0.7,
  },
  saveBtnText: {
    fontSize: 14,
    fontFamily: BrandFonts.semibold,
    color: '#FFFFFF',
  },
  menuIconContainerDanger: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: BrandColors.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuTitleDanger: {
    fontSize: 14,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.danger,
  },
  deleteModalTitle: {
    fontSize: 18,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.danger,
  },
  deleteWarningBox: {
    backgroundColor: BrandColors.dangerSoft,
    borderWidth: 1,
    borderColor: BrandColors.dangerBorder,
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  deleteWarningText: {
    fontSize: 13,
    lineHeight: 19,
    color: BrandColors.danger,
  },
  deleteConfirmBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: BrandColors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
