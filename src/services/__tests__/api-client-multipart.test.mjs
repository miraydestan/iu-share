import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const srcRoot = path.resolve(__dirname, '../..');

// Minimal mutable mocks for React Native / Expo modules so we can import and test
// the real `api-client.ts`, `messaging-service.ts`, `listing-service.ts`, and `media-picker.ts`
// directly under Node's built-in test runner without adding extra packages.
const mockPlatform = { OS: 'android' };
const secureStoreMap = new Map();

globalThis.__TEST_PLATFORM__ = mockPlatform;
globalThis.__TEST_SECURE_STORE__ = secureStoreMap;
globalThis.__DEV__ = true;

function resolveSrcModule(specifier) {
  const rel = specifier.slice(2);
  const candidates = [
    path.join(srcRoot, `${rel}.ts`),
    path.join(srcRoot, `${rel}.tsx`),
    path.join(srcRoot, rel, 'index.ts'),
    path.join(srcRoot, rel),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return pathToFileURL(candidate).href;
    }
  }
  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'react-native') {
      return { url: 'test-mock:react-native', shortCircuit: true };
    }
    if (specifier === 'expo-secure-store') {
      return { url: 'test-mock:expo-secure-store', shortCircuit: true };
    }
    if (specifier === 'expo-image-picker') {
      return { url: 'test-mock:expo-image-picker', shortCircuit: true };
    }
    if (specifier.startsWith('@/')) {
      const resolvedUrl = resolveSrcModule(specifier);
      if (resolvedUrl) {
        return { url: resolvedUrl, shortCircuit: true };
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === 'test-mock:react-native') {
      return {
        format: 'module',
        shortCircuit: true,
        source: 'export const Platform = globalThis.__TEST_PLATFORM__;',
      };
    }
    if (url === 'test-mock:expo-secure-store') {
      return {
        format: 'module',
        shortCircuit: true,
        source: `
          export async function getItemAsync(key) {
            return globalThis.__TEST_SECURE_STORE__.get(key) ?? null;
          }
          export async function setItemAsync(key, value) {
            globalThis.__TEST_SECURE_STORE__.set(key, value);
          }
          export async function deleteItemAsync(key) {
            globalThis.__TEST_SECURE_STORE__.delete(key);
          }
        `,
      };
    }
    if (url === 'test-mock:expo-image-picker') {
      return {
        format: 'module',
        shortCircuit: true,
        source: `
          export async function requestMediaLibraryPermissionsAsync() { return { granted: true }; }
          export async function launchImageLibraryAsync() { return { canceled: true, assets: [] }; }
        `,
      };
    }
    return nextLoad(url, context);
  },
});

// React Native-compatible FormData stub that preserves `{ uri, name, type }` objects
// (Node's Web FormData stringifies plain objects to "[object Object]").
class ReactNativeFormDataStub {
  constructor() {
    this._parts = [];
  }

  append(name, value, filename) {
    this._parts.push([name, value, filename]);
  }

  getParts() {
    return this._parts.map(([fieldName, value, filename]) => ({
      fieldName,
      value,
      filename,
    }));
  }
}

class FakeXMLHttpRequest {
  static instances = [];
  static handler = null;

  constructor() {
    this.method = null;
    this.url = null;
    this.async = true;
    this.headers = {};
    this.body = null;
    this.timeout = 0;
    this.status = 0;
    this.statusText = '';
    this.responseText = '';
    this.aborted = false;
    this.onload = null;
    this.onerror = null;
    this.ontimeout = null;
    this.onabort = null;
    FakeXMLHttpRequest.instances.push(this);
  }

  open(method, url, async = true) {
    this.method = method;
    this.url = url;
    this.async = async;
  }

  setRequestHeader(key, value) {
    this.headers[key] = value;
  }

  abort() {
    this.aborted = true;
    if (typeof this.onabort === 'function') {
      this.onabort();
    }
  }

  send(body) {
    this.body = body;
    if (typeof FakeXMLHttpRequest.handler === 'function') {
      FakeXMLHttpRequest.handler(this);
    }
  }
}

const { ApiClient } = await import('../api-client.ts');
const { apiClient } = await import('../api-client.ts');
const { ApiError } = await import('../api-error.ts');
const { messagingService } = await import('../messaging-service.ts');
const { listingService } = await import('../listing-service.ts');
const { userService } = await import('../user-service.ts');
const { tokenStorage } = await import('../token-storage.ts');

const originalFetch = globalThis.fetch;
const originalFormData = globalThis.FormData;
const originalXhr = globalThis.XMLHttpRequest;
const originalEnvBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL;

function resetHarness(os = 'android') {
  mockPlatform.OS = os;
  secureStoreMap.clear();
  delete process.env.EXPO_PUBLIC_API_BASE_URL;
  FakeXMLHttpRequest.instances = [];
  FakeXMLHttpRequest.handler = null;
  globalThis.FormData = ReactNativeFormDataStub;
  globalThis.XMLHttpRequest = FakeXMLHttpRequest;
}

test.after(() => {
  globalThis.fetch = originalFetch;
  globalThis.FormData = originalFormData;
  globalThis.XMLHttpRequest = originalXhr;
  if (originalEnvBaseUrl !== undefined) {
    process.env.EXPO_PUBLIC_API_BASE_URL = originalEnvBaseUrl;
  } else {
    delete process.env.EXPO_PUBLIC_API_BASE_URL;
  }
});

test('chat media upload on Android uses native XHR transport (bypassing expo/fetch FormData bug) and preserves auth & fields', async () => {
  resetHarness('android');
  await tokenStorage.saveTokens('access-token-1', 'refresh-token-1');

  let fetchCalls = 0;
  // Simulate Expo SDK 58 expo/fetch throwing when given RN { uri, name, type } FormData.
  globalThis.fetch = async () => {
    fetchCalls += 1;
    throw new Error('Unsupported FormDataPart implementation');
  };

  const serverMessage = {
    id: 'msg-1',
    conversationId: 'conv-123',
    senderId: 'user-1',
    senderName: 'Test Student',
    content: 'Kitap fotoğrafı',
    isRead: false,
    readAtUtc: null,
    replyToMessageId: 'reply-9',
    replyTo: null,
    createdAtUtc: '2026-12-03T12:00:00Z',
    status: 'Sent',
    deliveredAtUtc: null,
    clientMessageId: 'client-uuid-1',
    attachments: [
      {
        id: 'att-1',
        url: '/api/media/attachments/att-1',
        fileName: 'photo.jpg',
        contentType: 'image/jpeg',
        fileSizeBytes: 12345,
        createdAtUtc: '2026-12-03T12:00:00Z',
      },
    ],
  };

  FakeXMLHttpRequest.handler = (xhr) => {
    queueMicrotask(() => {
      xhr.status = 201;
      xhr.responseText = JSON.stringify(serverMessage);
      xhr.onload?.();
    });
  };

  const result = await messagingService.sendMediaMessage('conv-123', {
    files: [
      {
        uri: 'file:///data/user/0/app/cache/photo.jpg',
        fileName: 'photo.jpg',
        mimeType: 'image/jpeg',
      },
    ],
    content: '  Kitap fotoğrafı  ',
    replyToMessageId: 'reply-9',
    clientMessageId: 'client-uuid-1',
  });

  assert.equal(fetchCalls, 0);
  assert.equal(FakeXMLHttpRequest.instances.length, 1);

  const req = FakeXMLHttpRequest.instances[0];
  assert.equal(req.method, 'POST');
  assert.equal(req.url, 'http://10.0.2.2:5177/api/conversations/conv-123/messages/media');
  assert.equal(req.timeout, 45_000);
  assert.equal(req.headers.Authorization, 'Bearer access-token-1');
  assert.equal(req.headers.Accept, 'application/json, application/problem+json');
  assert.equal(
    Object.keys(req.headers).some((k) => k.toLowerCase() === 'content-type'),
    false
  );

  const parts = req.body.getParts();
  assert.deepEqual(parts, [
    {
      fieldName: 'files',
      value: {
        uri: 'file:///data/user/0/app/cache/photo.jpg',
        name: 'photo.jpg',
        type: 'image/jpeg',
      },
      filename: undefined,
    },
    { fieldName: 'content', value: 'Kitap fotoğrafı', filename: undefined },
    { fieldName: 'replyToMessageId', value: 'reply-9', filename: undefined },
    { fieldName: 'clientMessageId', value: 'client-uuid-1', filename: undefined },
  ]);
  assert.deepEqual(result, serverMessage);
});

test('listing image upload on iOS uses the same native XHR multipart transport and preserves auth & options', async () => {
  resetHarness('ios');
  await tokenStorage.saveTokens('ios-access-token', 'ios-refresh-token');

  let fetchCalls = 0;
  globalThis.fetch = async () => {
    fetchCalls += 1;
    throw new Error('fetch should not be used for native multipart');
  };

  const uploadedListingImage = {
    id: 'img-1',
    listingId: 'listing-77',
    imageUrl: '/api/media/listings/img-1',
    contentType: 'image/png',
    fileSizeBytes: 54321,
    displayOrder: 2,
    isPrimary: true,
    createdAtUtc: '2026-12-03T12:00:00Z',
  };

  FakeXMLHttpRequest.handler = (xhr) => {
    queueMicrotask(() => {
      xhr.status = 201;
      xhr.responseText = JSON.stringify(uploadedListingImage);
      xhr.onload?.();
    });
  };

  const result = await listingService.uploadImage(
    'listing-77',
    {
      uri: 'file:///var/mobile/Containers/Data/photo.png',
      fileName: 'photo.png',
      mimeType: 'image/png',
    },
    { isPrimary: true, displayOrder: 2 }
  );

  assert.equal(fetchCalls, 0);
  assert.equal(FakeXMLHttpRequest.instances.length, 1);

  const req = FakeXMLHttpRequest.instances[0];
  assert.equal(req.method, 'POST');
  assert.equal(req.url, 'http://localhost:5177/api/listings/listing-77/images/upload');
  assert.equal(req.headers.Authorization, 'Bearer ios-access-token');
  assert.equal(
    Object.keys(req.headers).some((k) => k.toLowerCase() === 'content-type'),
    false
  );
  assert.deepEqual(req.body.getParts(), [
    {
      fieldName: 'file',
      value: {
        uri: 'file:///var/mobile/Containers/Data/photo.png',
        name: 'photo.png',
        type: 'image/png',
      },
      filename: undefined,
    },
    { fieldName: 'isPrimary', value: 'true', filename: undefined },
    { fieldName: 'displayOrder', value: '2', filename: undefined },
  ]);
  assert.deepEqual(result, uploadedListingImage);
});

test('401 on native multipart upload triggers single-flight refresh and retries via XHR with fresh Bearer token', async () => {
  resetHarness('android');
  await tokenStorage.saveTokens('expired-access', 'valid-refresh');

  const client = new ApiClient();
  let refreshedEvents = 0;
  client.onTokensRefreshed(() => {
    refreshedEvents += 1;
  });

  const fetchRequests = [];
  globalThis.fetch = async (url, init) => {
    fetchRequests.push({ url, init });
    return {
      status: 200,
      ok: true,
      text: async () =>
        JSON.stringify({
          accessToken: 'fresh-access',
          accessTokenExpiresAtUtc: '2026-12-03T13:00:00Z',
          refreshToken: 'fresh-refresh',
          refreshTokenExpiresAtUtc: '2026-12-17T13:00:00Z',
          tokenType: 'Bearer',
          user: { id: 'u1' },
        }),
    };
  };

  FakeXMLHttpRequest.handler = (xhr) => {
    queueMicrotask(() => {
      if (xhr.headers.Authorization === 'Bearer expired-access') {
        xhr.status = 401;
        xhr.responseText = JSON.stringify({
          status: 401,
          title: 'Unauthorized',
          detail: 'Authentication is required to access this resource.',
        });
      } else {
        xhr.status = 201;
        xhr.responseText = JSON.stringify({ id: 'msg-retried' });
      }
      xhr.onload?.();
    });
  };

  const formData = new FormData();
  formData.append('files', { uri: 'file:///a.jpg', name: 'a.jpg', type: 'image/jpeg' });

  const response = await client.postFormData('/api/conversations/conv-1/messages/media', formData);

  assert.deepEqual(response, { id: 'msg-retried' });
  assert.equal(fetchRequests.length, 1);
  assert.equal(fetchRequests[0].url, 'http://10.0.2.2:5177/api/auth/refresh');
  assert.equal(FakeXMLHttpRequest.instances.length, 2);
  assert.equal(FakeXMLHttpRequest.instances[0].headers.Authorization, 'Bearer expired-access');
  assert.equal(FakeXMLHttpRequest.instances[1].headers.Authorization, 'Bearer fresh-access');
  assert.equal(refreshedEvents, 1);
  assert.equal(await tokenStorage.getAccessToken(), 'fresh-access');
  assert.equal(await tokenStorage.getRefreshToken(), 'fresh-refresh');
});

test('HTTP ProblemDetails errors on native XHR multipart map to ApiError identically to fetch', async () => {
  resetHarness('android');
  await tokenStorage.saveTokens('valid-token', 'valid-refresh');

  FakeXMLHttpRequest.handler = (xhr) => {
    queueMicrotask(() => {
      xhr.status = 400;
      xhr.responseText = JSON.stringify({
        status: 400,
        title: 'Validation Failed',
        detail: 'One or more validation errors occurred.',
        traceId: 'trace-xyz',
        errors: {
          files: ['Only JPG, PNG, and WebP image files are allowed.'],
        },
      });
      xhr.onload?.();
    });
  };

  const formData = new FormData();
  formData.append('files', { uri: 'file:///bad.gif', name: 'bad.gif', type: 'image/gif' });

  await assert.rejects(
    () => apiClient.postFormData('/api/conversations/conv-1/messages/media', formData),
    (err) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.status, 400);
      assert.equal(err.code, 'VALIDATION_ERROR');
      assert.equal(err.traceId, 'trace-xyz');
      assert.equal(err.message, 'Only JPG, PNG, and WebP image files are allowed.');
      return true;
    }
  );
});

test('native XHR multipart distinguishes network errors, timeouts, and external AbortSignal cancellations', async () => {
  resetHarness('android');
  await tokenStorage.saveTokens('valid-token', 'valid-refresh');
  const formData = new FormData();
  formData.append('files', { uri: 'file:///a.jpg', name: 'a.jpg', type: 'image/jpeg' });

  // 1. Network error (xhr.onerror)
  FakeXMLHttpRequest.handler = (xhr) => {
    queueMicrotask(() => {
      xhr.status = 0;
      xhr.statusText = 'Connection refused';
      xhr.onerror?.();
    });
  };
  await assert.rejects(
    () => apiClient.postFormData('/api/conversations/conv-1/messages/media', formData),
    (err) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.status, 0);
      assert.equal(err.code, 'NETWORK_ERROR');
      return true;
    }
  );

  // 2. Timeout (TIMEOUT_ERROR)
  FakeXMLHttpRequest.handler = () => {
    // Intentionally never resolve so timeout fires.
  };
  await assert.rejects(
    () =>
      apiClient.postFormData('/api/conversations/conv-1/messages/media', formData, {
        timeoutMs: 25,
      }),
    (err) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.status, 0);
      assert.equal(err.code, 'TIMEOUT_ERROR');
      return true;
    }
  );
  assert.equal(FakeXMLHttpRequest.instances.at(-1).aborted, true);

  // 3. External AbortSignal cancellation (in-flight)
  const ac = new AbortController();
  FakeXMLHttpRequest.handler = () => {
    queueMicrotask(() => ac.abort());
  };
  await assert.rejects(
    () =>
      apiClient.postFormData('/api/conversations/conv-1/messages/media', formData, {
        signal: ac.signal,
        timeoutMs: 5_000,
      }),
    (err) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.status, 0);
      assert.equal(err.code, 'NETWORK_ERROR');
      return true;
    }
  );
  assert.equal(FakeXMLHttpRequest.instances.at(-1).aborted, true);

  // 4. Pre-aborted signal must reject immediately without creating an XHR
  const prevCount = FakeXMLHttpRequest.instances.length;
  const preAborted = new AbortController();
  preAborted.abort();
  await assert.rejects(
    () =>
      apiClient.postFormData('/api/conversations/conv-1/messages/media', formData, {
        signal: preAborted.signal,
      }),
    (err) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.status, 0);
      assert.equal(err.code, 'NETWORK_ERROR');
      return true;
    }
  );
  assert.equal(FakeXMLHttpRequest.instances.length, prevCount);
});

test('request interceptors & custom headers are preserved on native XHR multipart while manual Content-Type is omitted', async () => {
  resetHarness('android');
  await tokenStorage.saveTokens('valid-token', 'valid-refresh');

  const client = new ApiClient();
  const removeInterceptor = client.addRequestInterceptor(({ headers }) => {
    headers['X-Correlation-Id'] = 'corr-123';
    headers['Content-Type'] = 'multipart/form-data';
  });

  FakeXMLHttpRequest.handler = (xhr) => {
    queueMicrotask(() => {
      xhr.status = 201;
      xhr.responseText = JSON.stringify({ ok: true });
      xhr.onload?.();
    });
  };

  try {
    const formData = new FormData();
    formData.append('files', { uri: 'file:///a.jpg', name: 'a.jpg', type: 'image/jpeg' });
    await client.postFormData('/api/conversations/conv-1/messages/media', formData, {
      headers: { 'X-Custom-Header': 'abc' },
    });
  } finally {
    removeInterceptor();
  }

  const req = FakeXMLHttpRequest.instances[0];
  assert.equal(req.headers.Authorization, 'Bearer valid-token');
  assert.equal(req.headers['X-Correlation-Id'], 'corr-123');
  assert.equal(req.headers['X-Custom-Header'], 'abc');
  assert.equal(
    Object.keys(req.headers).some((k) => k.toLowerCase() === 'content-type'),
    false
  );
});

test('JSON text messages on native continue using fetch untouched (never XHR)', async () => {
  resetHarness('android');
  await tokenStorage.saveTokens('text-token', 'text-refresh');

  const fetchCalls = [];
  globalThis.fetch = async (url, init) => {
    fetchCalls.push({ url, init });
    return {
      status: 201,
      ok: true,
      text: async () => JSON.stringify({ id: 'text-msg-1', content: 'Merhaba' }),
    };
  };

  const result = await messagingService.sendMessage('conv-1', {
    content: 'Merhaba',
    clientMessageId: 'cid-1',
  });

  assert.equal(FakeXMLHttpRequest.instances.length, 0);
  assert.equal(fetchCalls.length, 1);
  assert.equal(fetchCalls[0].url, 'http://10.0.2.2:5177/api/conversations/conv-1/messages');
  assert.equal(fetchCalls[0].init.headers['Content-Type'], 'application/json');
  assert.equal(fetchCalls[0].init.headers.Authorization, 'Bearer text-token');
  assert.equal(
    fetchCalls[0].init.body,
    JSON.stringify({ content: 'Merhaba', clientMessageId: 'cid-1' })
  );
  assert.deepEqual(result, { id: 'text-msg-1', content: 'Merhaba' });
});

test('web platform multipart uploads continue using fetch untouched (never XHR)', async () => {
  resetHarness('web');
  await tokenStorage.saveTokens('web-token', 'web-refresh');

  const fetchCalls = [];
  globalThis.fetch = async (url, init) => {
    fetchCalls.push({ url, init });
    return {
      status: 201,
      ok: true,
      text: async () => JSON.stringify({ id: 'web-msg-1', attachments: [] }),
    };
  };

  const fakeWebFile = { name: 'web-photo.png', type: 'image/png', size: 100 };
  const result = await messagingService.sendMediaMessage('conv-web', {
    files: [
      {
        uri: 'blob:http://localhost:8081/123',
        fileName: 'web-photo.png',
        mimeType: 'image/png',
        webFile: fakeWebFile,
      },
    ],
  });

  assert.equal(FakeXMLHttpRequest.instances.length, 0);
  assert.equal(fetchCalls.length, 1);
  assert.equal(fetchCalls[0].url, 'http://localhost:5177/api/conversations/conv-web/messages/media');
  assert.equal(fetchCalls[0].init.headers.Authorization, 'Bearer web-token');
  assert.equal(
    Object.keys(fetchCalls[0].init.headers).some((k) => k.toLowerCase() === 'content-type'),
    false
  );
  assert.ok(fetchCalls[0].init.body instanceof FormData);
  assert.deepEqual(fetchCalls[0].init.body.getParts(), [
    { fieldName: 'files', value: fakeWebFile, filename: 'web-photo.png' },
  ]);
  assert.deepEqual(result, { id: 'web-msg-1', attachments: [] });
});

test('user avatar upload on Android uses native XHR multipart transport to POST /api/users/me/avatar', async () => {
  resetHarness('android');
  await tokenStorage.saveTokens('avatar-access-token', 'avatar-refresh-token');

  let fetchCalls = 0;
  globalThis.fetch = async () => {
    fetchCalls += 1;
    throw new Error('fetch should not be used for native multipart avatar upload');
  };

  const updatedProfile = {
    id: 'user-42',
    email: 'ogrenci@ogr.iu.edu.tr',
    fullName: 'Deneme Öğrenci',
    university: 'İstanbul Üniversitesi',
    faculty: 'İktisat Fakültesi',
    department: 'YBS',
    grade: '3. Sınıf',
    avatarUrl: '/api/media/avatars/user-42/avatar-new.png',
    role: 'Student',
    isEmailVerified: true,
    isVerifiedStudent: true,
    createdAtUtc: '2026-12-03T12:00:00Z',
  };

  FakeXMLHttpRequest.handler = (xhr) => {
    queueMicrotask(() => {
      xhr.status = 200;
      xhr.responseText = JSON.stringify(updatedProfile);
      xhr.onload?.();
    });
  };

  const result = await userService.uploadAvatar({
    uri: 'file:///data/user/0/app/cache/profile.png',
    fileName: 'profile.png',
    mimeType: 'image/png',
  });

  assert.equal(fetchCalls, 0);
  assert.equal(FakeXMLHttpRequest.instances.length, 1);

  const req = FakeXMLHttpRequest.instances[0];
  assert.equal(req.method, 'POST');
  assert.equal(req.url, 'http://10.0.2.2:5177/api/users/me/avatar');
  assert.equal(req.headers.Authorization, 'Bearer avatar-access-token');
  assert.equal(
    Object.keys(req.headers).some((k) => k.toLowerCase() === 'content-type'),
    false
  );
  assert.deepEqual(req.body.getParts(), [
    {
      fieldName: 'file',
      value: {
        uri: 'file:///data/user/0/app/cache/profile.png',
        name: 'profile.png',
        type: 'image/png',
      },
      filename: undefined,
    },
  ]);
  assert.deepEqual(result, updatedProfile);
});

test('user avatar delete sends authenticated DELETE /api/users/me/avatar and returns cleared avatarUrl', async () => {
  resetHarness('android');
  await tokenStorage.saveTokens('delete-avatar-token', 'delete-avatar-refresh');

  const fetchCalls = [];
  const clearedProfile = {
    id: 'user-42',
    email: 'ogrenci@ogr.iu.edu.tr',
    fullName: 'Deneme Öğrenci',
    university: 'İstanbul Üniversitesi',
    faculty: 'İktisat Fakültesi',
    department: 'YBS',
    grade: '3. Sınıf',
    avatarUrl: null,
    role: 'Student',
    isEmailVerified: true,
    isVerifiedStudent: true,
    createdAtUtc: '2026-12-03T12:00:00Z',
  };

  globalThis.fetch = async (url, init) => {
    fetchCalls.push({ url, init });
    return {
      status: 200,
      ok: true,
      text: async () => JSON.stringify(clearedProfile),
    };
  };

  const result = await userService.deleteAvatar();

  assert.equal(FakeXMLHttpRequest.instances.length, 0);
  assert.equal(fetchCalls.length, 1);
  assert.equal(fetchCalls[0].url, 'http://10.0.2.2:5177/api/users/me/avatar');
  assert.equal(fetchCalls[0].init.method, 'DELETE');
  assert.equal(fetchCalls[0].init.headers.Authorization, 'Bearer delete-avatar-token');
  assert.equal(result.avatarUrl, null);
  assert.deepEqual(result, clearedProfile);
});
