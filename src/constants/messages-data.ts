import { ListingItem, ListingType, MOCK_LISTINGS } from './mock-data';
import { CURRENT_USER_ID, CURRENT_USER_NAME } from './user';

export { CURRENT_USER_ID, CURRENT_USER_NAME };

export type MessageDeliveryStatus = 'sent' | 'read';

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string; // 'user-miray' veya karşı tarafın ID'si
  senderName: string;
  text: string;
  createdAt: string;
  isRead: boolean;
  status?: MessageDeliveryStatus; // 'sent' | 'read'
  replyToMessageId?: string;
  replyToMessageText?: string;
  replyToSenderName?: string;
}

export interface ChatConversation {
  id: string;
  otherUserId: string;
  otherUserName: string;
  otherUserFaculty?: string;
  listingId: string;
  listingTitle: string;
  listingType: ListingType; // 'SATILIK' | 'KIRALIK' | 'ODUNC_TALEBI'
  listingOwnerName: string; // İlanın veya ödünç talebinin asıl sahibi
  listingPrice?: string; // SATILIK veya KIRALIK ilanlar için
  listingDuration?: string; // ODUNC_TALEBI veya KIRALIK ilanlar için
  listingCategory?: string;
  listingIcon?: string;
  listingImageUrl?: string;
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
}

// Başlangıç Mock Sohbet Verileri
let MOCK_CONVERSATIONS: ChatConversation[] = [
  // 1. Satılık İlan Sohbeti: İlan Sahibi Ayşe K. (Satıcı), Miray D. Alıcı olarak yazıyor
  {
    id: 'conv-1',
    otherUserId: 'user-ayse',
    otherUserName: 'Ayşe K.',
    otherUserFaculty: 'Fen Fakültesi',
    listingId: '1',
    listingTitle: 'Calculus Ders Kitabı',
    listingType: 'SATILIK',
    listingOwnerName: 'Ayşe K.',
    listingPrice: '150 TL',
    listingCategory: 'Kitap ve Ders Kaynakları',
    listingIcon: 'book',
    lastMessage: 'Tabii, öğlen 12:30 gibi ana kütüphane önünde buluşabiliriz.',
    lastMessageAt: new Date(Date.now() - 1000 * 60 * 25).toISOString(), // 25 dk önce
    unreadCount: 1,
  },
  // 2. Kiralık İlan Sohbeti: İlan Sahibi Selin Y. (Kiralayan), Miray D. Kiralamak İstiyor
  {
    id: 'conv-2',
    otherUserId: 'user-selin',
    otherUserName: 'Selin Y.',
    otherUserFaculty: 'İletişim Fakültesi',
    listingId: '7',
    listingTitle: 'Grafik Çizim Tableti',
    listingType: 'KIRALIK',
    listingOwnerName: 'Selin Y.',
    listingPrice: '80 TL / gün',
    listingDuration: 'Günlük veya haftalık',
    listingCategory: 'Elektronik',
    listingIcon: 'laptop',
    lastMessage: 'Harika, cuma sabahı Avcılar kampüsünde teslim alabilirim.',
    lastMessageAt: new Date(Date.now() - 1000 * 60 * 60 * 18).toISOString(), // dün
    unreadCount: 0,
  },
  // 3. Ödünç Talebi Sohbeti: Talep Sahibi Can E., Miray D. "Öğrenciye Destek Ol" ile yazıyor
  {
    id: 'conv-3',
    otherUserId: 'user-can',
    otherUserName: 'Can E.',
    otherUserFaculty: 'Hukuk Fakültesi',
    listingId: '4',
    listingTitle: 'Laptop İhtiyacı',
    listingType: 'ODUNC_TALEBI',
    listingOwnerName: 'Can E.',
    listingDuration: '2 gün',
    listingCategory: 'Elektronik',
    listingIcon: 'laptop',
    lastMessage: 'Süper, yarın haberleşelim o zaman, çok sağ ol!',
    lastMessageAt: new Date(Date.now() - 1000 * 60 * 60 * 42).toISOString(), // 2 gün önce
    unreadCount: 0,
  },
  // 4. Miray D.'nin Kendi İlanı: Zeynep A. Miray D.'nin Hukuk Notları ilanına yazıyor
  {
    id: 'conv-4',
    otherUserId: 'user-zeynep',
    otherUserName: 'Zeynep A.',
    otherUserFaculty: 'Edebiyat Fakültesi',
    listingId: '10',
    listingTitle: 'Hukuk Fakültesi Çıkmış Sorular & Notlar',
    listingType: 'SATILIK',
    listingOwnerName: CURRENT_USER_NAME,
    listingPrice: 'Ücretsiz',
    listingCategory: 'Ders Notları ve Çıkmış Sorular',
    listingIcon: 'book',
    lastMessage: 'Harika! Yarın kampüsten teslim alabilirsem çok sevinirim.',
    lastMessageAt: new Date(Date.now() - 1000 * 60 * 60 * 60).toISOString(), // 3 gün önce
    unreadCount: 0,
  },
];

// Başlangıç Mock Mesajları
let MOCK_MESSAGES: Record<string, ChatMessage[]> = {
  // conv-1: Miray D. -> Ayşe K. (Calculus Kitabı Satılık)
  'conv-1': [
    {
      id: 'msg-101',
      conversationId: 'conv-1',
      senderId: CURRENT_USER_ID,
      senderName: CURRENT_USER_NAME,
      text: 'Merhaba Ayşe, ilanınızdaki Calculus kitabı hala satılık mı? Sayfalarında eksik var mı?',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
      isRead: true,
      status: 'read',
    },
    {
      id: 'msg-102',
      conversationId: 'conv-1',
      senderId: 'user-ayse',
      senderName: 'Ayşe K.',
      text: 'Merhaba Miray! Evet duruyor, sadece birkaç sayfada kurşun kalemle çözümler var, sayfaları temiz ve eksiksiz.',
      createdAt: new Date(Date.now() - 1000 * 60 * 50).toISOString(),
      isRead: true,
    },
    {
      id: 'msg-103',
      conversationId: 'conv-1',
      senderId: CURRENT_USER_ID,
      senderName: CURRENT_USER_NAME,
      text: 'Çok iyi, yarın öğlen Beyazıt kampüsünde teslim alabilir miyim?',
      createdAt: new Date(Date.now() - 1000 * 60 * 35).toISOString(),
      isRead: true,
      status: 'read',
      replyToMessageId: 'msg-102',
      replyToSenderName: 'Ayşe K.',
      replyToMessageText: 'Merhaba Miray! Evet duruyor, sadece birkaç sayfada kurşun kalemle çözümler var...',
    },
    {
      id: 'msg-104',
      conversationId: 'conv-1',
      senderId: 'user-ayse',
      senderName: 'Ayşe K.',
      text: 'Tabii, öğlen 12:30 gibi ana kütüphane önünde buluşabiliriz.',
      createdAt: new Date(Date.now() - 1000 * 60 * 25).toISOString(),
      isRead: false,
    },
  ],

  // conv-2: Miray D. -> Selin Y. (Grafik Tablet Kiralık)
  'conv-2': [
    {
      id: 'msg-201',
      conversationId: 'conv-2',
      senderId: CURRENT_USER_ID,
      senderName: CURRENT_USER_NAME,
      text: 'Selam Selin, grafik tableti cuma günü için 1 günlüğüne kiralamak istiyorum, müsait midir?',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 28).toISOString(),
      isRead: true,
      status: 'read',
    },
    {
      id: 'msg-202',
      conversationId: 'conv-2',
      senderId: 'user-selin',
      senderName: 'Selin Y.',
      text: 'Selam! Evet cuma günü müsait. Kalem ve kablolarıyla birlikte eksiksiz teslim ederim.',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(),
      isRead: true,
    },
    {
      id: 'msg-203',
      conversationId: 'conv-2',
      senderId: CURRENT_USER_ID,
      senderName: CURRENT_USER_NAME,
      text: 'Harika, cuma sabahı Avcılar kampüsünde teslim alabilirim.',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 18).toISOString(),
      isRead: true,
      status: 'read',
    },
  ],

  // conv-3: Miray D. -> Can E. (Laptop Ödünç Talebi - Destek Olma)
  'conv-3': [
    {
      id: 'msg-301',
      conversationId: 'conv-3',
      senderId: CURRENT_USER_ID,
      senderName: CURRENT_USER_NAME,
      text: 'Merhaba Can, laptop ödünç talebini gördüm. Finaller için 2 günlüğüne yedek laptopumu ödünç verebilirim.',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 50).toISOString(),
      isRead: true,
      status: 'read',
    },
    {
      id: 'msg-302',
      conversationId: 'conv-3',
      senderId: 'user-can',
      senderName: 'Can E.',
      text: 'Merhaba Miray, çok teşekkür ederim! Finaller için gerçekten çok makbule geçer. Ne zaman müsaitsin?',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
      isRead: true,
    },
    {
      id: 'msg-303',
      conversationId: 'conv-3',
      senderId: CURRENT_USER_ID,
      senderName: CURRENT_USER_NAME,
      text: 'Yarın öğleden sonra Hukuk kütüphanesindeyim, orada teslim edebilirim.',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 45).toISOString(),
      isRead: true,
      status: 'read',
    },
    {
      id: 'msg-304',
      conversationId: 'conv-3',
      senderId: 'user-can',
      senderName: 'Can E.',
      text: 'Süper, yarın haberleşelim o zaman, çok sağ ol!',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 42).toISOString(),
      isRead: true,
    },
  ],

  // conv-4: Zeynep A. -> Miray D. (Miray D.'nin Hukuk Notları İlanı)
  'conv-4': [
    {
      id: 'msg-401',
      conversationId: 'conv-4',
      senderId: 'user-zeynep',
      senderName: 'Zeynep A.',
      text: 'Merhaba Miray, Hukuk çıkmış sorular ilanını gördüm, alt dönem olarak çok ihtiyacım var, hala mevcut mu?',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 65).toISOString(),
      isRead: true,
    },
    {
      id: 'msg-402',
      conversationId: 'conv-4',
      senderId: CURRENT_USER_ID,
      senderName: CURRENT_USER_NAME,
      text: 'Merhaba Zeynep, evet duruyor. Hepsini dosyaladım, dilediğin zaman Beyazıt kampüsünden alabilirsin.',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 62).toISOString(),
      isRead: true,
      status: 'read',
    },
    {
      id: 'msg-403',
      conversationId: 'conv-4',
      senderId: 'user-zeynep',
      senderName: 'Zeynep A.',
      text: 'Harika! Yarın kampüsten teslim alabilirsem çok sevinirim.',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 60).toISOString(),
      isRead: true,
    },
  ],
};

// Event Listeners
const conversationListeners = new Set<() => void>();
const messageListeners = new Map<string, Set<() => void>>();

export function subscribeConversations(listener: () => void): () => void {
  conversationListeners.add(listener);
  return () => {
    conversationListeners.delete(listener);
  };
}

export function subscribeMessages(conversationId: string, listener: () => void): () => void {
  if (!messageListeners.has(conversationId)) {
    messageListeners.set(conversationId, new Set());
  }
  const set = messageListeners.get(conversationId)!;
  set.add(listener);
  return () => {
    set.delete(listener);
  };
}

function notifyConversations() {
  conversationListeners.forEach((listener) => listener());
}

function notifyMessages(conversationId: string) {
  const set = messageListeners.get(conversationId);
  if (set) {
    set.forEach((listener) => listener());
  }
}

export function getConversations(): ChatConversation[] {
  return [...MOCK_CONVERSATIONS].sort(
    (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
  );
}

export function getConversationById(id: string): ChatConversation | undefined {
  return MOCK_CONVERSATIONS.find((c) => c.id === id);
}

export function getMessages(conversationId: string): ChatMessage[] {
  return [...(MOCK_MESSAGES[conversationId] || [])];
}

export function getMessageById(conversationId: string, messageId: string): ChatMessage | undefined {
  return MOCK_MESSAGES[conversationId]?.find((m) => m.id === messageId);
}

export function markConversationAsRead(conversationId: string): void {
  const conv = MOCK_CONVERSATIONS.find((c) => c.id === conversationId);
  let changed = false;

  if (conv && conv.unreadCount > 0) {
    conv.unreadCount = 0;
    changed = true;
  }

  const msgs = MOCK_MESSAGES[conversationId];
  if (msgs) {
    msgs.forEach((m) => {
      // Karşı tarafın mesajlarını okundu yap
      if (!m.isRead) {
        m.isRead = true;
        changed = true;
      }
    });
  }

  if (changed) {
    notifyConversations();
    notifyMessages(conversationId);
  }
}

export function sendMessage(
  conversationId: string,
  text: string,
  senderId: string = CURRENT_USER_ID,
  senderName: string = CURRENT_USER_NAME,
  replyToMessageId?: string
): ChatMessage {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error('Mesaj boş olamaz.');
  }

  let replyToMessageText: string | undefined;
  let replyToSenderName: string | undefined;
  if (replyToMessageId) {
    const parent = MOCK_MESSAGES[conversationId]?.find((m) => m.id === replyToMessageId);
    if (parent) {
      replyToMessageText = parent.text;
      replyToSenderName = parent.senderName;
    }
  }

  const newMessage: ChatMessage = {
    id: 'msg-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
    conversationId,
    senderId,
    senderName,
    text: trimmed,
    createdAt: new Date().toISOString(),
    isRead: true,
    status: 'sent', // Yeni mesaj ilk başta Gönderildi olarak başlar
    replyToMessageId,
    replyToMessageText,
    replyToSenderName,
  };

  if (!MOCK_MESSAGES[conversationId]) {
    MOCK_MESSAGES[conversationId] = [];
  }
  MOCK_MESSAGES[conversationId].push(newMessage);

  // Sohbeti güncelle
  const convIndex = MOCK_CONVERSATIONS.findIndex((c) => c.id === conversationId);
  if (convIndex !== -1) {
    const conv = MOCK_CONVERSATIONS[convIndex];
    conv.lastMessage = trimmed;
    conv.lastMessageAt = newMessage.createdAt;
  }

  notifyMessages(conversationId);
  notifyConversations();

  // Gerçekçi demo davranışı: Karşı taraf mesajı birkaç saniye sonra okur
  setTimeout(() => {
    const msg = MOCK_MESSAGES[conversationId]?.find((m) => m.id === newMessage.id);
    if (msg && msg.status === 'sent') {
      msg.status = 'read';
      notifyMessages(conversationId);
    }
  }, 2500);

  return newMessage;
}

/**
 * Mesaj silme fonksiyonu:
 * 1. Yalnızca mevcut kullanıcının (CURRENT_USER_ID / CURRENT_USER_NAME) mesajlarını siler.
 * 2. Silinen mesaj bellekten (MOCK_MESSAGES) kaldırılır.
 * 3. Silinen mesaj son mesaj ise, sohbetin son mesajını ve zamanını kalan son mesaja göre günceller.
 * 4. Sohbette mesaj kalmazsa son mesajı 'Henüz mesaj yok' olarak ayarlar.
 * 5. Reaktif dinleyicileri tetikleyerek ekranları anında günceller.
 */
export function deleteMessage(conversationId: string, messageId: string): boolean {
  const messages = MOCK_MESSAGES[conversationId];
  if (!messages) return false;

  const msgIndex = messages.findIndex((m) => m.id === messageId);
  if (msgIndex === -1) return false;

  const targetMessage = messages[msgIndex];

  // Güvenlik kontrolü: Yalnızca mevcut kullanıcının mesajı silinebilir
  const isMine =
    targetMessage.senderId === CURRENT_USER_ID ||
    targetMessage.senderId === 'user-miray' ||
    targetMessage.senderName === CURRENT_USER_NAME ||
    targetMessage.senderName === 'Miray D.';

  if (!isMine) {
    return false;
  }

  // Mesajı bellekten kaldır
  messages.splice(msgIndex, 1);

  // Sohbet önizlemesini güncelle
  const convIndex = MOCK_CONVERSATIONS.findIndex((c) => c.id === conversationId);
  if (convIndex !== -1) {
    const conv = MOCK_CONVERSATIONS[convIndex];
    if (messages.length > 0) {
      const lastMsg = messages[messages.length - 1];
      conv.lastMessage = lastMsg.text;
      conv.lastMessageAt = lastMsg.createdAt;
    } else {
      conv.lastMessage = 'Henüz mesaj yok';
      conv.lastMessageAt = new Date().toISOString();
    }
  }

  notifyMessages(conversationId);
  notifyConversations();
  return true;
}

/**
 * İlan veya Ödünç Talebinden sohbet başlatma veya mevcut sohbeti bulma.
 * Kurallar:
 * 1. Kendi içeriğine mesaj gönderilemez (null döner).
 * 2. İçerik türü ('SATILIK' | 'KIRALIK' | 'ODUNC_TALEBI') korunur.
 * 3. Aynı içerik ID'si ve aynı karşı taraf için var olan sohbet yeniden kullanılır.
 */
export function getOrCreateConversationForListing(
  item: ListingItem
): { conversation: ChatConversation | null; error?: string } {
  // 1. Kendi ilanına/talebine mesaj gönderme kontrolü
  if (item.userName === CURRENT_USER_NAME) {
    return {
      conversation: null,
      error: 'Kendi ilanınıza veya talebinize mesaj gönderemezsiniz.',
    };
  }

  // 2. Mevcut konuşma var mı kontrol et (Aynı içerik ID'si ve aynı ilan sahibi)
  const existingConv = MOCK_CONVERSATIONS.find(
    (c) => c.listingId === String(item.id) && c.otherUserName === item.userName
  );

  if (existingConv) {
    return { conversation: existingConv };
  }

  // 3. Yeni konuşma oluştur
  const newId = 'conv-' + Date.now();
  const otherUserId = 'user-' + item.userName.toLowerCase().replace(/[^a-z0-9]/g, '');

  const newConv: ChatConversation = {
    id: newId,
    otherUserId,
    otherUserName: item.userName,
    otherUserFaculty: item.userFaculty || 'İÜ Öğrencisi',
    listingId: String(item.id),
    listingTitle: item.title,
    listingType: item.type, // 'SATILIK' | 'KIRALIK' | 'ODUNC_TALEBI'
    listingOwnerName: item.userName,
    listingPrice: item.type === 'ODUNC_TALEBI' ? undefined : item.price,
    listingDuration: item.duration || (item.rentalPeriod ? `Periyot: ${item.rentalPeriod}` : undefined),
    listingCategory: item.category,
    listingIcon: item.icon,
    listingImageUrl: item.imageUrl,
    lastMessage: 'Sohbet başlatıldı',
    lastMessageAt: new Date().toISOString(),
    unreadCount: 0,
  };

  MOCK_CONVERSATIONS.unshift(newConv);
  MOCK_MESSAGES[newId] = [];

  notifyConversations();
  return { conversation: newConv };
}

/**
 * Formatlanmış tarih/saat yardımcısı
 */
export function formatMessageTime(dateStr: string): string {
  try {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return '';

    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffHours = diffMs / (1000 * 60 * 60);

    // Aynı gün
    if (date.toDateString() === now.toDateString()) {
      return date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    }

    // Dün
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    if (date.toDateString() === yesterday.toDateString()) {
      return 'Dün';
    }

    // 7 günden az
    if (diffHours < 24 * 7) {
      return date.toLocaleDateString('tr-TR', { weekday: 'short' });
    }

    // Daha eski
    return date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
  } catch {
    return '';
  }
}
