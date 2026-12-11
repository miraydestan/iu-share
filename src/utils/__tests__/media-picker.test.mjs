import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ensureMediaLibraryPermissionWithDeps,
  filterAndMapPickedAssets,
  inferImageMimeType,
  showGalleryPermissionDeniedAlertWithDeps,
  UNSUPPORTED_IMAGE_FORMAT_MESSAGE,
} from '../media-picker-core.ts';

test('iOS: proceeds directly when media library permission is already granted', async () => {
  let getCalls = 0;
  let requestCalls = 0;

  const granted = await ensureMediaLibraryPermissionWithDeps({
    platform: 'ios',
    getPermissions: async () => {
      getCalls += 1;
      return { status: 'granted', granted: true, canAskAgain: true };
    },
    requestPermissions: async () => {
      requestCalls += 1;
      return { status: 'granted', granted: true, canAskAgain: true };
    },
  });

  assert.equal(granted, true);
  assert.equal(getCalls, 1);
  assert.equal(requestCalls, 0);
});

test('iOS: prompts native permission dialog when status is undetermined and handles grant or denial', async () => {
  let requestCalls = 0;

  const granted = await ensureMediaLibraryPermissionWithDeps({
    platform: 'ios',
    getPermissions: async () => ({
      status: 'undetermined',
      granted: false,
      canAskAgain: true,
    }),
    requestPermissions: async () => {
      requestCalls += 1;
      return { status: 'granted', granted: true, canAskAgain: true };
    },
  });

  assert.equal(granted, true);
  assert.equal(requestCalls, 1);

  const denied = await ensureMediaLibraryPermissionWithDeps({
    platform: 'ios',
    getPermissions: async () => ({
      status: 'undetermined',
      granted: false,
      canAskAgain: true,
    }),
    requestPermissions: async () => {
      requestCalls += 1;
      return { status: 'denied', granted: false, canAskAgain: false };
    },
  });

  assert.equal(denied, false);
  assert.equal(requestCalls, 2);
});

test('iOS: skips native prompt when previously denied and shows Turkish alert with Ayarları Aç and Vazgeç', async () => {
  let requestCalls = 0;

  const allowed = await ensureMediaLibraryPermissionWithDeps({
    platform: 'ios',
    getPermissions: async () => ({
      status: 'denied',
      granted: false,
      canAskAgain: false,
    }),
    requestPermissions: async () => {
      requestCalls += 1;
      return { status: 'denied', granted: false, canAskAgain: false };
    },
  });

  assert.equal(allowed, false);
  assert.equal(requestCalls, 0);

  let capturedAlert = null;
  let openSettingsCalls = 0;

  showGalleryPermissionDeniedAlertWithDeps({
    platform: 'ios',
    message: 'İlana fotoğraf eklemek için cihaz ayarlarından galeri izni vermeniz gerekiyor.',
    showAlert: (title, message, buttons) => {
      capturedAlert = { title, message, buttons };
    },
    openSettings: () => {
      openSettingsCalls += 1;
    },
  });

  assert.equal(capturedAlert.title, 'Galeri İzni Gerekli');
  assert.equal(
    capturedAlert.message,
    'İlana fotoğraf eklemek için cihaz ayarlarından galeri izni vermeniz gerekiyor.'
  );
  assert.equal(capturedAlert.buttons.length, 2);
  assert.equal(capturedAlert.buttons[0].text, 'Vazgeç');
  assert.equal(capturedAlert.buttons[0].style, 'cancel');
  assert.equal(capturedAlert.buttons[1].text, 'Ayarları Aç');

  capturedAlert.buttons[1].onPress();
  assert.equal(openSettingsCalls, 1);
});

test('iOS: allows retrying photo selection immediately after permission is granted in Settings', async () => {
  let currentPermission = {
    status: 'denied',
    granted: false,
    canAskAgain: false,
  };

  const deps = {
    platform: 'ios',
    getPermissions: async () => currentPermission,
    requestPermissions: async () => currentPermission,
  };

  const firstAttempt = await ensureMediaLibraryPermissionWithDeps(deps);
  assert.equal(firstAttempt, false);

  // User returns from iOS Settings after enabling photo library access.
  currentPermission = {
    status: 'granted',
    granted: true,
    canAskAgain: true,
  };

  const retryAttempt = await ensureMediaLibraryPermissionWithDeps(deps);
  assert.equal(retryAttempt, true);
});

test('Android: preserves direct requestMediaLibraryPermissionsAsync flow and standard alert', async () => {
  let getCalls = 0;
  let requestCalls = 0;

  const granted = await ensureMediaLibraryPermissionWithDeps({
    platform: 'android',
    getPermissions: async () => {
      getCalls += 1;
      return { status: 'granted', granted: true, canAskAgain: true };
    },
    requestPermissions: async () => {
      requestCalls += 1;
      return { status: 'granted', granted: true, canAskAgain: true };
    },
  });

  assert.equal(granted, true);
  assert.equal(getCalls, 0);
  assert.equal(requestCalls, 1);

  let capturedAndroidAlert = null;
  showGalleryPermissionDeniedAlertWithDeps({
    platform: 'android',
    message: 'Galeri izni gerekli.',
    showAlert: (title, message, buttons) => {
      capturedAndroidAlert = { title, message, buttons };
    },
    openSettings: () => {},
  });

  assert.equal(capturedAndroidAlert.title, 'Galeri İzni Gerekli');
  assert.equal(capturedAndroidAlert.message, 'Galeri izni gerekli.');
  assert.equal(capturedAndroidAlert.buttons, undefined);
});

test('inferImageMimeType detects HEIC and HEIF from asset.mimeType and URI extensions', () => {
  assert.equal(inferImageMimeType('ph://asset-1', 'image/heic'), 'image/heic');
  assert.equal(inferImageMimeType('ph://asset-2', 'image/heic-sequence'), 'image/heic');
  assert.equal(inferImageMimeType('ph://asset-3', 'image/heif'), 'image/heif');
  assert.equal(inferImageMimeType('ph://asset-4', 'image/heif-sequence'), 'image/heif');
  assert.equal(inferImageMimeType('file:///var/mobile/IMG_001.heic'), 'image/heic');
  assert.equal(inferImageMimeType('file:///var/mobile/IMG_002.heif?token=1'), 'image/heif');
});

test('inferImageMimeType handles uppercase/mixed-case extensions and preserves JPG/PNG/WebP', () => {
  assert.equal(inferImageMimeType('file:///tmp/PHOTO.HEIC'), 'image/heic');
  assert.equal(inferImageMimeType('file:///tmp/PHOTO.HeIf'), 'image/heif');
  assert.equal(inferImageMimeType('file:///tmp/PHOTO.JPG'), 'image/jpeg');
  assert.equal(inferImageMimeType('file:///tmp/PHOTO.JPEG', 'IMAGE/JPEG'), 'image/jpeg');
  assert.equal(inferImageMimeType('file:///tmp/PHOTO.PNG', 'IMAGE/PNG'), 'image/png');
  assert.equal(inferImageMimeType('file:///tmp/PHOTO.WEBP', 'image/webp'), 'image/webp');
  assert.equal(inferImageMimeType('file:///tmp/PHOTO.jpg', 'image/jpg'), 'image/jpeg');
});

test('filterAndMapPickedAssets rejects HEIC/HEIF with Turkish warning while keeping supported images', () => {
  const result = filterAndMapPickedAssets([
    {
      uri: 'file:///tmp/unsupported.HEIC',
      fileName: 'unsupported.HEIC',
      mimeType: 'image/heic',
      fileSize: 1024,
    },
    {
      uri: 'file:///tmp/unsupported.heif',
      fileName: 'unsupported.heif',
      mimeType: null,
      fileSize: 1024,
    },
    {
      uri: 'file:///tmp/valid.jpg',
      fileName: 'valid.jpg',
      mimeType: 'image/jpeg',
      fileSize: 2048,
    },
    {
      uri: 'file:///tmp/valid.png',
      fileName: 'valid.png',
      mimeType: 'image/png',
      fileSize: 2048,
    },
    {
      uri: 'file:///tmp/valid.webp',
      fileName: 'valid.webp',
      mimeType: 'image/webp',
      fileSize: 2048,
    },
  ]);

  assert.equal(result.rejectedReason, UNSUPPORTED_IMAGE_FORMAT_MESSAGE);
  assert.equal(result.rejectedReason, 'Yalnızca JPG, PNG ve WebP görseller desteklenir.');
  assert.equal(result.images.length, 3);
  assert.deepEqual(
    result.images.map((img) => img.mimeType),
    ['image/jpeg', 'image/png', 'image/webp']
  );
});
