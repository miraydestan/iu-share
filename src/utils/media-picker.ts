import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import {
  ensureMediaLibraryPermissionWithDeps,
  filterAndMapPickedAssets,
  MAX_IMAGE_SIZE_BYTES,
  type MappedPickedImage,
} from '@/utils/media-picker-core';

export { MAX_IMAGE_SIZE_BYTES };

export type PickedImageFile = MappedPickedImage;

export interface PickImageResult {
  canceled: boolean;
  permissionDenied: boolean;
  images: PickedImageFile[];
  rejectedReason?: string;
}

export async function pickImagesFromGallery(options?: {
  allowsMultipleSelection?: boolean;
  selectionLimit?: number;
  quality?: number;
}): Promise<PickImageResult> {
  const hasPermission = await ensureMediaLibraryPermissionWithDeps({
    platform: Platform.OS,
    getPermissions: () => ImagePicker.getMediaLibraryPermissionsAsync(),
    requestPermissions: () => ImagePicker.requestMediaLibraryPermissionsAsync(),
  });

  if (!hasPermission) {
    return {
      canceled: true,
      permissionDenied: true,
      images: [],
    };
  }

  const allowsMultipleSelection = options?.allowsMultipleSelection ?? false;
  const selectionLimit = options?.selectionLimit ?? (allowsMultipleSelection ? 5 : 1);

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection,
    selectionLimit,
    quality: options?.quality ?? 0.82,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return {
      canceled: true,
      permissionDenied: false,
      images: [],
    };
  }

  const { images: accepted, rejectedReason } = filterAndMapPickedAssets(result.assets);

  return {
    canceled: accepted.length === 0 && !rejectedReason,
    permissionDenied: false,
    images: accepted,
    rejectedReason,
  };
}

interface ReactNativeFormDataFile {
  uri: string;
  name: string;
  type: string;
}

export function appendPickedImageToFormData(
  formData: FormData,
  fieldName: string,
  image: PickedImageFile
): void {
  if (Platform.OS === 'web' && image.webFile) {
    formData.append(fieldName, image.webFile, image.fileName);
    return;
  }

  const filePart: ReactNativeFormDataFile = {
    uri: image.uri,
    name: image.fileName,
    type: image.mimeType,
  };

  formData.append(fieldName, filePart as unknown as Blob);
}

export function generateClientMessageId(): string {
  // RFC 4122 v4 UUID using crypto.getRandomValues when available, safe fallback otherwise.
  const bytes = new Uint8Array(16);
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    cryptoObj.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
