export const CHAT_NEAR_BOTTOM_THRESHOLD = 72;

export interface ScrollMetricsSnapshot {
  contentOffsetY: number;
  contentHeight: number;
  viewportHeight: number;
}

/**
 * Returns the pixel distance from the current viewport bottom to the end of scrollable content.
 * Always clamped to >= 0 (overscroll or content shorter than viewport yields 0).
 */
export function computeDistanceFromBottom(metrics: ScrollMetricsSnapshot): number {
  const { contentOffsetY, contentHeight, viewportHeight } = metrics;
  if (contentHeight <= 0 || viewportHeight <= 0) {
    return 0;
  }
  const maxOffset = Math.max(0, contentHeight - viewportHeight);
  return Math.max(0, maxOffset - contentOffsetY);
}

/**
 * Returns the exact vertical scroll offset that aligns the bottom of the content
 * with the bottom of the viewport.
 */
export function computeBottomScrollOffset(contentHeight: number, viewportHeight: number): number {
  if (contentHeight <= 0 || viewportHeight <= 0) {
    return 0;
  }
  return Math.max(0, contentHeight - viewportHeight);
}

/**
 * Determines whether the user is currently at or near the bottom of the chat list.
 */
export function isNearBottom(
  metrics: ScrollMetricsSnapshot,
  threshold: number = CHAT_NEAR_BOTTOM_THRESHOLD
): boolean {
  return computeDistanceFromBottom(metrics) <= threshold;
}

/**
 * Determines whether the chat list should automatically scroll to the newest message
 * when a new message is added to the end of the list.
 */
export function shouldAutoScrollOnNewMessage(params: {
  isOwnMessage: boolean;
  wasNearBottom: boolean;
  isUserDragging: boolean;
}): boolean {
  if (params.isOwnMessage) {
    return true;
  }
  if (params.isUserDragging) {
    return false;
  }
  return params.wasNearBottom;
}

/**
 * Computes the preserved scroll offset after older messages are prepended to the top
 * of a chronological (non-inverted) message list.
 */
export function computePreservedOffsetAfterPrepend(params: {
  previousOffsetY: number;
  previousContentHeight: number;
  nextContentHeight: number;
}): number {
  const heightDelta = Math.max(0, params.nextContentHeight - params.previousContentHeight);
  return Math.max(0, params.previousOffsetY + heightDelta);
}

/**
 * Returns a new array sorted chronologically (oldest -> newest) by createdAtUtc.
 * Preserves relative order when timestamps are equal or unparseable.
 */
export function sortMessagesChronologically<T extends { createdAtUtc: string }>(
  items: readonly T[]
): T[] {
  return [...items].sort((a, b) => {
    const timeA = new Date(a.createdAtUtc).getTime();
    const timeB = new Date(b.createdAtUtc).getTime();
    if (Number.isNaN(timeA) || Number.isNaN(timeB)) {
      return 0;
    }
    return timeA - timeB;
  });
}

/**
 * Resolves displayable snippet text for a replied-to message.
 */
export function getReplyPreviewText(content: string | null | undefined): string {
  const trimmed = content?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : 'Fotoğraf';
}
