export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
export const UNSUPPORTED_IMAGE_FORMAT_MESSAGE =
  'Yalnızca JPG, PNG ve WebP görseller desteklenir.';
export const IMAGE_TOO_LARGE_MESSAGE =
  'Bazı görseller 5 MB sınırını aştığı için eklenmedi.';

export const SUPPORTED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

export interface RawPickedAsset {
  uri: string;
  fileName?: string | null;
  mimeType?: string | null;
  fileSize?: number;
  width?: number;
  height?: number;
  file?: File;
}

export interface MappedPickedImage {
  uri: string;
  fileName: string;
  mimeType: string;
  fileSize?: number;
  width?: number;
  height?: number;
  webFile?: File;
}

/**
 * Infers image MIME type from both provided metadata and URI extension,
 * explicitly identifying HEIC/HEIF so unsupported formats are not mislabeled as JPEG.
 */
export function inferImageMimeType(uri: string, providedMime?: string | null): string {
  const normalizedMime = providedMime?.trim().toLowerCase();

  if (normalizedMime) {
    if (normalizedMime === 'image/jpg' || normalizedMime === 'image/jpeg') {
      return 'image/jpeg';
    }
    if (normalizedMime === 'image/png') {
      return 'image/png';
    }
    if (normalizedMime === 'image/webp') {
      return 'image/webp';
    }
    if (normalizedMime === 'image/heic' || normalizedMime === 'image/heic-sequence') {
      return 'image/heic';
    }
    if (normalizedMime === 'image/heif' || normalizedMime === 'image/heif-sequence') {
      return 'image/heif';
    }
  }

  const lowerUri = uri.toLowerCase().split('?')[0].split('#')[0];
  if (lowerUri.endsWith('.heic')) return 'image/heic';
  if (lowerUri.endsWith('.heif')) return 'image/heif';
  if (lowerUri.endsWith('.png')) return 'image/png';
  if (lowerUri.endsWith('.webp')) return 'image/webp';
  if (lowerUri.endsWith('.jpg') || lowerUri.endsWith('.jpeg')) return 'image/jpeg';

  return 'image/jpeg';
}

export function inferImageFileName(
  uri: string,
  providedName: string | null | undefined,
  mimeType: string
): string {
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

export function filterAndMapPickedAssets(assets: RawPickedAsset[]): {
  images: MappedPickedImage[];
  rejectedReason?: string;
} {
  const accepted: MappedPickedImage[] = [];
  let rejectedReason: string | undefined;

  for (const asset of assets) {
    if (asset.fileSize && asset.fileSize > MAX_IMAGE_SIZE_BYTES) {
      rejectedReason = IMAGE_TOO_LARGE_MESSAGE;
      continue;
    }

    const mimeType = inferImageMimeType(asset.uri, asset.mimeType);
    if (!SUPPORTED_IMAGE_MIME_TYPES.has(mimeType)) {
      rejectedReason = UNSUPPORTED_IMAGE_FORMAT_MESSAGE;
      continue;
    }

    accepted.push({
      uri: asset.uri,
      fileName: inferImageFileName(asset.uri, asset.fileName, mimeType),
      mimeType,
      fileSize: asset.fileSize,
      width: asset.width,
      height: asset.height,
      webFile: asset.file,
    });
  }

  return {
    images: accepted,
    rejectedReason,
  };
}

export interface MediaLibraryPermissionSnapshot {
  status: string;
  granted: boolean;
  canAskAgain?: boolean;
}

export interface EnsureMediaLibraryPermissionDeps {
  platform: string;
  getPermissions: () => Promise<MediaLibraryPermissionSnapshot>;
  requestPermissions: () => Promise<MediaLibraryPermissionSnapshot>;
}

/**
 * Resolves media library permission with iOS-aware status pre-check while
 * preserving Android's existing direct request flow.
 */
export async function ensureMediaLibraryPermissionWithDeps(
  deps: EnsureMediaLibraryPermissionDeps
): Promise<boolean> {
  if (deps.platform === 'web') {
    return true;
  }

  if (deps.platform === 'ios') {
    const current = await deps.getPermissions();
    if (current.granted) {
      return true;
    }

    if (current.status === 'undetermined' || current.canAskAgain === true) {
      const requested = await deps.requestPermissions();
      return requested.granted;
    }

    return false;
  }

  const permission = await deps.requestPermissions();
  return permission.granted;
}

export interface AlertButtonOption {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
}

export interface GalleryPermissionAlertDeps {
  platform: string;
  message: string;
  showAlert: (title: string, message: string, buttons?: AlertButtonOption[]) => void;
  openSettings: () => Promise<void> | void;
}

/**
 * Displays a Turkish permission-denied alert. On iOS, offers "Ayarları Aç"
 * (via Linking.openSettings) and "Vazgeç"; on other platforms preserves
 * the standard single-action alert.
 */
export function showGalleryPermissionDeniedAlertWithDeps(
  deps: GalleryPermissionAlertDeps
): void {
  const title = 'Galeri İzni Gerekli';

  if (deps.platform === 'ios') {
    deps.showAlert(title, deps.message, [
      {
        text: 'Vazgeç',
        style: 'cancel',
      },
      {
        text: 'Ayarları Aç',
        onPress: () => {
          void deps.openSettings();
        },
      },
    ]);
    return;
  }

  deps.showAlert(title, deps.message);
}
