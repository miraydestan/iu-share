import type { NotificationType } from '../types/api';

export interface NotificationTargetInput {
  type?: NotificationType | string | null;
  referenceType?: string | null;
  referenceId?: string | null;
}

export type NotificationNavigationTarget =
  | { pathname: '/chat/[id]'; params: { id: string } }
  | { pathname: '/listing/[id]'; params: { id: string } }
  | { pathname: '/borrow-request/[id]'; params: { id: string } }
  | { pathname: '/borrow-activity/[id]'; params: { id: string; kind: 'request' | 'transaction' } }
  | { pathname: '/notifications' }
  | { pathname: '/(tabs)/home' };

/**
 * Resolves a notification (from REST list or Expo push `data` payload) to its exact Expo Router target.
 * Keeps `BorrowNeed` listings (`/borrow-request/[id]`) strictly separated from official 1:1
 * `BorrowRequest` / `BorrowTransaction` workflows (`/borrow-activity/[id]`).
 */
export function resolveNotificationNavigationTarget(
  input: NotificationTargetInput
): NotificationNavigationTarget {
  const type = typeof input.type === 'string' ? input.type : null;
  const referenceType = typeof input.referenceType === 'string' ? input.referenceType : null;
  const referenceId =
    typeof input.referenceId === 'string' && input.referenceId.trim().length > 0
      ? input.referenceId.trim()
      : null;

  if (referenceType === 'Conversation' && referenceId) {
    return { pathname: '/chat/[id]', params: { id: referenceId } };
  }

  if (referenceType === 'BorrowNeed' && referenceId) {
    return { pathname: '/borrow-request/[id]', params: { id: referenceId } };
  }

  if (referenceType === 'BorrowRequest' && referenceId) {
    return {
      pathname: '/borrow-activity/[id]',
      params: { id: referenceId, kind: 'request' },
    };
  }

  if (referenceType === 'BorrowTransaction' && referenceId) {
    return {
      pathname: '/borrow-activity/[id]',
      params: { id: referenceId, kind: 'transaction' },
    };
  }

  if (referenceType === 'Listing' && referenceId) {
    return { pathname: '/listing/[id]', params: { id: referenceId } };
  }

  if (type === 'NewListing') {
    return { pathname: '/(tabs)/home' };
  }

  return { pathname: '/notifications' };
}
