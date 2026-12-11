import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ReportModal } from '@/components/report-modal';
import { AppIcon } from '@/components/ui/app-icon';
import { buildAuthorizedImageSource, resolveMediaUrl } from '@/config/api';
import { useAuth } from '@/context/auth-context';
import { useMessaging } from '@/context/messaging-context';
import { apiClient } from '@/services/api-client';
import { getErrorMessage } from '@/services/api-error';
import {
  formatListingPrice,
  getInitials,
  LISTING_TYPE_SHORT_LABELS,
} from '@/services/listing-mapper';
import { messagingService } from '@/services/messaging-service';
import { signalRClient } from '@/services/signalr-client';
import { tokenStorage } from '@/services/token-storage';
import { userService } from '@/services/user-service';
import type { ConversationDto, MessageDto } from '@/types/api';
import {
  CHAT_NEAR_BOTTOM_THRESHOLD,
  computeBottomScrollOffset,
  computePreservedOffsetAfterPrepend,
  getReplyPreviewText,
  isNearBottom,
  shouldAutoScrollOnNewMessage,
  sortMessagesChronologically,
} from '@/utils/chat-scroll';
import {
  generateClientMessageId,
  pickImagesFromGallery,
  type PickedImageFile,
} from '@/utils/media-picker';
import { showGalleryPermissionDeniedAlert } from '@/utils/media-permission-alert';

const MESSAGE_PAGE_SIZE = 30;
const MAX_CHAT_PHOTOS = 4;

interface ChatDisplayMessage extends MessageDto {
  localState?: 'sending' | 'failed';
  localError?: string;
  localPreviewUris?: string[];
  localFiles?: PickedImageFile[];
}

function formatMessageTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
}

function mergeServerMessages(
  existing: ChatDisplayMessage[],
  incoming: MessageDto[],
  mode: 'replace' | 'prepend' | 'append'
): ChatDisplayMessage[] {
  if (mode === 'replace') {
    const failedLocals = existing.filter((m) => m.localState === 'failed');
    const serverIds = new Set(incoming.map((m) => m.id));
    const serverClientIds = new Set(
      incoming.map((m) => m.clientMessageId).filter((v): v is string => Boolean(v))
    );
    const remainingFailed = failedLocals.filter(
      (m) => !serverIds.has(m.id) && !(m.clientMessageId && serverClientIds.has(m.clientMessageId))
    );
    return [...sortMessagesChronologically(incoming), ...remainingFailed];
  }

  const byId = new Map<string, ChatDisplayMessage>();
  const clientIdToServerId = new Map<string, string>();

  const seedList: ChatDisplayMessage[] =
    mode === 'prepend'
      ? [...incoming, ...existing]
      : [...existing, ...incoming];

  for (const msg of seedList) {
    if (!msg.localState && msg.clientMessageId) {
      clientIdToServerId.set(msg.clientMessageId, msg.id);
    }
  }

  for (const msg of seedList) {
    if (msg.localState && msg.clientMessageId && clientIdToServerId.has(msg.clientMessageId)) {
      continue;
    }
    byId.set(msg.id, msg);
  }

  return sortMessagesChronologically(Array.from(byId.values()));
}

export default function ChatDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string | string[] }>();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const {
    connectionState,
    markConversationRead,
    setActiveConversationId,
    refreshConversations,
    ensureRealtimeConnected,
  } = useMessaging();

  const conversationId = Array.isArray(id) ? id[0] : id;
  const userId = user?.id ?? null;

  const flatListRef = useRef<FlatList<ChatDisplayMessage>>(null);
  const textInputRef = useRef<ComponentRef<typeof TextInput>>(null);

  const isNearBottomRef = useRef(true);
  const isUserDraggingRef = useRef(false);
  const scrollOffsetYRef = useRef(0);
  const viewportHeightRef = useRef(0);
  const contentHeightRef = useRef(0);
  const [reportUserModalVisible, setReportUserModalVisible] = useState(false);
  const initialScrollStatusRef = useRef<'pending' | 'anchoring' | 'done'>('pending');
  const pendingAutoScrollRef = useRef<{ animated: boolean } | null>(null);
  const prependAnchorRef = useRef<{
    previousOffsetY: number;
    previousContentHeight: number;
  } | null>(null);
  const initialSettleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initialReadyFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [conversation, setConversation] = useState<ConversationDto | null>(null);
  const [messages, setMessages] = useState<ChatDisplayMessage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isListReady, setIsListReady] = useState(false);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [page, setPage] = useState(1);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);

  const [inputText, setInputText] = useState('');
  const [replyingTo, setReplyingTo] = useState<ChatDisplayMessage | null>(null);
  const [selectedImages, setSelectedImages] = useState<PickedImageFile[]>([]);
  const [isSending, setIsSending] = useState(false);

  const [authToken, setAuthToken] = useState<string | null>(null);
  const [viewerImageUri, setViewerImageUri] = useState<string | null>(null);

  const clearScrollTimers = useCallback(() => {
    if (initialSettleTimerRef.current) {
      clearTimeout(initialSettleTimerRef.current);
      initialSettleTimerRef.current = null;
    }
    if (initialReadyFallbackTimerRef.current) {
      clearTimeout(initialReadyFallbackTimerRef.current);
      initialReadyFallbackTimerRef.current = null;
    }
  }, []);

  const scrollToBottom = useCallback((animated: boolean) => {
    const list = flatListRef.current;
    if (!list) return;

    const contentHeight = contentHeightRef.current;
    const viewportHeight = viewportHeightRef.current;

    if (contentHeight > 0 && viewportHeight > 0) {
      const targetOffset = computeBottomScrollOffset(contentHeight, viewportHeight);
      scrollOffsetYRef.current = targetOffset;
      list.scrollToOffset({ offset: targetOffset, animated });
    } else {
      list.scrollToEnd({ animated });
    }
  }, []);

  const markListReadyAfterFrame = useCallback(() => {
    if (initialReadyFallbackTimerRef.current) {
      clearTimeout(initialReadyFallbackTimerRef.current);
      initialReadyFallbackTimerRef.current = null;
    }
    requestAnimationFrame(() => {
      setIsListReady(true);
    });
  }, []);

  const anchorInitialBottom = useCallback(() => {
    if (initialScrollStatusRef.current !== 'anchoring' || isUserDraggingRef.current) {
      return;
    }
    const contentHeight = contentHeightRef.current;
    const viewportHeight = viewportHeightRef.current;
    if (contentHeight <= 0 || viewportHeight <= 0) {
      return;
    }

    scrollToBottom(false);
    isNearBottomRef.current = true;

    requestAnimationFrame(() => {
      if (initialScrollStatusRef.current === 'anchoring' && !isUserDraggingRef.current) {
        scrollToBottom(false);
        isNearBottomRef.current = true;
      }
      markListReadyAfterFrame();
    });

    if (initialSettleTimerRef.current) {
      clearTimeout(initialSettleTimerRef.current);
    }
    initialSettleTimerRef.current = setTimeout(() => {
      initialSettleTimerRef.current = null;
      if (initialScrollStatusRef.current === 'anchoring') {
        initialScrollStatusRef.current = 'done';
      }
    }, 360);
  }, [markListReadyAfterFrame, scrollToBottom]);

  const handleListLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const nextHeight = event.nativeEvent.layout.height;
      const prevHeight = viewportHeightRef.current;
      viewportHeightRef.current = nextHeight;

      if (initialScrollStatusRef.current === 'anchoring') {
        anchorInitialBottom();
        return;
      }

      if (
        prevHeight > 0 &&
        nextHeight > 0 &&
        nextHeight < prevHeight - 2 &&
        isNearBottomRef.current &&
        !isUserDraggingRef.current
      ) {
        requestAnimationFrame(() => {
          if (isNearBottomRef.current && !isUserDraggingRef.current) {
            scrollToBottom(false);
          }
        });
      }
    },
    [anchorInitialBottom, scrollToBottom]
  );

  const handleListContentSizeChange = useCallback(
    (_contentWidth: number, nextContentHeight: number) => {
      const prevContentHeight = contentHeightRef.current;
      contentHeightRef.current = nextContentHeight;

      if (initialScrollStatusRef.current === 'anchoring') {
        anchorInitialBottom();
        return;
      }

      if (prependAnchorRef.current) {
        const anchor = prependAnchorRef.current;
        if (nextContentHeight > anchor.previousContentHeight) {
          prependAnchorRef.current = null;
          const preservedOffset = computePreservedOffsetAfterPrepend({
            previousOffsetY: anchor.previousOffsetY,
            previousContentHeight: anchor.previousContentHeight,
            nextContentHeight,
          });
          scrollOffsetYRef.current = preservedOffset;
          flatListRef.current?.scrollToOffset({
            offset: preservedOffset,
            animated: false,
          });
        }
        return;
      }

      if (pendingAutoScrollRef.current) {
        const { animated } = pendingAutoScrollRef.current;
        pendingAutoScrollRef.current = null;
        isNearBottomRef.current = true;
        requestAnimationFrame(() => {
          if (!isUserDraggingRef.current) {
            scrollToBottom(animated);
          }
        });
        return;
      }

      if (
        isNearBottomRef.current &&
        !isUserDraggingRef.current &&
        nextContentHeight > prevContentHeight + 1 &&
        viewportHeightRef.current > 0
      ) {
        requestAnimationFrame(() => {
          if (isNearBottomRef.current && !isUserDraggingRef.current) {
            scrollToBottom(false);
          }
        });
      }
    },
    [anchorInitialBottom, scrollToBottom]
  );

  const updateBottomTrackingFromScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>, forceUpdate = false) => {
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      scrollOffsetYRef.current = contentOffset.y;

      const layoutHeightChanged =
        viewportHeightRef.current > 0 &&
        Math.abs(layoutMeasurement.height - viewportHeightRef.current) > 2;

      if (contentSize.height > 0) {
        contentHeightRef.current = contentSize.height;
      }

      if (initialScrollStatusRef.current === 'anchoring') {
        return;
      }

      if (!forceUpdate && layoutHeightChanged && !isUserDraggingRef.current) {
        return;
      }

      isNearBottomRef.current = isNearBottom(
        {
          contentOffsetY: contentOffset.y,
          contentHeight: contentSize.height,
          viewportHeight: layoutMeasurement.height,
        },
        CHAT_NEAR_BOTTOM_THRESHOLD
      );
    },
    []
  );

  const handleListScrollBeginDrag = useCallback(() => {
    isUserDraggingRef.current = true;
    pendingAutoScrollRef.current = null;
    if (initialScrollStatusRef.current === 'anchoring') {
      initialScrollStatusRef.current = 'done';
      if (initialSettleTimerRef.current) {
        clearTimeout(initialSettleTimerRef.current);
        initialSettleTimerRef.current = null;
      }
    }
  }, []);

  const handleListScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      updateBottomTrackingFromScroll(event, false);
    },
    [updateBottomTrackingFromScroll]
  );

  const handleListScrollEndDrag = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      isUserDraggingRef.current = false;
      updateBottomTrackingFromScroll(event, true);
    },
    [updateBottomTrackingFromScroll]
  );

  const handleListMomentumScrollEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      isUserDraggingRef.current = false;
      updateBottomTrackingFromScroll(event, true);
    },
    [updateBottomTrackingFromScroll]
  );

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, () => {
      setIsKeyboardVisible(true);
      if (isNearBottomRef.current && !isUserDraggingRef.current) {
        requestAnimationFrame(() => {
          if (isNearBottomRef.current && !isUserDraggingRef.current) {
            scrollToBottom(false);
          }
        });
      }
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      setIsKeyboardVisible(false);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [scrollToBottom]);

  const loadInitialChat = useCallback(async () => {
    if (!conversationId) {
      setLoadError('Geçersiz konuşma kimliği.');
      setIsLoading(false);
      setIsListReady(true);
      return;
    }

    clearScrollTimers();
    isNearBottomRef.current = true;
    isUserDraggingRef.current = false;
    scrollOffsetYRef.current = 0;
    contentHeightRef.current = 0;
    viewportHeightRef.current = 0;
    pendingAutoScrollRef.current = null;
    prependAnchorRef.current = null;
    initialScrollStatusRef.current = 'pending';

    setIsLoading(true);
    setIsListReady(false);
    setLoadError(null);

    try {
      const [token, convDetail, msgPage] = await Promise.all([
        tokenStorage.getAccessToken(),
        messagingService.getConversationById(conversationId),
        messagingService.getMessages(conversationId, {
          page: 1,
          pageSize: MESSAGE_PAGE_SIZE,
          latestFirst: true,
        }),
      ]);

      setAuthToken(token);
      setConversation(convDetail);
      setMessages((prev) => mergeServerMessages(prev, msgPage.items, 'replace'));
      setPage(1);
      setHasMoreOlder(msgPage.hasNextPage);

      if (msgPage.items.length === 0) {
        initialScrollStatusRef.current = 'done';
        setIsListReady(true);
      } else {
        initialScrollStatusRef.current = 'anchoring';
        initialReadyFallbackTimerRef.current = setTimeout(() => {
          initialReadyFallbackTimerRef.current = null;
          setIsListReady(true);
        }, 220);
      }

      void markConversationRead(conversationId);
    } catch (err) {
      initialScrollStatusRef.current = 'done';
      setIsListReady(true);
      setLoadError(getErrorMessage(err, 'Sohbet yüklenirken bir sorun oluştu.'));
    } finally {
      setIsLoading(false);
    }
  }, [clearScrollTimers, conversationId, markConversationRead]);

  useEffect(() => {
    if (!conversationId) return;

    let cancelled = false;
    setActiveConversationId(conversationId);
    void signalRClient.joinConversation(conversationId);
    void ensureRealtimeConnected();

    void Promise.resolve().then(() => {
      if (!cancelled) {
        void loadInitialChat();
      }
    });

    const unsubReceive = signalRClient.onReceiveMessage((incoming) => {
      if (cancelled || incoming.conversationId !== conversationId) return;

      const isOwnMessage = userId !== null && incoming.senderId === userId;
      if (
        shouldAutoScrollOnNewMessage({
          isOwnMessage,
          wasNearBottom: isNearBottomRef.current,
          isUserDragging: isUserDraggingRef.current,
        })
      ) {
        pendingAutoScrollRef.current = { animated: true };
      }

      setMessages((prev) => mergeServerMessages(prev, [incoming], 'append'));

      if (userId && incoming.senderId !== userId) {
        void markConversationRead(conversationId);
      }
    });

    const unsubRead = signalRClient.onMessagesRead((evt) => {
      if (cancelled || evt.conversationId !== conversationId) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.senderId !== evt.readByUserId && !m.isRead
            ? {
                ...m,
                isRead: true,
                readAtUtc: evt.readAtUtc,
                deliveredAtUtc: m.deliveredAtUtc ?? evt.readAtUtc,
                status: 'Read',
              }
            : m
        )
      );
    });

    const unsubDelivered = signalRClient.onMessageDelivered((evt) => {
      if (cancelled || evt.conversationId !== conversationId) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === evt.messageId && !m.isRead
            ? { ...m, deliveredAtUtc: evt.deliveredAtUtc, status: 'Delivered' }
            : m
        )
      );
    });

    const unsubDeleted = signalRClient.onMessageDeleted((evt) => {
      if (cancelled || evt.conversationId !== conversationId) return;
      setMessages((prev) => prev.filter((m) => m.id !== evt.messageId));
    });

    const unsubReconnected = signalRClient.onReconnected(() => {
      if (cancelled) return;
      void tokenStorage.getAccessToken().then((t) => {
        if (!cancelled) setAuthToken(t);
      });
      void messagingService
        .getMessages(conversationId, {
          page: 1,
          pageSize: MESSAGE_PAGE_SIZE,
          latestFirst: true,
        })
        .then((res) => {
          if (!cancelled) {
            if (isNearBottomRef.current && !isUserDraggingRef.current) {
              pendingAutoScrollRef.current = { animated: false };
            }
            setMessages((prev) => mergeServerMessages(prev, res.items, 'append'));
          }
        })
        .catch(() => {});
      void markConversationRead(conversationId);
    });

    const unsubTokensRefreshed = apiClient.onTokensRefreshed((tokens) => {
      if (!cancelled) {
        setAuthToken(tokens.accessToken);
      }
    });

    return () => {
      cancelled = true;
      clearScrollTimers();
      setActiveConversationId(null);
      void signalRClient.leaveConversation(conversationId);
      unsubReceive();
      unsubRead();
      unsubDelivered();
      unsubDeleted();
      unsubReconnected();
      unsubTokensRefreshed();
    };
  }, [
    clearScrollTimers,
    conversationId,
    userId,
    loadInitialChat,
    markConversationRead,
    setActiveConversationId,
    ensureRealtimeConnected,
  ]);

  const handleLoadOlder = async () => {
    if (!conversationId || isLoadingOlder || !hasMoreOlder) return;
    setIsLoadingOlder(true);
    try {
      const nextPage = page + 1;
      const res = await messagingService.getMessages(conversationId, {
        page: nextPage,
        pageSize: MESSAGE_PAGE_SIZE,
        latestFirst: true,
      });
      if (res.items.length > 0) {
        prependAnchorRef.current = {
          previousOffsetY: scrollOffsetYRef.current,
          previousContentHeight: contentHeightRef.current,
        };
        setMessages((prev) => mergeServerMessages(prev, res.items, 'prepend'));
      }
      setPage(nextPage);
      setHasMoreOlder(res.hasNextPage);
    } catch (err) {
      prependAnchorRef.current = null;
      Alert.alert('Eski Mesajlar Yüklenemedi', getErrorMessage(err));
    } finally {
      setIsLoadingOlder(false);
    }
  };

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/messages');
    }
  };

  const handleViewListing = () => {
    if (!conversation?.listingId || conversation.listing.isDeleted) return;
    if (conversation.listing.type === 'BorrowNeed') {
      router.push({
        pathname: '/borrow-request/[id]',
        params: { id: conversation.listingId },
      });
    } else {
      router.push({
        pathname: '/listing/[id]',
        params: { id: conversation.listingId },
      });
    }
  };

  const handlePickPhotos = async () => {
    const remainingSlots = MAX_CHAT_PHOTOS - selectedImages.length;
    if (remainingSlots <= 0) {
      Alert.alert('Limit', `Tek mesajda en fazla ${MAX_CHAT_PHOTOS} fotoğraf gönderebilirsiniz.`);
      return;
    }

    const result = await pickImagesFromGallery({
      allowsMultipleSelection: true,
      selectionLimit: remainingSlots,
    });

    if (result.permissionDenied) {
      showGalleryPermissionDeniedAlert(
        'Fotoğraf gönderebilmek için cihaz ayarlarından galeri erişimine izin verin.'
      );
      return;
    }

    if (result.rejectedReason) {
      Alert.alert('Görsel Seçimi', result.rejectedReason);
    }

    if (result.images.length > 0) {
      setSelectedImages((prev) => [...prev, ...result.images].slice(0, MAX_CHAT_PHOTOS));
    }
  };

  const handleRemoveSelectedImage = (uri: string) => {
    setSelectedImages((prev) => prev.filter((img) => img.uri !== uri));
  };

  const executeSend = async (params: {
    clientMessageId: string;
    content: string;
    replyTo: ChatDisplayMessage | null;
    files: PickedImageFile[];
  }) => {
    if (!conversationId || !user) return;

    const optimisticId = `local:${params.clientMessageId}`;
    const optimisticMsg: ChatDisplayMessage = {
      id: optimisticId,
      conversationId,
      senderId: user.id,
      senderName: user.fullName,
      content: params.content,
      isRead: false,
      readAtUtc: null,
      replyToMessageId: params.replyTo?.id ?? null,
      replyTo: params.replyTo
        ? {
            id: params.replyTo.id,
            senderId: params.replyTo.senderId,
            senderName: params.replyTo.senderName,
            content: getReplyPreviewText(params.replyTo.content),
            isDeleted: false,
          }
        : null,
      createdAtUtc: new Date().toISOString(),
      status: 'Sent',
      deliveredAtUtc: null,
      clientMessageId: params.clientMessageId,
      attachments: [],
      localState: 'sending',
      localPreviewUris: params.files.map((f) => f.uri),
      localFiles: params.files,
    };

    isNearBottomRef.current = true;
    pendingAutoScrollRef.current = { animated: true };
    setMessages((prev) => {
      const withoutPrevLocal = prev.filter((m) => m.id !== optimisticId);
      return [...withoutPrevLocal, optimisticMsg];
    });

    try {
      const sent =
        params.files.length > 0
          ? await messagingService.sendMediaMessage(conversationId, {
              files: params.files,
              content: params.content,
              replyToMessageId: params.replyTo?.id ?? null,
              clientMessageId: params.clientMessageId,
            })
          : await messagingService.sendMessage(conversationId, {
              content: params.content,
              replyToMessageId: params.replyTo?.id ?? null,
              clientMessageId: params.clientMessageId,
            });

      const latestToken = await tokenStorage.getAccessToken();
      if (latestToken) setAuthToken(latestToken);

      setMessages((prev) =>
        mergeServerMessages(
          prev.filter((m) => m.id !== optimisticId),
          [sent],
          'append'
        )
      );
      void refreshConversations();
    } catch (err) {
      const errMsg = getErrorMessage(err, 'Mesaj gönderilemedi.');
      setMessages((prev) =>
        prev.map((m) =>
          m.id === optimisticId
            ? { ...m, localState: 'failed', localError: errMsg }
            : m
        )
      );
    }
  };

  const handleSend = async () => {
    const trimmed = inputText.trim();
    if ((!trimmed && selectedImages.length === 0) || isSending) return;

    const filesToSend = [...selectedImages];
    const replyTarget = replyingTo;
    const clientMessageId = generateClientMessageId();

    setInputText('');
    setSelectedImages([]);
    setReplyingTo(null);
    setIsSending(true);
    try {
      await executeSend({
        clientMessageId,
        content: trimmed,
        replyTo: replyTarget,
        files: filesToSend,
      });
    } finally {
      setIsSending(false);
    }
  };

  const handleRetryFailed = async (failedMsg: ChatDisplayMessage) => {
    if (!failedMsg.clientMessageId) return;
    await executeSend({
      clientMessageId: failedMsg.clientMessageId,
      content: failedMsg.content,
      replyTo: null,
      files: failedMsg.localFiles ?? [],
    });
  };

  const handleMessageLongPress = (item: ChatDisplayMessage) => {
    if (!conversationId || item.localState) return;
    const isMe = userId !== null && item.senderId === userId;

    if (isMe) {
      Alert.alert('Mesaj İşlemleri', 'Bu mesaj için yapmak istediğiniz işlemi seçin.', [
        {
          text: 'Mesajı Sil',
          style: 'destructive',
          onPress: () => {
            Alert.alert('Mesajı Sil', 'Bu mesajı silmek istediğinize emin misiniz?', [
              { text: 'Vazgeç', style: 'cancel' },
              {
                text: 'Sil',
                style: 'destructive',
                onPress: async () => {
                  try {
                    await messagingService.deleteMessage(conversationId, item.id);
                    setMessages((prev) => prev.filter((m) => m.id !== item.id));
                    if (replyingTo?.id === item.id) setReplyingTo(null);
                    void refreshConversations();
                  } catch (err) {
                    Alert.alert('Silme Başarısız', getErrorMessage(err));
                  }
                },
              },
            ]);
          },
        },
        { text: 'Vazgeç', style: 'cancel' },
      ]);
    } else {
      Alert.alert('Mesaj İşlemleri', 'Bu mesajı yanıtlamak ister misiniz?', [
        {
          text: 'Yanıtla',
          onPress: () => {
            setReplyingTo(item);
            requestAnimationFrame(() => {
              textInputRef.current?.focus();
            });
          },
        },
        { text: 'Vazgeç', style: 'cancel' },
      ]);
    }
  };

  if (isLoading) {
    return (
      <View style={styles.centerContainer}>
        <StatusBar style="dark" />
        <ActivityIndicator size="large" color="#0A2540" />
        <Text style={styles.loadingText}>Sohbet yükleniyor...</Text>
      </View>
    );
  }

  if (loadError || !conversation) {
    return (
      <View style={styles.centerContainer}>
        <StatusBar style="dark" />
        <View style={styles.notFoundCard}>
          <View style={styles.notFoundIconCircle}>
            <AppIcon name="info" size={28} color="#DC2626" />
          </View>
          <Text style={styles.notFoundTitle}>Sohbet Açılamadı</Text>
          <Text style={styles.notFoundText}>
            {loadError || 'Bu konuşma mevcut olmayabilir veya erişim yetkiniz olmayabilir.'}
          </Text>
          <View style={styles.errorActions}>
            <TouchableOpacity
              style={styles.retryButton}
              onPress={() => void loadInitialChat()}
              activeOpacity={0.85}>
              <Text style={styles.retryButtonText}>Tekrar Dene</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.backButton} onPress={handleBack} activeOpacity={0.8}>
              <AppIcon name="arrow.left" size={15} color="#0A2540" />
              <Text style={styles.backButtonText}>Mesajlara Dön</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  const other = conversation.otherParticipant;
  const initials = getInitials(other.fullName);
  const avatarUri = resolveMediaUrl(other.avatarUrl);
  const listingThumbSource = buildAuthorizedImageSource(
    conversation.listing.primaryImageUrl,
    authToken
  );
  const viewerImageSource = buildAuthorizedImageSource(viewerImageUri, authToken);
  const isBorrow = conversation.listing.type === 'BorrowNeed';
  const isRental = conversation.listing.type === 'Rent';
  const listingPriceText = conversation.listing.isDeleted
    ? 'İlan kaldırılmış'
    : isBorrow
    ? conversation.listing.durationText
      ? `Süre: ${conversation.listing.durationText}`
      : 'Ödünç Talebi'
    : formatListingPrice({
        type: conversation.listing.type,
        price: conversation.listing.price,
        currency: conversation.listing.currency,
        isFree: conversation.listing.isFree,
        rentalPeriod: null,
      });

  const canSend =
    (inputText.trim().length > 0 || selectedImages.length > 0) && !isSending;

  const renderMessageItem = ({ item }: { item: ChatDisplayMessage }) => {
    const isMe = userId !== null && item.senderId === userId;
    const timeLabel = formatMessageTime(item.createdAtUtc);

    const statusLabel =
      item.localState === 'sending'
        ? 'Gönderiliyor...'
        : item.localState === 'failed'
        ? 'Gönderilemedi'
        : item.status === 'Read' || item.isRead
        ? 'Okundu'
        : item.status === 'Delivered' || Boolean(item.deliveredAtUtc)
        ? 'İletildi'
        : 'Gönderildi';

    const statusColor =
      item.localState === 'failed'
        ? '#FCA5A5'
        : item.status === 'Read' || item.isRead
        ? '#38BDF8'
        : '#94A3B8';

    return (
      <View style={[styles.messageRow, isMe ? styles.messageRowMe : styles.messageRowOther]}>
        <TouchableOpacity
          activeOpacity={0.95}
          onLongPress={() => handleMessageLongPress(item)}
          delayLongPress={260}
          style={[
            styles.messageBubble,
            isMe ? styles.messageBubbleMe : styles.messageBubbleOther,
            Boolean(item.replyTo) && styles.messageBubbleWithReply,
            item.localState === 'failed' && styles.messageBubbleFailed,
          ]}>
          {/* Yanıt Alıntısı */}
          {item.replyTo && (
            <View
              style={[
                styles.bubbleReplySnippet,
                isMe ? styles.bubbleReplySnippetMe : styles.bubbleReplySnippetOther,
              ]}>
              <View
                style={[
                  styles.bubbleReplyBar,
                  isMe ? styles.bubbleReplyBarMe : styles.bubbleReplyBarOther,
                ]}
              />
              <View style={styles.bubbleReplyBody}>
                {item.replyTo.isDeleted ? (
                  <Text
                    style={[
                      styles.bubbleReplyDeletedText,
                      isMe ? styles.bubbleReplyDeletedTextMe : styles.bubbleReplyDeletedTextOther,
                    ]}>
                    Yanıtlanan mesaj silinmiş
                  </Text>
                ) : (
                  <>
                    <Text
                      style={[
                        styles.bubbleReplySender,
                        isMe ? styles.bubbleReplySenderMe : styles.bubbleReplySenderOther,
                      ]}
                      numberOfLines={1}
                      ellipsizeMode="tail">
                      {item.replyTo.senderName}
                    </Text>
                    <Text
                      style={[
                        styles.bubbleReplyText,
                        isMe ? styles.bubbleReplyTextMe : styles.bubbleReplyTextOther,
                      ]}
                      numberOfLines={4}
                      ellipsizeMode="tail">
                      {getReplyPreviewText(item.replyTo.content)}
                    </Text>
                  </>
                )}
              </View>
            </View>
          )}

          {/* Yerel önizleme görselleri (gönderim sırasında) */}
          {item.localPreviewUris && item.localPreviewUris.length > 0 && (
            <View style={styles.attachmentsGrid}>
              {item.localPreviewUris.map((localUri, idx) => (
                <View key={`${localUri}-${idx}`} style={styles.attachmentWrapper}>
                  <Image
                    source={{ uri: localUri }}
                    style={styles.attachmentImage}
                    contentFit="cover"
                  />
                  {item.localState === 'sending' && (
                    <View style={styles.attachmentOverlay}>
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    </View>
                  )}
                </View>
              ))}
            </View>
          )}

          {/* Sunucudan gelen ek görseller (güncel JWT Authorization header ile) */}
          {item.attachments && item.attachments.length > 0 && (
            <View style={styles.attachmentsGrid}>
              {item.attachments.map((att) => {
                const attachmentSource = buildAuthorizedImageSource(att.url, authToken);
                if (!attachmentSource) return null;
                return (
                  <TouchableOpacity
                    key={att.id}
                    activeOpacity={0.9}
                    onPress={() => setViewerImageUri(att.url)}
                    style={styles.attachmentWrapper}>
                    <Image
                      source={attachmentSource}
                      style={styles.attachmentImage}
                      contentFit="cover"
                      accessibilityLabel={att.fileName}
                    />
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* Metin İçeriği */}
          {item.content.trim().length > 0 && (
            <Text
              style={[
                styles.messageText,
                isMe ? styles.messageTextMe : styles.messageTextOther,
              ]}>
              {item.content}
            </Text>
          )}

          {/* Saat ve Durum */}
          <View style={styles.messageFooterRow}>
            <Text
              style={[
                styles.messageTime,
                isMe ? styles.messageTimeMe : styles.messageTimeOther,
              ]}>
              {timeLabel}
            </Text>

            {isMe && (
              <View style={styles.statusWrapper}>
                <Text style={[styles.statusText, { color: statusColor }]}>
                  • {statusLabel}
                </Text>
                {item.localState !== 'failed' && item.localState !== 'sending' && (
                  <AppIcon name="check" size={11} color={statusColor} />
                )}
              </View>
            )}
          </View>

          {/* Başarısız Gönderim -> Tekrar Dene */}
          {item.localState === 'failed' && (
            <View style={styles.failedRow}>
              <Text style={styles.failedText} numberOfLines={2}>
                {item.localError || 'Gönderilemedi'}
              </Text>
              <TouchableOpacity
                style={styles.failedRetryBtn}
                onPress={() => void handleRetryFailed(item)}>
                <Text style={styles.failedRetryBtnText}>Tekrar Dene</Text>
              </TouchableOpacity>
            </View>
          )}
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.screenContainer}
      behavior="padding"
      keyboardVerticalOffset={0}>
      <StatusBar style="dark" />

      {/* 1. Üst Çubuk */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top + 6, 14) }]}>
        <TouchableOpacity
          onPress={handleBack}
          style={styles.headerBackButton}
          activeOpacity={0.7}
          accessibilityLabel="Geri Dön">
          <AppIcon name="arrow.left" size={18} color="#0A2540" />
        </TouchableOpacity>

        <View style={styles.headerUserContainer}>
          {avatarUri ? (
            <Image source={{ uri: avatarUri }} style={styles.headerAvatarImage} contentFit="cover" />
          ) : (
            <View style={styles.headerAvatarCircle}>
              <Text style={styles.headerAvatarText}>{initials}</Text>
            </View>
          )}
          <View style={styles.headerUserInfo}>
            <Text style={styles.headerUserName} numberOfLines={1}>
              {other.fullName}
            </Text>
            <View style={styles.headerSubtitleRow}>
              <View
                style={[
                  styles.statusDot,
                  connectionState === 'connected' ? styles.statusDotOnline : styles.statusDotOffline,
                ]}
              />
              <Text style={styles.headerUserFaculty} numberOfLines={1}>
                {other.faculty || 'İstanbul Üniversitesi'}
              </Text>
            </View>
          </View>
        </View>

        {!conversation.listing.isDeleted && (
          <TouchableOpacity
            style={styles.headerListingButton}
            onPress={handleViewListing}
            activeOpacity={0.75}
            accessibilityLabel="İlanı Görüntüle">
            <AppIcon name="tag" size={16} color="#0A2540" />
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={styles.headerReportButton}
          onPress={() => setReportUserModalVisible(true)}
          activeOpacity={0.75}
          accessibilityLabel="Kullanıcıyı Şikâyet Et">
          <AppIcon name="info" size={16} color="#B45309" />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.headerBlockButton}
          onPress={() => {
            Alert.alert(
              'Kullanıcıyı Engelle',
              `${other.fullName} adlı kullanıcıyı engellemek istediğinize emin misiniz? Engellediğinizde birbirinize mesaj gönderemezsiniz.`,
              [
                { text: 'Vazgeç', style: 'cancel' },
                {
                  text: 'Engelle',
                  style: 'destructive',
                  onPress: () => {
                    void (async () => {
                      try {
                        await userService.blockUser(other.id);
                        Alert.alert('Kullanıcı Engellendi', `${other.fullName} engellendi.`);
                      } catch (err) {
                        Alert.alert('İşlem Başarısız', getErrorMessage(err, 'Kullanıcı engellenemedi.'));
                      }
                    })();
                  },
                },
              ]
            );
          }}
          activeOpacity={0.75}
          accessibilityLabel="Kullanıcıyı Engelle">
          <AppIcon name="block" size={16} color="#DC2626" />
        </TouchableOpacity>
      </View>

      {/* Bağlantı Uyarı Şeridi */}
      {connectionState !== 'connected' && (
        <View style={styles.connectionBanner}>
          <Text style={styles.connectionBannerText}>
            {connectionState === 'reconnecting' || connectionState === 'connecting'
              ? 'Gerçek zamanlı bağlantı kuruluyor...'
              : 'Anlık bağlantı kesildi. Mesajlar sunucuya gönderilmeye devam eder.'}
          </Text>
          <TouchableOpacity onPress={() => void ensureRealtimeConnected()}>
            <Text style={styles.connectionRetryText}>Bağlan</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* 2. İlgili İlan Bilgi Şeridi */}
      <TouchableOpacity
        style={styles.listingContextBar}
        activeOpacity={conversation.listing.isDeleted ? 1 : 0.82}
        onPress={handleViewListing}>
        <View style={styles.listingContextLeft}>
          {listingThumbSource ? (
            <Image source={listingThumbSource} style={styles.listingThumbImage} contentFit="cover" />
          ) : (
            <View style={styles.listingThumbIcon}>
              <AppIcon name={isBorrow ? 'clock' : 'package'} size={16} color="#0A2540" />
            </View>
          )}
          <View style={styles.listingContextTextContainer}>
            <View style={styles.listingContextRow}>
              <Text style={styles.listingContextLabel}>
                {isBorrow ? 'İlgili Talep' : 'İlgili İlan'}
              </Text>
              <View
                style={[
                  styles.listingTypePill,
                  isBorrow && styles.listingTypePillOdunc,
                  isRental && styles.listingTypePillKiralik,
                ]}>
                <Text
                  style={[
                    styles.listingTypePillText,
                    isBorrow && styles.listingTypePillTextOdunc,
                    isRental && styles.listingTypePillTextKiralik,
                  ]}>
                  {LISTING_TYPE_SHORT_LABELS[conversation.listing.type]}
                </Text>
              </View>
            </View>
            <Text style={styles.listingContextTitle} numberOfLines={1}>
              {conversation.listing.title}
            </Text>
          </View>
        </View>

        <View style={styles.listingContextRight}>
          <Text
            style={[
              styles.listingContextPrice,
              conversation.listing.isDeleted && styles.listingContextPriceNotFound,
              isBorrow && styles.listingContextPriceOdunc,
            ]}
            numberOfLines={1}>
            {listingPriceText}
          </Text>
          {!conversation.listing.isDeleted && (
            <AppIcon name="chevron.right" size={14} color="#64748B" />
          )}
        </View>
      </TouchableOpacity>

      {/* 3. Mesajlar Listesi */}
      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={(item) => item.id}
        renderItem={renderMessageItem}
        style={[styles.messagesList, !isListReady && styles.messagesListHidden]}
        contentContainerStyle={[
          styles.messagesListContent,
          messages.length === 0 && styles.messagesListEmpty,
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="none"
        initialNumToRender={MESSAGE_PAGE_SIZE}
        maxToRenderPerBatch={MESSAGE_PAGE_SIZE}
        windowSize={11}
        removeClippedSubviews={false}
        scrollEventThrottle={16}
        onLayout={handleListLayout}
        onContentSizeChange={handleListContentSizeChange}
        onScroll={handleListScroll}
        onScrollBeginDrag={handleListScrollBeginDrag}
        onScrollEndDrag={handleListScrollEndDrag}
        onMomentumScrollEnd={handleListMomentumScrollEnd}
        ListHeaderComponent={
          hasMoreOlder ? (
            <TouchableOpacity
              style={styles.loadOlderButton}
              disabled={isLoadingOlder}
              onPress={() => void handleLoadOlder()}>
              {isLoadingOlder ? (
                <ActivityIndicator size="small" color="#0A2540" />
              ) : (
                <Text style={styles.loadOlderText}>Önceki Mesajları Yükle</Text>
              )}
            </TouchableOpacity>
          ) : undefined
        }
        ListEmptyComponent={
          <View style={styles.emptyMessagesContainer}>
            <View style={styles.emptyMessagesIconCircle}>
              <AppIcon name="chat" size={28} color="#94A3B8" />
            </View>
            <Text style={styles.emptyMessagesTitle}>Sohbet Başladı</Text>
            <Text style={styles.emptyMessagesSubtext}>
              {other.fullName} ile &ldquo;{conversation.listing.title}&rdquo; hakkında ilk
              mesajınızı yazabilir veya fotoğraf gönderebilirsiniz.
            </Text>
          </View>
        }
      />

      {/* 4. Alt Giriş Alanı */}
      <View
        style={[
          styles.inputContainer,
          { paddingBottom: isKeyboardVisible ? 10 : Math.max(insets.bottom, 12) },
        ]}>
        {replyingTo && (
          <View style={styles.replyPreviewBar}>
            <View style={styles.replyPreviewLeftBar} />
            <View style={styles.replyPreviewContent}>
              <View style={styles.replyPreviewHeader}>
                <AppIcon name="reply" size={13} color="#0A2540" />
                <Text style={styles.replyPreviewSender} numberOfLines={1} ellipsizeMode="tail">
                  {replyingTo.senderName} adlı kullanıcıya yanıt
                </Text>
              </View>
              <Text style={styles.replyPreviewSnippet} numberOfLines={4} ellipsizeMode="tail">
                {getReplyPreviewText(replyingTo.content)}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.replyPreviewCloseButton}
              onPress={() => setReplyingTo(null)}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              accessibilityLabel="Yanıtlamayı İptal Et">
              <AppIcon name="close" size={14} color="#64748B" />
            </TouchableOpacity>
          </View>
        )}

        {/* Seçili Fotoğraf Önizleme Şeridi */}
        {selectedImages.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.selectedPhotosStrip}>
            {selectedImages.map((img) => (
              <View key={img.uri} style={styles.selectedPhotoCard}>
                <Image source={{ uri: img.uri }} style={styles.selectedPhotoThumb} contentFit="cover" />
                <TouchableOpacity
                  style={styles.selectedPhotoRemove}
                  onPress={() => handleRemoveSelectedImage(img.uri)}
                  accessibilityLabel="Fotoğrafı Kaldır">
                  <AppIcon name="close" size={11} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>
        )}

        <View style={styles.inputWrapper}>
          <TouchableOpacity
            style={styles.photoPickerButton}
            onPress={() => void handlePickPhotos()}
            disabled={isSending}
            activeOpacity={0.75}
            accessibilityLabel="Fotoğraf Seç">
            <AppIcon name="photo" size={19} color="#0A2540" />
          </TouchableOpacity>

          <TextInput
            ref={textInputRef}
            style={styles.textInput}
            placeholder={
              selectedImages.length > 0 ? 'Fotoğrafa açıklama ekle (isteğe bağlı)...' : 'Mesajınızı yazın...'
            }
            placeholderTextColor="#94A3B8"
            value={inputText}
            onChangeText={setInputText}
            multiline
            maxLength={2000}
            selectionColor="#0A2540"
            cursorColor="#0A2540"
          />

          <TouchableOpacity
            style={[
              styles.sendButton,
              canSend ? styles.sendButtonActive : styles.sendButtonDisabled,
            ]}
            onPress={() => void handleSend()}
            disabled={!canSend}
            activeOpacity={0.8}
            accessibilityLabel="Mesajı Gönder">
            {isSending ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <AppIcon name="send" size={16} color={canSend ? '#FFFFFF' : '#94A3B8'} />
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Tam Ekran Görsel Görüntüleyici Modalı */}
      <Modal
        visible={viewerImageUri !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setViewerImageUri(null)}>
        <View style={styles.viewerBackdrop}>
          <TouchableOpacity
            style={[styles.viewerCloseBtn, { top: Math.max(insets.top + 12, 24) }]}
            onPress={() => setViewerImageUri(null)}
            accessibilityLabel="Kapat">
            <AppIcon name="close" size={20} color="#FFFFFF" />
          </TouchableOpacity>
          {viewerImageSource && (
            <Image
              source={viewerImageSource}
              style={styles.viewerImage}
              contentFit="contain"
            />
          )}
        </View>
      </Modal>

      <ReportModal
        visible={reportUserModalVisible}
        targetType="User"
        targetId={other.id}
        targetLabel={other.fullName}
        onClose={() => setReportUserModalVisible(false)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  centerContainer: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  loadingText: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 12,
  },
  notFoundCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 24,
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
  },
  notFoundIconCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#FEF2F2',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  notFoundTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0A2540',
    marginBottom: 6,
  },
  notFoundText: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 18,
  },
  errorActions: {
    flexDirection: 'row',
    gap: 10,
  },
  retryButton: {
    backgroundColor: '#0A2540',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  backButtonText: {
    color: '#0A2540',
    fontSize: 13,
    fontWeight: '600',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 12,
  },
  headerBackButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F8FAFC',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  headerBlockButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FEF2F2',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  headerReportButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFBEB',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  headerUserContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerAvatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#0A2540',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerAvatarImage: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#E2E8F0',
  },
  headerAvatarText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  headerUserInfo: {
    flex: 1,
  },
  headerUserName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0A2540',
  },
  headerSubtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusDotOnline: {
    backgroundColor: '#10B981',
  },
  statusDotOffline: {
    backgroundColor: '#F59E0B',
  },
  headerUserFaculty: {
    fontSize: 11,
    color: '#64748B',
    flexShrink: 1,
  },
  headerListingButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  connectionBanner: {
    backgroundColor: '#FFFBEB',
    borderBottomWidth: 1,
    borderBottomColor: '#FDE68A',
    paddingHorizontal: 14,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  connectionBannerText: {
    flex: 1,
    fontSize: 11,
    color: '#92400E',
  },
  connectionRetryText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B45309',
  },
  listingContextBar: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  listingContextLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    marginRight: 8,
  },
  listingThumbImage: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  listingThumbIcon: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  listingContextTextContainer: {
    flex: 1,
  },
  listingContextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  listingContextLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#64748B',
    textTransform: 'uppercase',
  },
  listingTypePill: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  listingTypePillOdunc: {
    backgroundColor: '#FEF3C7',
  },
  listingTypePillKiralik: {
    backgroundColor: '#EFF6FF',
  },
  listingTypePillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#047857',
  },
  listingTypePillTextOdunc: {
    color: '#B45309',
  },
  listingTypePillTextKiralik: {
    color: '#0F4C81',
  },
  listingContextTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0A2540',
    marginTop: 1,
  },
  listingContextRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  listingContextPrice: {
    fontSize: 13,
    fontWeight: '800',
    color: '#059669',
  },
  listingContextPriceOdunc: {
    fontSize: 12,
    fontWeight: '600',
    color: '#B45309',
  },
  listingContextPriceNotFound: {
    fontSize: 11,
    fontWeight: '500',
    color: '#94A3B8',
  },
  messagesList: {
    flex: 1,
  },
  messagesListHidden: {
    opacity: 0,
  },
  messagesListContent: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 8,
  },
  messagesListEmpty: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  loadOlderButton: {
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 14,
    marginBottom: 10,
  },
  loadOlderText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0A2540',
  },
  emptyMessagesContainer: {
    alignItems: 'center',
    paddingHorizontal: 28,
    paddingVertical: 40,
  },
  emptyMessagesIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  emptyMessagesTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0A2540',
    marginBottom: 6,
  },
  emptyMessagesSubtext: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 19,
  },
  messageRow: {
    flexDirection: 'row',
    marginVertical: 2,
  },
  messageRowMe: {
    justifyContent: 'flex-end',
  },
  messageRowOther: {
    justifyContent: 'flex-start',
  },
  messageBubble: {
    maxWidth: '82%',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  messageBubbleWithReply: {
    minWidth: 180,
  },
  messageBubbleMe: {
    backgroundColor: '#0A2540',
    borderBottomRightRadius: 4,
  },
  messageBubbleOther: {
    backgroundColor: '#FFFFFF',
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  messageBubbleFailed: {
    borderWidth: 1.5,
    borderColor: '#EF4444',
  },
  bubbleReplySnippet: {
    flexDirection: 'row',
    alignItems: 'stretch',
    alignSelf: 'stretch',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
  },
  bubbleReplySnippetMe: {
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  bubbleReplySnippetOther: {
    backgroundColor: '#F1F5F9',
  },
  bubbleReplyBar: {
    width: 3.5,
    alignSelf: 'stretch',
    borderRadius: 2,
    marginRight: 8,
  },
  bubbleReplyBarMe: {
    backgroundColor: '#38BDF8',
  },
  bubbleReplyBarOther: {
    backgroundColor: '#0F4C81',
  },
  bubbleReplyBody: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  bubbleReplySender: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
  },
  bubbleReplySenderMe: {
    color: '#BAE6FD',
  },
  bubbleReplySenderOther: {
    color: '#0A2540',
  },
  bubbleReplyText: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  bubbleReplyTextMe: {
    color: '#E2E8F0',
  },
  bubbleReplyTextOther: {
    color: '#334155',
  },
  bubbleReplyDeletedText: {
    fontSize: 12,
    lineHeight: 17,
    fontStyle: 'italic',
  },
  bubbleReplyDeletedTextMe: {
    color: '#CBD5E1',
  },
  bubbleReplyDeletedTextOther: {
    color: '#94A3B8',
  },
  attachmentsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 6,
  },
  attachmentWrapper: {
    width: 196,
    height: 156,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#1E293B',
    position: 'relative',
  },
  attachmentImage: {
    width: '100%',
    height: '100%',
  },
  attachmentOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  messageText: {
    fontSize: 14,
    lineHeight: 20,
  },
  messageTextMe: {
    color: '#FFFFFF',
  },
  messageTextOther: {
    color: '#0F172A',
  },
  messageFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 5,
    marginTop: 4,
  },
  messageTime: {
    fontSize: 10,
  },
  messageTimeMe: {
    color: '#CBD5E1',
  },
  messageTimeOther: {
    color: '#94A3B8',
  },
  statusWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '600',
  },
  failedRow: {
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.2)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  failedText: {
    flex: 1,
    fontSize: 11,
    color: '#FECACA',
  },
  failedRetryBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  failedRetryBtnText: {
    color: '#DC2626',
    fontSize: 11,
    fontWeight: '700',
  },
  inputContainer: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  replyPreviewBar: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
    maxHeight: 128,
  },
  replyPreviewLeftBar: {
    width: 3.5,
    alignSelf: 'stretch',
    borderRadius: 2,
    backgroundColor: '#0A2540',
    marginRight: 10,
  },
  replyPreviewContent: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  replyPreviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 2,
  },
  replyPreviewSender: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: '#0A2540',
    flexShrink: 1,
  },
  replyPreviewSnippet: {
    fontSize: 13,
    lineHeight: 18,
    color: '#334155',
  },
  replyPreviewCloseButton: {
    alignSelf: 'flex-start',
    padding: 6,
    marginLeft: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  selectedPhotosStrip: {
    gap: 8,
    paddingBottom: 8,
  },
  selectedPhotoCard: {
    width: 64,
    height: 64,
    borderRadius: 10,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  selectedPhotoThumb: {
    width: '100%',
    height: '100%',
  },
  selectedPhotoRemove: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  photoPickerButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  textInput: {
    flex: 1,
    minHeight: 40,
    maxHeight: 110,
    backgroundColor: '#F8FAFC',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 10 : 8,
    fontSize: 14,
    color: '#0F172A',
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendButtonActive: {
    backgroundColor: '#0A2540',
  },
  sendButtonDisabled: {
    backgroundColor: '#E2E8F0',
  },
  viewerBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.94)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  viewerCloseBtn: {
    position: 'absolute',
    right: 18,
    zIndex: 10,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  viewerImage: {
    width: '94%',
    height: '80%',
  },
});
