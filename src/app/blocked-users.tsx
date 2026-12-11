import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/ui/app-icon';
import { BrandColors, BrandFonts } from '@/constants/theme';
import { getErrorMessage } from '@/services/api-error';
import { userService } from '@/services/user-service';
import type { BlockedUserDto } from '@/types/api';
import { resolveMediaUrl } from '@/config/api';

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'V';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function BlockedUsersScreen() {
  const insets = useSafeAreaInsets();
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [unblockingUserId, setUnblockingUserId] = useState<string | null>(null);

  const loadBlockedUsers = useCallback(async () => {
    setErrorMessage(null);
    try {
      const items = await userService.getBlockedUsers();
      setBlockedUsers(items);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Engellenen kullanıcılar yüklenemedi.'));
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const items = await userService.getBlockedUsers();
        if (active) {
          setBlockedUsers(items);
          setErrorMessage(null);
        }
      } catch (err) {
        if (active) {
          setErrorMessage(getErrorMessage(err, 'Engellenen kullanıcılar yüklenemedi.'));
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const handleUnblock = (target: BlockedUserDto) => {
    if (unblockingUserId) return;

    Alert.alert(
      'Engeli Kaldır',
      `${target.fullName} adlı kullanıcının engelini kaldırmak istediğinize emin misiniz?`,
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Engeli Kaldır',
          onPress: () => {
            void (async () => {
              setUnblockingUserId(target.userId);
              try {
                await userService.unblockUser(target.userId);
                setBlockedUsers((prev) => prev.filter((item) => item.userId !== target.userId));
              } catch (err) {
                Alert.alert('İşlem Başarısız', getErrorMessage(err, 'Engel kaldırılamadı.'));
              } finally {
                setUnblockingUserId(null);
              }
            })();
          },
        },
      ]
    );
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
          activeOpacity={0.75}
          accessibilityLabel="Geri">
          <AppIcon name="arrow.left" size={20} color={BrandColors.primary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Engellenen Kullanıcılar</Text>
        <View style={styles.headerSpacer} />
      </View>

      {isLoading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={BrandColors.primary} />
          <Text style={styles.stateText}>Engellenen kullanıcılar yükleniyor...</Text>
        </View>
      ) : errorMessage ? (
        <View style={styles.centerBox}>
          <Text style={styles.errorText}>{errorMessage}</Text>
          <TouchableOpacity
            style={styles.retryButton}
            activeOpacity={0.85}
            onPress={() => {
              setIsLoading(true);
              void loadBlockedUsers();
            }}>
            <Text style={styles.retryButtonText}>Tekrar Dene</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={blockedUsers}
          keyExtractor={(item) => item.userId}
          contentContainerStyle={[
            styles.listContent,
            blockedUsers.length === 0 && styles.emptyListContent,
          ]}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => {
                setIsRefreshing(true);
                void loadBlockedUsers();
              }}
              tintColor={BrandColors.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <View style={styles.emptyIconWrap}>
                <AppIcon name="block" size={26} color={BrandColors.textMuted} />
              </View>
              <Text style={styles.emptyTitle}>Engellediğiniz kullanıcı bulunmuyor.</Text>
              <Text style={styles.emptySubtitle}>
                Bir kullanıcıyı engellediğinizde burada listelenir ve istediğiniz zaman engelini
                kaldırabilirsiniz.
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const avatarUri = resolveMediaUrl(item.avatarUrl);
            const isBusy = unblockingUserId === item.userId;

            return (
              <View style={styles.userCard}>
                <View style={styles.avatar}>
                  {avatarUri ? (
                    <Image source={{ uri: avatarUri }} style={styles.avatarImage} contentFit="cover" />
                  ) : (
                    <Text style={styles.avatarText}>{getInitials(item.fullName)}</Text>
                  )}
                </View>

                <View style={styles.userInfo}>
                  <Text style={styles.userName} numberOfLines={1}>
                    {item.fullName}
                  </Text>
                  <Text style={styles.userFaculty} numberOfLines={1}>
                    {item.faculty || 'İstanbul Üniversitesi'}
                  </Text>
                </View>

                <TouchableOpacity
                  style={[styles.unblockButton, isBusy && styles.unblockButtonDisabled]}
                  activeOpacity={0.8}
                  disabled={isBusy}
                  onPress={() => handleUnblock(item)}>
                  {isBusy ? (
                    <ActivityIndicator size="small" color={BrandColors.primary} />
                  ) : (
                    <Text style={styles.unblockButtonText}>Engeli Kaldır</Text>
                  )}
                </TouchableOpacity>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BrandColors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: BrandColors.surface,
    borderBottomWidth: 1,
    borderBottomColor: BrandColors.border,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BrandColors.primarySoft,
  },
  headerTitle: {
    fontSize: 17,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
  headerSpacer: {
    width: 38,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  stateText: {
    fontSize: 13.5,
    fontFamily: BrandFonts.medium,
    color: BrandColors.textMuted,
  },
  errorText: {
    fontSize: 14,
    fontFamily: BrandFonts.medium,
    color: BrandColors.danger,
    textAlign: 'center',
  },
  retryButton: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: BrandColors.primary,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontFamily: BrandFonts.semibold,
  },
  listContent: {
    padding: 16,
    gap: 10,
  },
  emptyListContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  emptyBox: {
    alignItems: 'center',
    paddingHorizontal: 28,
    gap: 10,
  },
  emptyIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: BrandColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 15.5,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 13,
    lineHeight: 19,
    fontFamily: BrandFonts.medium,
    color: BrandColors.textMuted,
    textAlign: 'center',
  },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: BrandColors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BrandColors.border,
    padding: 12,
    gap: 12,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: BrandColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarText: {
    fontSize: 15,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
  userInfo: {
    flex: 1,
    gap: 2,
  },
  userName: {
    fontSize: 14.5,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
  userFaculty: {
    fontSize: 12,
    fontFamily: BrandFonts.medium,
    color: BrandColors.textMuted,
  },
  unblockButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: BrandColors.primarySoft,
    borderWidth: 1,
    borderColor: BrandColors.border,
  },
  unblockButtonDisabled: {
    opacity: 0.6,
  },
  unblockButtonText: {
    fontSize: 12.5,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
});
