import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/ui/app-icon';
import {
  ChatMessage,
  deleteMessage,
  formatMessageTime,
  getConversationById,
  getMessages,
  MOCK_LISTINGS,
  markConversationAsRead,
  sendMessage,
  subscribeMessages,
} from '@/constants/mock-data';
import { CURRENT_USER_ID, CURRENT_USER_NAME } from '@/constants/user';

export default function ChatDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string | string[] }>();
  const insets = useSafeAreaInsets();
  const flatListRef = useRef<FlatList<ChatMessage>>(null);

  const conversationId = Array.isArray(id) ? id[0] : id;
  const conversation = conversationId ? getConversationById(conversationId) : undefined;

  const [messages, setMessages] = useState<ChatMessage[]>(
    conversationId ? getMessages(conversationId) : []
  );
  const [inputText, setInputText] = useState('');
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);

  // Sayfa açıldığında okundu yap ve dinleyicileri bağla
  useEffect(() => {
    if (!conversationId) return;

    markConversationAsRead(conversationId);
    setMessages(getMessages(conversationId));

    const unsubscribe = subscribeMessages(conversationId, () => {
      setMessages(getMessages(conversationId));
    });

    return () => {
      unsubscribe();
    };
  }, [conversationId]);

  // Yeni mesaj geldiğinde veya gönderildiğinde en alta kaydır
  useEffect(() => {
    if (messages.length > 0) {
      const timer = setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [messages.length]);

  // Klavye açıldığında mesajları görünür kılmak için alta kaydır
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const sub = Keyboard.addListener(showEvent, () => {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 50);
    });
    return () => {
      sub.remove();
    };
  }, []);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/messages');
    }
  };

  const handleSend = () => {
    const trimmed = inputText.trim();
    if (!trimmed || !conversationId) return;

    sendMessage(
      conversationId,
      trimmed,
      CURRENT_USER_ID,
      CURRENT_USER_NAME,
      replyingTo?.id
    );
    setInputText('');
    setReplyingTo(null);
  };

  const handleViewListing = () => {
    if (!conversation?.listingId) return;

    if (conversation.listingType === 'ODUNC_TALEBI') {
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

  // Konuşma bulunamadı durumu
  if (!conversation) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <StatusBar style="dark" />
        <View style={styles.notFoundCard}>
          <View style={styles.notFoundIconCircle}>
            <AppIcon name="search" size={28} color="#94A3B8" />
          </View>
          <Text style={styles.notFoundTitle}>Sohbet Bulunamadı</Text>
          <Text style={styles.notFoundText}>
            Bu konuşma mevcut olmayabilir veya silinmiş olabilir.
          </Text>
          <TouchableOpacity
            style={styles.backButton}
            onPress={handleBack}
            activeOpacity={0.8}>
            <AppIcon name="arrow.left" size={16} color="#0A2540" />
            <Text style={styles.backButtonText}>Mesajlara Dön</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const initials = conversation.otherUserName
    ? conversation.otherUserName
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : 'İÜ';

  const canSend = inputText.trim().length > 0;

  const handleMessageLongPress = (item: ChatMessage) => {
    if (!conversationId) return;

    const isMe =
      item.senderId === CURRENT_USER_ID ||
      item.senderId === 'user-miray' ||
      item.senderName === CURRENT_USER_NAME ||
      item.senderName === 'Miray D.';

    const menuOptions: { text: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: () => void }[] = [];

    if (isMe) {
      // Kendi mesajlarında: yalnızca "Mesajı sil"
      menuOptions.push({
        text: 'Mesajı sil',
        style: 'destructive',
        onPress: () => {
          Alert.alert(
            'Mesajı Sil',
            'Bu mesajı silmek istiyor musun?',
            [
              { text: 'Vazgeç', style: 'cancel' },
              {
                text: 'Sil',
                style: 'destructive',
                onPress: () => {
                  deleteMessage(conversationId, item.id);
                  if (replyingTo?.id === item.id) {
                    setReplyingTo(null);
                  }
                },
              },
            ]
          );
        },
      });
    } else {
      // Karşı tarafın mesajlarında: "Yanıtla"
      menuOptions.push({
        text: 'Yanıtla',
        onPress: () => {
          setReplyingTo(item);
        },
      });
    }

    menuOptions.push({ text: 'Vazgeç', style: 'cancel' });

    Alert.alert('Mesaj İşlemleri', 'Bu mesaj için yapmak istediğiniz işlemi seçin.', menuOptions);
  };

  const renderMessageItem = ({ item }: { item: ChatMessage }) => {
    // Mevcut kullanıcı kontrolü: senderId veya senderName eşleşmesi
    const isMe =
      item.senderId === CURRENT_USER_ID ||
      item.senderId === 'user-miray' ||
      item.senderName === CURRENT_USER_NAME ||
      item.senderName === 'Miray D.';
    const timeFormatted = formatMessageTime(item.createdAt);

    // Yanıtlanan mesajı bul (silinmiş olabilir)
    let parentText: string | null = null;
    let parentSender: string | null = null;
    let isParentDeleted = false;

    if (item.replyToMessageId) {
      const parent = messages.find((m) => m.id === item.replyToMessageId);
      if (parent) {
        parentText = parent.text;
        parentSender = parent.senderName;
      } else if (item.replyToMessageText) {
        parentText = item.replyToMessageText;
        parentSender = item.replyToSenderName || 'Kullanıcı';
      } else {
        isParentDeleted = true;
      }
    }

    const isRead = item.status === 'read';

    return (
      <View
        style={[
          styles.messageRow,
          isMe ? styles.messageRowMe : styles.messageRowOther,
        ]}>
        <TouchableOpacity
          activeOpacity={1}
          onLongPress={() => handleMessageLongPress(item)}
          delayLongPress={280}
          style={[
            styles.messageBubble,
            isMe ? styles.messageBubbleMe : styles.messageBubbleOther,
          ]}>
          {/* Varsa Yanıt Alıntısı */}
          {item.replyToMessageId && (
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
                {isParentDeleted ? (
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
                      numberOfLines={1}>
                      {parentSender}
                    </Text>
                    <Text
                      style={[
                        styles.bubbleReplyText,
                        isMe ? styles.bubbleReplyTextMe : styles.bubbleReplyTextOther,
                      ]}
                      numberOfLines={2}>
                      {parentText}
                    </Text>
                  </>
                )}
              </View>
            </View>
          )}

          <Text
            style={[
              styles.messageText,
              isMe ? styles.messageTextMe : styles.messageTextOther,
            ]}>
            {item.text}
          </Text>

          {/* Alt Bilgi: Saat ve (kendi mesajıysa) İletildi / Okundu Durumu */}
          <View style={styles.messageFooterRow}>
            <Text
              style={[
                styles.messageTime,
                isMe ? styles.messageTimeMe : styles.messageTimeOther,
              ]}>
              {timeFormatted}
            </Text>

            {isMe && (
              <View style={styles.statusWrapper}>
                <Text
                  style={[
                    styles.statusText,
                    isRead ? styles.statusTextRead : styles.statusTextSent,
                  ]}>
                  • {isRead ? 'Okundu' : 'Gönderildi'}
                </Text>
                <AppIcon
                  name="check"
                  size={11}
                  color={isRead ? '#38BDF8' : '#94A3B8'}
                />
              </View>
            )}
          </View>
        </TouchableOpacity>
      </View>
    );
  };

  const keyboardBehavior = Platform.select<'padding' | 'height' | undefined>({
    ios: 'padding',
    android: 'height',
    default: undefined,
  });

  return (
    <KeyboardAvoidingView
      style={styles.screenContainer}
      behavior={keyboardBehavior}
      keyboardVerticalOffset={Platform.OS === 'android' ? 24 : 0}>
      <StatusBar style="dark" />

      {/* 1. Üst Navigasyon Çubuğu */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top + 6, 14) }]}>
        <TouchableOpacity
          onPress={handleBack}
          style={styles.headerBackButton}
          activeOpacity={0.7}
          accessibilityLabel="Geri Dön">
          <AppIcon name="arrow.left" size={18} color="#0A2540" />
        </TouchableOpacity>

        <View style={styles.headerUserContainer}>
          <View style={styles.headerAvatarCircle}>
            <Text style={styles.headerAvatarText}>{initials}</Text>
          </View>
          <View style={styles.headerUserInfo}>
            <Text style={styles.headerUserName} numberOfLines={1}>
              {conversation.otherUserName}
            </Text>
            <View style={styles.headerSubtitleRow}>
              <View style={styles.onlineDot} />
              <Text style={styles.headerUserFaculty} numberOfLines={1}>
                {conversation.otherUserFaculty || 'İstanbul Üniversitesi'}
              </Text>
            </View>
          </View>
        </View>

        {conversation.listingId && (
          <TouchableOpacity
            style={styles.headerListingButton}
            onPress={handleViewListing}
            activeOpacity={0.75}
            accessibilityLabel="İlanı Görüntüle">
            <AppIcon name="tag" size={16} color="#0A2540" />
          </TouchableOpacity>
        )}
      </View>

      {/* 2. İlgili İlan / Talep Bilgi Şeridi */}
      {conversation.listingTitle && (() => {
        const actualListing = MOCK_LISTINGS.find(
          (item) => String(item.id) === String(conversation.listingId)
        );
        const resolvedType = actualListing?.type || conversation.listingType;
        const isBorrow = resolvedType === 'ODUNC_TALEBI';
        const isRental = resolvedType === 'KIRALIK';
        const isNotFound = !actualListing;

        const typeLabel = isBorrow ? 'Ödünç Talebi' : isRental ? 'Kiralık' : 'Satılık';
        const displayPrice = isNotFound
          ? 'İlan kaldırılmış'
          : isBorrow
          ? actualListing.duration
            ? `Süre: ${actualListing.duration}`
            : 'Ödünç Talebi'
          : actualListing.price || conversation.listingPrice;

        return (
          <TouchableOpacity
            style={styles.listingContextBar}
            activeOpacity={0.85}
            onPress={handleViewListing}
            accessibilityLabel={`${typeLabel}: ${conversation.listingTitle}`}>
            <View style={styles.listingContextLeft}>
              {conversation.listingImageUrl ? (
                <Image
                  source={{ uri: conversation.listingImageUrl }}
                  style={styles.listingThumbImage}
                  contentFit="cover"
                />
              ) : (
                <View style={styles.listingThumbIcon}>
                  <AppIcon
                    name={conversation.listingIcon || (isBorrow ? 'clock' : 'package')}
                    size={16}
                    color="#0A2540"
                  />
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
                      {typeLabel}
                    </Text>
                  </View>
                </View>
                <Text style={styles.listingContextTitle} numberOfLines={1}>
                  {conversation.listingTitle}
                </Text>
              </View>
            </View>

            <View style={styles.listingContextRight}>
              {displayPrice && (
                <Text
                  style={[
                    styles.listingContextPrice,
                    isNotFound && styles.listingContextPriceNotFound,
                    isBorrow && styles.listingContextPriceOdunc,
                  ]}>
                  {displayPrice}
                </Text>
              )}
              <AppIcon name="chevron.right" size={14} color="#64748B" />
            </View>
          </TouchableOpacity>
        );
      })()}

      {/* 3. Mesajlar Listesi */}
      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={(item) => item.id}
        renderItem={renderMessageItem}
        contentContainerStyle={[
          styles.messagesListContent,
          messages.length === 0 && styles.messagesListEmpty,
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListEmptyComponent={
          <View style={styles.emptyMessagesContainer}>
            <View style={styles.emptyMessagesIconCircle}>
              <AppIcon name="chat" size={28} color="#94A3B8" />
            </View>
            <Text style={styles.emptyMessagesTitle}>Sohbet Başladı</Text>
            <Text style={styles.emptyMessagesSubtext}>
              {conversation.otherUserName} ile "{conversation.listingTitle || 'ilan'}" hakkında
              görüşmeye ilk mesajınızı yazarak başlayabilirsiniz.
            </Text>
          </View>
        }
      />

      {/* 4. Mesaj Yazma ve Gönder Alanı */}
      <View
        style={[
          styles.inputContainer,
          { paddingBottom: Math.max(insets.bottom, 12) },
        ]}>
        {/* Yanıt Önizleme Alanı */}
        {replyingTo && (
          <View style={styles.replyPreviewBar}>
            <View style={styles.replyPreviewLeftBar} />
            <View style={styles.replyPreviewContent}>
              <View style={styles.replyPreviewHeader}>
                <AppIcon name="reply" size={12} color="#0A2540" />
                <Text style={styles.replyPreviewSender} numberOfLines={1}>
                  {replyingTo.senderName === CURRENT_USER_NAME || replyingTo.senderId === CURRENT_USER_ID
                    ? 'Kendinize yanıt veriyorsunuz'
                    : `${replyingTo.senderName} adlı kullanıcıya yanıt`}
                </Text>
              </View>
              <Text style={styles.replyPreviewSnippet} numberOfLines={1}>
                {replyingTo.text}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.replyPreviewCloseButton}
              onPress={() => setReplyingTo(null)}
              accessibilityLabel="Yanıtlamayı İptal Et">
              <AppIcon name="close" size={14} color="#64748B" />
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.inputWrapper}>
          <TextInput
            style={[
              styles.textInput,
              Platform.OS === 'web' && ({ outlineStyle: 'none' } as any),
            ]}
            placeholder="Mesajınızı yazın..."
            placeholderTextColor="#94A3B8"
            value={inputText}
            onChangeText={setInputText}
            multiline
            maxLength={1000}
            selectionColor="#0A2540"
            cursorColor="#0A2540"
            onFocus={() => {
              setTimeout(() => {
                flatListRef.current?.scrollToEnd({ animated: true });
              }, 100);
            }}
          />

          <TouchableOpacity
            style={[
              styles.sendButton,
              canSend ? styles.sendButtonActive : styles.sendButtonDisabled,
            ]}
            onPress={handleSend}
            disabled={!canSend}
            activeOpacity={0.8}
            accessibilityLabel="Mesajı Gönder">
            <AppIcon
              name="send"
              size={16}
              color={canSend ? '#FFFFFF' : '#94A3B8'}
            />
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
    backgroundColor: '#F8FAFC',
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
  onlineDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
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

  /* İlgili İlan Şeridi */
  listingContextBar: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#0A2540',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 3,
    elevation: 1,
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
    letterSpacing: 0.3,
  },
  listingTypePill: {
    backgroundColor: '#EFF6FF',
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
    color: '#1D4ED8',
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

  /* Mesajlar Listesi */
  messagesListContent: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    gap: 10,
  },
  messagesListEmpty: {
    flexGrow: 1,
    justifyContent: 'center',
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
    maxWidth: '78%',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 9,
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
    shadowColor: '#0A2540',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 2,
    elevation: 1,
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
  messageTime: {
    fontSize: 10,
    marginTop: 4,
  },
  messageTimeMe: {
    color: '#94A3B8',
  },
  messageTimeOther: {
    color: '#94A3B8',
  },
  messageFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 4,
    gap: 4,
  },
  statusWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '500',
  },
  statusTextRead: {
    color: '#38BDF8',
  },
  statusTextSent: {
    color: '#94A3B8',
  },

  /* Yanıt Alıntı Balonu */
  bubbleReplySnippet: {
    flexDirection: 'row',
    borderRadius: 8,
    padding: 6,
    marginBottom: 6,
  },
  bubbleReplySnippetMe: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  bubbleReplySnippetOther: {
    backgroundColor: '#F1F5F9',
  },
  bubbleReplyBar: {
    width: 3,
    borderRadius: 2,
    marginRight: 6,
  },
  bubbleReplyBarMe: {
    backgroundColor: '#93C5FD',
  },
  bubbleReplyBarOther: {
    backgroundColor: '#0A2540',
  },
  bubbleReplyBody: {
    flex: 1,
  },
  bubbleReplySender: {
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 2,
  },
  bubbleReplySenderMe: {
    color: '#BFDBFE',
  },
  bubbleReplySenderOther: {
    color: '#0A2540',
  },
  bubbleReplyText: {
    fontSize: 12,
    lineHeight: 16,
  },
  bubbleReplyTextMe: {
    color: '#E2E8F0',
  },
  bubbleReplyTextOther: {
    color: '#475569',
  },
  bubbleReplyDeletedText: {
    fontSize: 11,
    fontStyle: 'italic',
  },
  bubbleReplyDeletedTextMe: {
    color: '#94A3B8',
  },
  bubbleReplyDeletedTextOther: {
    color: '#94A3B8',
  },

  /* Boş Mesaj Durumu */
  emptyMessagesContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingVertical: 40,
  },
  emptyMessagesIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  emptyMessagesTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0A2540',
    marginBottom: 6,
  },
  emptyMessagesSubtext: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },

  /* Mesaj Giriş Alanı */
  inputContainer: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  replyPreviewBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  replyPreviewLeftBar: {
    width: 3,
    alignSelf: 'stretch',
    backgroundColor: '#0A2540',
    borderRadius: 2,
    marginRight: 8,
  },
  replyPreviewContent: {
    flex: 1,
  },
  replyPreviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 2,
  },
  replyPreviewSender: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0A2540',
  },
  replyPreviewSnippet: {
    fontSize: 12,
    color: '#64748B',
  },
  replyPreviewCloseButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 6,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 6 : 4,
    minHeight: 48,
  },
  textInput: {
    flex: 1,
    fontSize: 15,
    lineHeight: 20,
    color: '#0F172A',
    backgroundColor: 'transparent',
    minHeight: 38,
    maxHeight: 120,
    paddingTop: Platform.OS === 'ios' ? 8 : 4,
    paddingBottom: Platform.OS === 'ios' ? 8 : 4,
    paddingHorizontal: 0,
    textAlignVertical: 'center',
    marginRight: 8,
  },
  sendButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendButtonActive: {
    backgroundColor: '#0A2540',
  },
  sendButtonDisabled: {
    backgroundColor: '#E2E8F0',
  },

  /* Bulunamadı */
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#F8FAFC',
  },
  notFoundCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    maxWidth: 320,
    width: '100%',
  },
  notFoundIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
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
    lineHeight: 18,
    marginBottom: 16,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  backButtonText: {
    color: '#0A2540',
    fontSize: 13,
    fontWeight: '600',
  },
});
