import {
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/ui/app-icon';
import { LEGAL_DOCUMENTS, type LegalDocumentKey } from '@/constants/legal';
import { BrandColors, BrandFonts } from '@/constants/theme';

interface LegalDocumentModalProps {
  documentKey: LegalDocumentKey | null;
  onClose: () => void;
}

export function LegalDocumentModal({ documentKey, onClose }: LegalDocumentModalProps) {
  const insets = useSafeAreaInsets();
  const doc = documentKey ? LEGAL_DOCUMENTS[documentKey] : null;

  return (
    <Modal
      visible={doc !== null}
      animationType="slide"
      presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
      onRequestClose={onClose}>
      <View
        style={[
          styles.container,
          {
            paddingTop: Platform.OS === 'ios' ? 16 : insets.top + 12,
            paddingBottom: insets.bottom + 16,
          },
        ]}>
        <View style={styles.header}>
          <View style={styles.headerTextWrap}>
            <Text style={styles.title}>{doc?.title}</Text>
            {doc?.subtitle ? <Text style={styles.subtitle}>{doc.subtitle}</Text> : null}
          </View>
          <TouchableOpacity
            style={styles.closeButton}
            onPress={onClose}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Kapat">
            <AppIcon name="close" size={20} color={BrandColors.primary} />
          </TouchableOpacity>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator>
          <Text style={styles.bodyText}>{doc?.body}</Text>
        </ScrollView>

        <View style={styles.footer}>
          <TouchableOpacity style={styles.confirmButton} activeOpacity={0.88} onPress={onClose}>
            <Text style={styles.confirmButtonText}>Kapat</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BrandColors.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: BrandColors.border,
    gap: 12,
  },
  headerTextWrap: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: BrandFonts.semibold,
    color: BrandColors.primary,
  },
  subtitle: {
    fontSize: 12,
    fontFamily: BrandFonts.medium,
    color: BrandColors.textMuted,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: BrandColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  bodyText: {
    fontSize: 14,
    lineHeight: 22,
    fontFamily: BrandFonts.medium,
    color: BrandColors.text,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: BrandColors.border,
  },
  confirmButton: {
    height: 46,
    borderRadius: 12,
    backgroundColor: BrandColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    fontFamily: BrandFonts.semibold,
  },
});
