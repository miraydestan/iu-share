import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/ui/app-icon';

export default function MessagesScreen() {
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.screenContainer}>
      <StatusBar style="dark" />

      {/* Header */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top + 8, 16) }]}>
        <View style={styles.headerTitleRow}>
          <Text style={styles.headerTitle}>Mesajlar</Text>
          <View style={styles.comingSoonBadge}>
            <Text style={styles.comingSoonBadgeText}>Yakında</Text>
          </View>
        </View>
        <Text style={styles.headerSubtitle}>
          İstanbul Üniversitesi içi gerçek zamanlı mesajlaşma
        </Text>
      </View>

      {/* Phase 5 Bilgilendirme Alanı */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.contentContainer,
          { paddingBottom: Math.max(insets.bottom + 96, 112) },
        ]}
        showsVerticalScrollIndicator={false}>
        <View style={styles.placeholderCard}>
          <View style={styles.iconCircle}>
            <AppIcon name="chat" size={32} color="#0A2540" />
          </View>

          <Text style={styles.title}>Mesajlaşma Phase 5 ile Geliyor</Text>
          <Text style={styles.description}>
            Satıcılar ve ilan sahipleriyle gerçek zamanlı sohbet, anlık bildirimler ve
            okundu bilgisi özellikleri bir sonraki geliştirme aşamasında (Phase 5 — SignalR)
            devreye alınacaktır.
          </Text>

          <View style={styles.featureList}>
            <View style={styles.featureRow}>
              <AppIcon name="shield" size={16} color="#0F4C81" />
              <Text style={styles.featureText}>
                Yalnızca doğrulanmış İstanbul Üniversitesi hesapları arasında sohbet
              </Text>
            </View>
            <View style={styles.featureRow}>
              <AppIcon name="tag" size={16} color="#0F4C81" />
              <Text style={styles.featureText}>
                İlan ve ödünç taleplerine doğrudan bağlı konuşmalar
              </Text>
            </View>
            <View style={styles.featureRow}>
              <AppIcon name="clock" size={16} color="#0F4C81" />
              <Text style={styles.featureText}>
                Gerçek zamanlı mesaj iletimi ve teslim süreci takibi
              </Text>
            </View>
          </View>

          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={styles.primaryButton}
              activeOpacity={0.85}
              onPress={() => router.navigate('/home')}>
              <AppIcon name="search" size={16} color="#FFFFFF" />
              <Text style={styles.primaryButtonText}>İlanları Keşfet</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secondaryButton}
              activeOpacity={0.85}
              onPress={() => router.navigate('/borrow-requests')}>
              <AppIcon name="handshake" size={16} color="#0A2540" />
              <Text style={styles.secondaryButtonText}>Ödünç Talepleri</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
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
    paddingHorizontal: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0A2540',
    letterSpacing: -0.4,
  },
  comingSoonBadge: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  comingSoonBadgeText: {
    color: '#1D4ED8',
    fontSize: 11,
    fontWeight: '700',
  },
  headerSubtitle: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 4,
  },
  scrollView: {
    flex: 1,
  },
  contentContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingTop: 24,
  },
  placeholderCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 24,
    alignItems: 'center',
    shadowColor: '#0A2540',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 18,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0A2540',
    textAlign: 'center',
    marginBottom: 8,
  },
  description: {
    fontSize: 13,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  featureList: {
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 10,
    marginBottom: 22,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  featureText: {
    flex: 1,
    fontSize: 12,
    color: '#334155',
    lineHeight: 17,
  },
  actionsRow: {
    width: '100%',
    gap: 10,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0A2540',
    paddingVertical: 13,
    borderRadius: 12,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingVertical: 12,
    borderRadius: 12,
  },
  secondaryButtonText: {
    color: '#0A2540',
    fontSize: 13,
    fontWeight: '700',
  },
});
