import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;

export interface PickedImageFile {
  uri: string;
  fileName: string;
  mimeType: string;
  fileSize?: number;
  width?: number;
  height?: number;
  webFile?: File;
}

export interface PickImageResult {
  canceled: boolean;
  permissionDenied: boolean;
  images: PickedImageFile[];
  rejectedReason?: string;
}

const SUPPORTED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

function inferMimeType(uri: string, providedMime?: string | null): string {
  if (providedMime && SUPPORTED_MIME_TYPES.has(providedMime.toLowerCase())) {
    return providedMime.toLowerCase() === 'image/jpg'
      ? 'image/jpeg'
      : providedMime.toLowerCase();
  }

  const lower = uri.toLowerCase().split('?')[0];
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

function inferFileName(uri: string, providedName: string | null | undefined, mimeType: string): string {
  if (providedName && providedName.trim().length > 0) {
    return providedName.trim();
  }

  const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  const lastSegment = uri.split('/').pop()?.split('?')[0];
  if (lastSegment && /\.(jpe?g|png|webp)$/i.test(lastSegment)) {
    return lastSegment;
  }

  return `photo_${Date.now()}.${ext}`;
}

export async function pickImagesFromGallery(options?: {
  allowsMultipleSelection?: boolean;
  selectionLimit?: number;
  quality?: number;
}): Promise<PickImageResult> {
  if (Platform.OS !== 'web') {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      return {
        canceled: true,
        permissionDenied: true,
        images: [],
      };
    }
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

  const accepted: PickedImageFile[] = [];
  let rejectedReason: string | undefined;

  for (const asset of result.assets) {
    if (asset.fileSize && asset.fileSize > MAX_IMAGE_SIZE_BYTES) {
      rejectedReason = 'Bazı görseller 5 MB sınırını aştığı için eklenmedi.';
      continue;
    }

    const mimeType = inferMimeType(asset.uri, asset.mimeType);
    if (!SUPPORTED_MIME_TYPES.has(mimeType)) {
      rejectedReason = 'Yalnızca JPG, PNG ve WebP görseller desteklenir.';
      continue;
    }

    accepted.push({
      uri: asset.uri,
      fileName: inferFileName(asset.uri, asset.fileName, mimeType),
      mimeType,
      fileSize: asset.fileSize,
      width: asset.width,
      height: asset.height,
      webFile: asset.file,
    });
  }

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
