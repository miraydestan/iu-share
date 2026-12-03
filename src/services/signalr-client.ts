import { getSignalRHubUrl } from '@/config/api';
import { apiClient } from '@/services/api-client';
import {
  isJwtExpiredOrNearExpiry,
  SignalRChatClient,
  type SignalRClientDeps,
  type SignalRConnectionState,
  type SignalRHubConnectionLike,
} from '@/services/signalr-client-core';
import { tokenStorage } from '@/services/token-storage';

export {
  isJwtExpiredOrNearExpiry,
  SignalRChatClient,
  type SignalRClientDeps,
  type SignalRConnectionState,
  type SignalRHubConnectionLike,
};

export const signalRClient = new SignalRChatClient({
  getHubUrl: getSignalRHubUrl,
  getAccessToken: () => tokenStorage.getAccessToken(),
  refreshSession: () => apiClient.refreshSessionSingleFlight(),
});
