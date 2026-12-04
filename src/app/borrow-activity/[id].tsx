import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/ui/app-icon';
import { BrandColors, BrandFonts } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { ApiError, getErrorMessage } from '@/services/api-error';
import { borrowService } from '@/services/borrow-service';
import { formatTurkishDate } from '@/services/listing-mapper';
import type { BorrowRequestDto, BorrowTransactionDto } from '@/types/api';

const REQUEST_STATUS_LABELS: Record<BorrowRequestDto['status'], string> = {
  Pending: 'Onay Bekliyor',
  Approved: 'Onaylandı',
  Rejected: 'Reddedildi',
  Cancelled: 'İptal Edildi',
};

const TX_STATUS_LABELS: Record<BorrowTransactionDto['status'], string> = {
  AwaitingHandover: 'Teslim Bekleniyor',
  Borrowed: 'Ödünç Verildi',
  ReturnRequested: 'İade Talep Edildi',
  Returned: 'İade Edildi',
  Overdue: 'Gecikmiş',
  Disputed: 'Anlaşmazlık',
  Cancelled: 'İptal Edildi',
};

export default function BorrowActivityDetailScreen() {
  const { id, kind } = useLocalSearchParams<{
    id: string | string[];
    kind?: string | string[];
  }>();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  const targetId = Array.isArray(id) ? id[0] : id;
  const resolvedKind = Array.isArray(kind) ? kind[0] : kind;

  const [borrowRequest, setBorrowRequest] = useState<BorrowRequestDto | null>(null);
  const [transaction, setTransaction] = useState<BorrowTransactionDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isMutating, setIsMutating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!targetId) {
      setErrorMessage('Geçersiz işlem kimliği.');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    try {
      if (resolvedKind === 'transaction') {
        const tx = await borrowService.getTransactionById(targetId);
        setTransaction(tx);
        setBorrowRequest(null);
      } else if (resolvedKind === 'request') {
        const req = await borrowService.getRequestById(targetId);
        setBorrowRequest(req);
        if (req.transactionId) {
          const tx = await borrowService.getTransactionById(req.transactionId).catch(() => null);
          setTransaction(tx);
        } else {
          setTransaction(null);
        }
      } else {
        try {
          const tx = await borrowService.getTransactionById(targetId);
          setTransaction(tx);
          setBorrowRequest(null);
        } catch (err) {
          if (err instanceof ApiError && err.status === 404) {
            const req = await borrowService.getRequestById(targetId);
            setBorrowRequest(req);
            setTransaction(null);
          } else {
            throw err;
          }
        }
      }
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Ödünç işlemi yüklenemedi.'));
    } finally {
      setIsLoading(false);
    }
  }, [resolvedKind, targetId]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void loadData();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [loadData]);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/notifications');
    }
  };

  const runAction = async (action: () => Promise<void>) => {
    if (isMutating) return;
    setIsMutating(true);
    try {
      await action();
      await loadData();
    } catch (err) {
      Alert.alert('İşlem Başarısız', getErrorMessage(err));
    } finally {
      setIsMutating(false);
    }
  };

  const activeListing = transaction?.listing ?? borrowRequest?.listing ?? null;
  const borrower = transaction?.borrower ?? borrowRequest?.borrower ?? null;
  const lender = transaction?.lender ?? borrowRequest?.lender ?? null;
  const isLender = Boolean(user?.id && lender?.id === user.id);
  const isBorrower = Boolean(user?.id && borrower?.id === user.id);
  const isInitiator = Boolean(user?.id && borrowRequest?.initiatedByUserId === user.id);

  const openListing = () => {
    if (!activeListing) return;
    if (activeListing.type === 'BorrowNeed') {
      router.push({ pathname: '/borrow-request/[id]', params: { id: activeListing.id } });
    } else {
      router.push({ pathname: '/listing/[id]', params: { id: activeListing.id } });
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      <View style={[styles.header, { paddingTop: Math.max(insets.top + 10, 18) }]}>
        <TouchableOpacity style={styles.headerBtn} onPress={handleBack} accessibilityLabel="Geri">
          <AppIcon name="arrowLeft" size={18} color={BrandColors.onPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Ödünç İşlem Detayı</Text>
        <View style={styles.headerSpacer} />
      </View>

      {isLoading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={BrandColors.primary} />
          <Text style={styles.mutedText}>İşlem yükleniyor...</Text>
        </View>
      ) : errorMessage ? (
        <View style={styles.centerBox}>
          <Text style={styles.errorText}>{errorMessage}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => void loadData()}>
            <Text style={styles.retryBtnText}>Tekrar Dene</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom + 24, 32) },
          ]}>
          {activeListing && (
            <TouchableOpacity style={styles.card} activeOpacity={0.8} onPress={openListing}>
              <Text style={styles.sectionLabel}>İlgili İlan</Text>
              <Text style={styles.listingTitle}>{activeListing.title}</Text>
              <Text style={styles.listingMeta}>Konum: {activeListing.location}</Text>
              <Text style={styles.linkText}>İlan detayını aç →</Text>
            </TouchableOpacity>
          )}

          {transaction ? (
            <View style={styles.card}>
              <Text style={styles.sectionLabel}>İşlem Durumu</Text>
              <View style={styles.statusPill}>
                <Text style={styles.statusPillText}>{TX_STATUS_LABELS[transaction.status]}</Text>
              </View>

              {borrower && (
                <Text style={styles.detailRow}>Ödünç Alan: {borrower.fullName}</Text>
              )}
              {lender && (
                <Text style={styles.detailRow}>Ödünç Veren: {lender.fullName}</Text>
              )}
              {transaction.handoverLocation && (
                <Text style={styles.detailRow}>Teslim Yeri: {transaction.handoverLocation}</Text>
              )}
              {transaction.dueDateUtc && (
                <Text style={styles.detailRow}>
                  Son İade Tarihi: {formatTurkishDate(transaction.dueDateUtc)}
                </Text>
              )}
              {transaction.notes && (
                <Text style={styles.detailRow}>Not: {transaction.notes}</Text>
              )}

              <View style={styles.actionsColumn}>
                {transaction.status === 'AwaitingHandover' && isLender && (
                  <TouchableOpacity
                    style={styles.primaryAction}
                    disabled={isMutating}
                    onPress={() =>
                      void runAction(async () => {
                        await borrowService.recordHandover(transaction.id);
                      })
                    }>
                    <Text style={styles.primaryActionText}>Teslim Edildi Olarak İşaretle</Text>
                  </TouchableOpacity>
                )}

                {transaction.status === 'AwaitingHandover' && (isLender || isBorrower) && (
                  <TouchableOpacity
                    style={styles.dangerAction}
                    disabled={isMutating}
                    onPress={() =>
                      void runAction(async () => {
                        await borrowService.cancelTransaction(transaction.id);
                      })
                    }>
                    <Text style={styles.dangerActionText}>İşlemi İptal Et</Text>
                  </TouchableOpacity>
                )}

                {transaction.status === 'Borrowed' &&
                  isBorrower &&
                  !transaction.borrowerConfirmedReceiptAtUtc && (
                    <TouchableOpacity
                      style={styles.secondaryAction}
                      disabled={isMutating}
                      onPress={() =>
                        void runAction(async () => {
                          await borrowService.confirmReceipt(transaction.id);
                        })
                      }>
                      <Text style={styles.secondaryActionText}>Teslim Aldığımı Onayla</Text>
                    </TouchableOpacity>
                  )}

                {(transaction.status === 'Borrowed' || transaction.status === 'Overdue') &&
                  isBorrower && (
                    <TouchableOpacity
                      style={styles.primaryAction}
                      disabled={isMutating}
                      onPress={() =>
                        void runAction(async () => {
                          await borrowService.requestReturn(transaction.id);
                        })
                      }>
                      <Text style={styles.primaryActionText}>İade Talebi Başlat</Text>
                    </TouchableOpacity>
                  )}

                {(transaction.status === 'Borrowed' ||
                  transaction.status === 'Overdue' ||
                  transaction.status === 'ReturnRequested') &&
                  isLender && (
                    <TouchableOpacity
                      style={styles.primaryAction}
                      disabled={isMutating}
                      onPress={() =>
                        void runAction(async () => {
                          await borrowService.confirmReturn(transaction.id);
                        })
                      }>
                      <Text style={styles.primaryActionText}>İadeyi Onayla</Text>
                    </TouchableOpacity>
                  )}
              </View>
            </View>
          ) : (
            borrowRequest && (
              <View style={styles.card}>
                <Text style={styles.sectionLabel}>Talep Durumu</Text>
                <View style={styles.statusPill}>
                  <Text style={styles.statusPillText}>
                    {REQUEST_STATUS_LABELS[borrowRequest.status]}
                  </Text>
                </View>

                {borrower && (
                  <Text style={styles.detailRow}>Ödünç Alan: {borrower.fullName}</Text>
                )}
                {lender && (
                  <Text style={styles.detailRow}>Ödünç Veren: {lender.fullName}</Text>
                )}
                {borrowRequest.requestedDurationText && (
                  <Text style={styles.detailRow}>
                    Süre: {borrowRequest.requestedDurationText}
                  </Text>
                )}
                {borrowRequest.message && (
                  <Text style={styles.detailRow}>Mesaj: {borrowRequest.message}</Text>
                )}
                {borrowRequest.responseNote && (
                  <Text style={styles.detailRow}>Yanıt Notu: {borrowRequest.responseNote}</Text>
                )}

                {borrowRequest.status === 'Pending' && (
                  <View style={styles.actionsColumn}>
                    {!isInitiator && (isLender || isBorrower) && (
                      <>
                        <TouchableOpacity
                          style={styles.primaryAction}
                          disabled={isMutating}
                          onPress={() =>
                            void runAction(async () => {
                              await borrowService.approveRequest(borrowRequest.id);
                            })
                          }>
                          <Text style={styles.primaryActionText}>Talebi Onayla</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={styles.dangerAction}
                          disabled={isMutating}
                          onPress={() =>
                            void runAction(async () => {
                              await borrowService.rejectRequest(borrowRequest.id);
                            })
                          }>
                          <Text style={styles.dangerActionText}>Talebi Reddet</Text>
                        </TouchableOpacity>
                      </>
                    )}

                    {isInitiator && (
                      <TouchableOpacity
                        style={styles.dangerAction}
                        disabled={isMutating}
                        onPress={() =>
                          void runAction(async () => {
                            await borrowService.cancelRequest(borrowRequest.id);
                          })
                        }>
                        <Text style={styles.dangerActionText}>Talebi İptal Et</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}
              </View>
            )
          )}
        </ScrollView>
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
    backgroundColor: BrandColors.primary,
    paddingHorizontal: 16,
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSpacer: {
    width: 38,
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.onPrimary,
  },
  scrollContent: {
    padding: 16,
    gap: 14,
  },
  card: {
    backgroundColor: BrandColors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: BrandColors.border,
    gap: 8,
  },
  sectionLabel: {
    fontSize: 12,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.textMuted,
    textTransform: 'uppercase',
  },
  listingTitle: {
    fontSize: 17,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.text,
  },
  listingMeta: {
    fontSize: 13,
    color: BrandColors.textBody,
  },
  linkText: {
    fontSize: 13,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.accentText,
    marginTop: 2,
  },
  statusPill: {
    alignSelf: 'flex-start',
    backgroundColor: BrandColors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    marginBottom: 4,
  },
  statusPillText: {
    fontSize: 12,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
  detailRow: {
    fontSize: 14,
    lineHeight: 20,
    color: BrandColors.textBody,
  },
  actionsColumn: {
    marginTop: 8,
    gap: 10,
  },
  primaryAction: {
    backgroundColor: BrandColors.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryActionText: {
    fontSize: 14,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.onPrimary,
  },
  secondaryAction: {
    backgroundColor: BrandColors.primarySoft,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  secondaryActionText: {
    fontSize: 14,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
  dangerAction: {
    backgroundColor: BrandColors.dangerSoft,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: BrandColors.dangerBorder,
  },
  dangerActionText: {
    fontSize: 14,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.danger,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  mutedText: {
    fontSize: 14,
    fontFamily: BrandFonts.medium,
    color: BrandColors.textMuted,
  },
  errorText: {
    fontSize: 14,
    textAlign: 'center',
    color: BrandColors.danger,
  },
  retryBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: BrandColors.primary,
  },
  retryBtnText: {
    fontSize: 13,
    fontFamily: BrandFonts.semibold,
    color: BrandColors.onPrimary,
  },
});
