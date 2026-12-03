import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CHAT_NEAR_BOTTOM_THRESHOLD,
  computeBottomScrollOffset,
  computeDistanceFromBottom,
  computePreservedOffsetAfterPrepend,
  getReplyPreviewText,
  isNearBottom,
  shouldAutoScrollOnNewMessage,
  sortMessagesChronologically,
} from '../chat-scroll.ts';

test('computeBottomScrollOffset returns 0 when content fits inside viewport', () => {
  assert.equal(computeBottomScrollOffset(300, 650), 0);
  assert.equal(computeBottomScrollOffset(650, 650), 0);
  assert.equal(computeBottomScrollOffset(0, 650), 0);
  assert.equal(computeBottomScrollOffset(1000, 0), 0);
});

test('computeBottomScrollOffset returns exact bottom offset for scrollable list', () => {
  assert.equal(computeBottomScrollOffset(2450, 620), 1830);
});

test('computeDistanceFromBottom accurately measures remaining scroll distance', () => {
  assert.equal(
    computeDistanceFromBottom({
      contentOffsetY: 1830,
      contentHeight: 2450,
      viewportHeight: 620,
    }),
    0
  );

  assert.equal(
    computeDistanceFromBottom({
      contentOffsetY: 1500,
      contentHeight: 2450,
      viewportHeight: 620,
    }),
    330
  );

  // Overscroll past bottom clamps to 0.
  assert.equal(
    computeDistanceFromBottom({
      contentOffsetY: 1900,
      contentHeight: 2450,
      viewportHeight: 620,
    }),
    0
  );
});

test('isNearBottom transitions cleanly as user scrolls up and returns to bottom', () => {
  const atBottom = { contentOffsetY: 1830, contentHeight: 2450, viewportHeight: 620 };
  const withinThreshold = {
    contentOffsetY: 1830 - CHAT_NEAR_BOTTOM_THRESHOLD,
    contentHeight: 2450,
    viewportHeight: 620,
  };
  const readingOlder = {
    contentOffsetY: 1830 - CHAT_NEAR_BOTTOM_THRESHOLD - 1,
    contentHeight: 2450,
    viewportHeight: 620,
  };

  assert.equal(isNearBottom(atBottom), true);
  assert.equal(isNearBottom(withinThreshold), true);
  assert.equal(isNearBottom(readingOlder), false);
});

test('shouldAutoScrollOnNewMessage respects reading position and resumes at bottom', () => {
  // User is at bottom -> incoming message auto-scrolls.
  assert.equal(
    shouldAutoScrollOnNewMessage({
      isOwnMessage: false,
      wasNearBottom: true,
      isUserDragging: false,
    }),
    true
  );

  // User scrolled up to read older messages -> incoming message does NOT force scroll.
  assert.equal(
    shouldAutoScrollOnNewMessage({
      isOwnMessage: false,
      wasNearBottom: false,
      isUserDragging: false,
    }),
    false
  );

  // User is actively dragging -> incoming message does NOT fight the gesture.
  assert.equal(
    shouldAutoScrollOnNewMessage({
      isOwnMessage: false,
      wasNearBottom: true,
      isUserDragging: true,
    }),
    false
  );

  // User sends their own message -> always scrolls to bottom to show sent message.
  assert.equal(
    shouldAutoScrollOnNewMessage({
      isOwnMessage: true,
      wasNearBottom: false,
      isUserDragging: false,
    }),
    true
  );
});

test('computePreservedOffsetAfterPrepend maintains reading position when older page loads', () => {
  assert.equal(
    computePreservedOffsetAfterPrepend({
      previousOffsetY: 24,
      previousContentHeight: 1800,
      nextContentHeight: 3200,
    }),
    1424
  );
});

test('sortMessagesChronologically orders oldest-to-newest without mutating input', () => {
  const input = [
    { id: '3', createdAtUtc: '2026-12-03T10:05:00Z' },
    { id: '1', createdAtUtc: '2026-12-03T10:00:00Z' },
    { id: '2', createdAtUtc: '2026-12-03T10:02:00Z' },
  ];

  const sorted = sortMessagesChronologically(input);
  assert.deepEqual(
    sorted.map((m) => m.id),
    ['1', '2', '3']
  );
  // Original array untouched.
  assert.deepEqual(
    input.map((m) => m.id),
    ['3', '1', '2']
  );
});

test('getReplyPreviewText preserves full text and falls back to Fotoğraf for empty content', () => {
  const longText =
    'Merhaba, bu kitabın ikinci baskısı elinizde mevcut mu? Yarın Beyazıt kampüsünde teslim alabilirim.';
  assert.equal(getReplyPreviewText(longText), longText);
  assert.equal(getReplyPreviewText('  Kısa mesaj  '), 'Kısa mesaj');
  assert.equal(getReplyPreviewText(''), 'Fotoğraf');
  assert.equal(getReplyPreviewText('   '), 'Fotoğraf');
  assert.equal(getReplyPreviewText(null), 'Fotoğraf');
  assert.equal(getReplyPreviewText(undefined), 'Fotoğraf');
});
