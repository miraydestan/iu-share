import { Alert, Linking, Platform } from 'react-native';

import { showGalleryPermissionDeniedAlertWithDeps } from '@/utils/media-picker-core';

/**
 * Displays a Turkish gallery-permission-denied alert. On iOS, offers
 * "Ayarları Aç" (opening app settings) and "Vazgeç".
 */
export function showGalleryPermissionDeniedAlert(message: string): void {
  showGalleryPermissionDeniedAlertWithDeps({
    platform: Platform.OS,
    message,
    showAlert: (title, body, buttons) => {
      Alert.alert(title, body, buttons);
    },
    openSettings: () => Linking.openSettings(),
  });
}
