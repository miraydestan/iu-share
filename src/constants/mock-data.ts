import type {
  BorrowRequestStatus,
  Category,
  ListingCondition,
  ListingItem,
  ListingType,
  RentalPeriod,
} from './types';
import {
  CURRENT_USER,
  CURRENT_USER_ID,
  CURRENT_USER_NAME,
  isCurrentUser,
  type UserProfile,
} from './user';

export type {
  BorrowRequestStatus,
  Category,
  ListingCondition,
  ListingItem,
  ListingType,
  RentalPeriod,
  UserProfile,
};
export { CURRENT_USER, CURRENT_USER_ID, CURRENT_USER_NAME, isCurrentUser };

export const CATEGORIES: Category[] = [
  { id: 'all', label: 'Tümü', icon: 'sparkles' },
  { id: 'ders-notlari', label: 'Ders Notları ve Çıkmış Sorular', icon: 'book' },
  { id: 'kitap-ders', label: 'Kitap ve Ders Kaynakları', icon: 'book' },
  { id: 'elektronik', label: 'Elektronik', icon: 'laptop' },
  { id: 'kirtasiye-sanat', label: 'Kırtasiye ve Sanat', icon: 'package' },
  { id: 'giyim-aksesuar', label: 'Giyim ve Aksesuar', icon: 'shirt' },
  { id: 'ev-yurt-yasam', label: 'Ev, Yurt ve Yaşam', icon: 'home' },
  { id: 'spor-outdoor', label: 'Spor ve Outdoor', icon: 'sparkles' },
  { id: 'hobi-oyun', label: 'Hobi ve Oyun', icon: 'sparkles' },
  { id: 'muzik-aletleri', label: 'Müzik Aletleri', icon: 'sparkles' },
  { id: 'bisiklet-ulasim', label: 'Bisiklet ve Ulaşım', icon: 'sparkles' },
  { id: 'kisisel-bakim', label: 'Kişisel Bakım', icon: 'heart' },
  { id: 'diger', label: 'Diğer', icon: 'package' },
];

export const MOCK_LISTINGS: ListingItem[] = [
  {
    id: '1',
    ownerId: 'user-ayse',
    viewCount: 142,
    title: 'Calculus Ders Kitabı',
    category: 'Kitap ve Ders Kaynakları',
    type: 'SATILIK',
    price: '150 TL',
    location: 'Beyazıt',
    userName: 'Ayşe K.',
    userFaculty: 'Fen Fakültesi',
    icon: 'book',
    cardColor: '#F8FAFC',
    condition: 'İkinci el',
    createdAt: '2026-10-15T08:30:00.000Z',
    borrowNotice: 'Thomas Calculus 14. baskı. İçinde sadece birkaç sayfada kurşun kalemle çözümler bulunmaktadır, sayfaları temiz ve eksiksizdir.',
  },
  {
    id: '2',
    ownerId: 'user-mehmet',
    viewCount: 89,
    title: 'Kablosuz Mouse',
    category: 'Elektronik',
    type: 'SATILIK',
    price: '300 TL',
    location: 'Avcılar',
    userName: 'Mehmet T.',
    userFaculty: 'Mühendislik Fak.',
    icon: 'laptop',
    cardColor: '#F8FAFC',
    condition: 'Yeni',
    createdAt: '2026-10-16T10:15:00.000Z',
    borrowNotice: 'Kutusu açılmamış, sıfır Logitech kablosuz fare. Yedek olarak almıştım, ihtiyacım kalmadığı için satıyorum.',
  },
  {
    id: '3',
    ownerId: 'user-zeynep',
    viewCount: 215,
    title: 'Kışlık Mont',
    category: 'Giyim ve Aksesuar',
    type: 'SATILIK',
    price: '450 TL',
    location: 'Beyazıt',
    userName: 'Zeynep A.',
    userFaculty: 'Edebiyat Fakültesi',
    icon: 'shirt',
    cardColor: '#F8FAFC',
    condition: 'İkinci el',
    borrowNotice: 'M beden, içi kürklü ve çok sıcak tutan kışlık mont. Sadece bir sezon az kullanılmıştır.',
  },
  {
    id: '4',
    ownerId: 'user-can',
    viewCount: 64,
    title: 'Laptop İhtiyacı',
    category: 'Elektronik',
    type: 'ODUNC_TALEBI',
    borrowNotice: 'Final haftasında 2 günlüğüne laptop arıyorum.',
    duration: '2 gün',
    location: 'Beyazıt',
    userName: 'Can E.',
    userFaculty: 'Hukuk Fakültesi',
    icon: 'laptop',
    cardColor: '#F8FAFC',
    status: 'Aktif',
    createdAt: '2026-10-15T10:00:00.000Z',
  },
  {
    id: '5',
    ownerId: 'user-burak',
    viewCount: 178,
    title: 'Mühendislik Hesap Makinesi',
    category: 'Kırtasiye ve Sanat',
    type: 'SATILIK',
    price: '220 TL',
    location: 'Avcılar',
    userName: 'Burak D.',
    userFaculty: 'Mühendislik Fak.',
    icon: 'school',
    cardColor: '#F8FAFC',
    condition: 'İkinci el',
    borrowNotice: 'Casio fx-991ES Plus bilimsel hesap makinesi. Sınavlar ve laboratuvar dersleri için uygundur.',
  },
  {
    id: '6',
    ownerId: 'user-elif',
    viewCount: 92,
    title: 'Final İçin Çizim Masası',
    category: 'Ev, Yurt ve Yaşam',
    type: 'ODUNC_TALEBI',
    borrowNotice: 'Proje teslimi için 3 günlüğüne çizim masası gerekli.',
    duration: '3 gün',
    location: 'Beyazıt',
    userName: 'Elif S.',
    userFaculty: 'Mimarlık Fakültesi',
    icon: 'home',
    cardColor: '#F8FAFC',
    status: 'Aktif',
    createdAt: '2026-10-14T14:30:00.000Z',
  },
  {
    id: '7',
    ownerId: 'user-selin',
    viewCount: 128,
    title: 'Grafik Çizim Tableti',
    category: 'Elektronik',
    type: 'KIRALIK',
    price: '80 TL / gün',
    rentalPeriod: 'günlük',
    duration: 'Günlük veya haftalık',
    location: 'Avcılar',
    userName: 'Selin Y.',
    userFaculty: 'İletişim Fakültesi',
    icon: 'laptop',
    cardColor: '#F8FAFC',
    condition: 'Yeni',
    createdAt: '2026-10-16T12:00:00.000Z',
    borrowNotice: 'Wacom One grafik tablet, kalemi ve tüm uçlarıyla birlikte eksiksiz verilecektir.',
  },
  {
    id: '8',
    ownerId: 'user-emre',
    viewCount: 95,
    title: 'Kamp Çadırı (2 Kişilik)',
    category: 'Spor ve Outdoor',
    type: 'KIRALIK',
    price: '250 TL / hafta',
    rentalPeriod: 'haftalık',
    duration: '1 hafta',
    location: 'Beyazıt',
    userName: 'Emre B.',
    userFaculty: 'Orman Fakültesi',
    icon: 'home',
    cardColor: '#F8FAFC',
    condition: 'İkinci el',
    createdAt: '2026-10-13T16:45:00.000Z',
    borrowNotice: 'Su geçirmez 2 kişilik kamp çadırı. Hafta sonu kampları için temiz durumda teslim edilir.',
  },
  {
    id: '9',
    ownerId: 'user-deniz',
    viewCount: 53,
    title: 'Tıbbi Mikroskop Seti',
    category: 'Kitap ve Ders Kaynakları',
    type: 'KIRALIK',
    price: '400 TL / ay',
    rentalPeriod: 'aylık',
    duration: '1 ay',
    location: 'Cerrahpaşa',
    userName: 'Deniz M.',
    userFaculty: 'Tıp Fakültesi',
    icon: 'school',
    cardColor: '#F8FAFC',
    condition: 'Yeni',
    borrowNotice: 'Öğrenci mikroskop seti ve preparat kutusu. Dönemlik veya aylık çalışma için uygundur.',
  },
  {
    id: '10',
    ownerId: CURRENT_USER_ID,
    viewCount: 310,
    title: 'Hukuk Fakültesi Çıkmış Sorular & Notlar',
    category: 'Ders Notları ve Çıkmış Sorular',
    type: 'SATILIK',
    price: 'Ücretsiz',
    location: 'Beyazıt',
    userName: CURRENT_USER_NAME,
    userFaculty: 'Hukuk Fakültesi',
    icon: 'book',
    cardColor: '#F8FAFC',
    condition: 'Yeni',
    createdAt: '2026-10-16T09:00:00.000Z',
    borrowNotice: 'Medeni Hukuk ve Anayasa Hukuku dersleri için son 3 yılın vize-final çıkmış soru derlemeleri ve özet ders notları. İhtiyacı olan alt dönem arkadaşlarıma ücretsiz hediye ediyorum.',
  },
];

// Görüntülenme Sayısı Yönetimi (İlan başına bağımsız sayaç)
const listingViewCounts: Record<string, number> = {
  '1': 142,
  '2': 89,
  '3': 215,
  '4': 64,
  '5': 178,
  '6': 92,
  '7': 128,
  '8': 95,
  '9': 53,
  '10': 310,
};

export const getListingViewCount = (id: string): number => {
  const strId = String(id);
  if (listingViewCounts[strId] !== undefined) {
    return listingViewCounts[strId];
  }
  const item = MOCK_LISTINGS.find((i) => String(i.id) === strId);
  const initialCount = item?.viewCount ?? 0;
  listingViewCounts[strId] = initialCount;
  return initialCount;
};

export const incrementListingViewCount = (id: string): number => {
  const strId = String(id);
  const current = getListingViewCount(strId);
  const next = current + 1;
  listingViewCounts[strId] = next;

  const item = MOCK_LISTINGS.find((i) => String(i.id) === strId);
  if (item) {
    item.viewCount = next;
  }
  return next;
};

// Favori State Yardımcıları (Tüm ekranlar ve kategoriler arasında senkronize)
export const getFavoriteKey = (id: string, type?: ListingType | string): string => {
  if (type) {
    return `${type}_${id}`;
  }
  const item = MOCK_LISTINGS.find((i) => String(i.id) === String(id));
  if (item?.type) {
    return `${item.type}_${id}`;
  }
  return String(id);
};

let currentFavorites: Record<string, boolean> = {
  'SATILIK_1': true,
};

const favoriteListeners = new Set<() => void>();

export const getFavorites = (): Record<string, boolean> => ({ ...currentFavorites });

export const isItemFavorite = (
  item: { id: string; type?: ListingType | string },
  favoritesMap?: Record<string, boolean>
): boolean => {
  const favs = favoritesMap || currentFavorites;
  const key = getFavoriteKey(item.id, item.type);
  return !!favs[key] || (item.type === 'SATILIK' && !!favs[item.id]);
};

export const getFavoriteCount = (favoritesMap?: Record<string, boolean>): number => {
  const favs = favoritesMap || currentFavorites;
  return MOCK_LISTINGS.filter((item) => isItemFavorite(item, favs)).length;
};

export const toggleFavorite = (id: string, type?: ListingType | string) => {
  const key = getFavoriteKey(id, type);
  const item = MOCK_LISTINGS.find((i) => String(i.id) === String(id));
  const resolvedType = type || item?.type;

  const isFav =
    !!currentFavorites[key] ||
    (resolvedType ? !!currentFavorites[`${resolvedType}_${id}`] : false) ||
    (resolvedType === 'SATILIK' && !!currentFavorites[id]);

  const nextFavorites = { ...currentFavorites };

  if (isFav) {
    delete nextFavorites[key];
    delete nextFavorites[id];
    if (resolvedType) {
      delete nextFavorites[`${resolvedType}_${id}`];
    }
  } else {
    delete nextFavorites[id];
    nextFavorites[key] = true;
  }

  currentFavorites = nextFavorites;
  favoriteListeners.forEach((listener) => listener());
};

export const subscribeFavorites = (listener: () => void) => {
  favoriteListeners.add(listener);
  return () => {
    favoriteListeners.delete(listener);
  };
};

const borrowRequestListeners = new Set<() => void>();

export const subscribeBorrowRequests = (listener: () => void) => {
  borrowRequestListeners.add(listener);
  return () => {
    borrowRequestListeners.delete(listener);
  };
};

const listingListeners = new Set<() => void>();

export const subscribeListings = (listener: () => void) => {
  listingListeners.add(listener);
  return () => {
    listingListeners.delete(listener);
  };
};

export const deleteListing = (id: string): boolean => {
  const index = MOCK_LISTINGS.findIndex((item) => String(item.id) === String(id));
  if (index === -1) {
    return false;
  }

  const existingItem = MOCK_LISTINGS[index];

  // Sahiplik kontrolü: Sadece ilanın sahibi silebilir
  if (!isCurrentUser(existingItem.ownerId)) {
    return false;
  }

  MOCK_LISTINGS.splice(index, 1);

  const favKey = getFavoriteKey(existingItem.id, existingItem.type);
  if (currentFavorites[favKey] || currentFavorites[existingItem.id]) {
    const nextFavorites = { ...currentFavorites };
    delete nextFavorites[favKey];
    delete nextFavorites[existingItem.id];
    currentFavorites = nextFavorites;
    favoriteListeners.forEach((listener) => listener());
  }

  delete listingViewCounts[String(existingItem.id)];

  listingListeners.forEach((listener) => listener());
  borrowRequestListeners.forEach((listener) => listener());
  return true;
};

export const addBorrowRequest = (newRequest: {
  title: string;
  category: string;
  borrowNotice: string;
  duration: string;
  location: string;
  ownerId?: string;
  userName?: string;
  userFaculty?: string;
  icon?: string;
  status?: BorrowRequestStatus;
}) => {
  const item: ListingItem = {
    id: String(Date.now()),
    ownerId: newRequest.ownerId || CURRENT_USER_ID,
    title: newRequest.title,
    category: newRequest.category,
    type: 'ODUNC_TALEBI',
    borrowNotice: newRequest.borrowNotice,
    duration: newRequest.duration,
    location: newRequest.location,
    userName: newRequest.userName || CURRENT_USER_NAME,
    userFaculty: newRequest.userFaculty || CURRENT_USER.faculty,
    icon: newRequest.icon || 'package',
    cardColor: '#F8FAFC',
    status: newRequest.status || 'Aktif',
    createdAt: new Date().toISOString(),
    viewCount: 0,
  };
  MOCK_LISTINGS.unshift(item);
  borrowRequestListeners.forEach((listener) => listener());
  listingListeners.forEach((listener) => listener());
  return item;
};

export const addListing = (newListing: {
  title: string;
  category: string;
  type: 'SATILIK' | 'KIRALIK';
  price?: string;
  rentalPeriod?: RentalPeriod;
  duration?: string;
  borrowNotice?: string;
  location: string;
  condition?: ListingCondition;
  ownerId?: string;
  userName?: string;
  userFaculty?: string;
  icon?: string;
  cardColor?: string;
  imageUrl?: string;
}): ListingItem => {
  const item: ListingItem = {
    id: String(Date.now()),
    ownerId: newListing.ownerId || CURRENT_USER_ID,
    title: newListing.title,
    category: newListing.category,
    type: newListing.type,
    price: newListing.price,
    rentalPeriod: newListing.rentalPeriod,
    duration: newListing.duration,
    borrowNotice: newListing.borrowNotice,
    location: newListing.location,
    userName: newListing.userName || CURRENT_USER_NAME,
    userFaculty: newListing.userFaculty || CURRENT_USER.faculty,
    icon: newListing.icon || 'package',
    cardColor: newListing.cardColor || '#F8FAFC',
    condition: newListing.condition || 'İkinci el',
    createdAt: new Date().toISOString(),
    imageUrl: newListing.imageUrl,
    viewCount: 0,
  };
  MOCK_LISTINGS.unshift(item);
  listingListeners.forEach((listener) => listener());
  return item;
};

export const updateListing = (
  id: string,
  updatedData: {
    title: string;
    category: string;
    type: 'SATILIK' | 'KIRALIK';
    price?: string;
    rentalPeriod?: RentalPeriod;
    duration?: string;
    borrowNotice?: string;
    location: string;
    condition?: ListingCondition;
    icon?: string;
    cardColor?: string;
    imageUrl?: string;
  }
): ListingItem | null => {
  const index = MOCK_LISTINGS.findIndex((item) => String(item.id) === String(id));
  if (index === -1) {
    return null;
  }

  const existingItem = MOCK_LISTINGS[index];

  // Sahiplik kontrolü: Sadece ilanın sahibi güncelleyebilir
  if (!isCurrentUser(existingItem.ownerId)) {
    return null;
  }

  const updatedItem: ListingItem = {
    ...existingItem,
    title: updatedData.title,
    category: updatedData.category,
    type: updatedData.type,
    price: updatedData.price,
    rentalPeriod: updatedData.rentalPeriod,
    duration: updatedData.duration,
    borrowNotice: updatedData.borrowNotice,
    location: updatedData.location,
    condition: updatedData.condition || existingItem.condition,
    icon: updatedData.icon || existingItem.icon,
    cardColor: updatedData.cardColor || existingItem.cardColor,
    imageUrl: updatedData.imageUrl,
    viewCount: existingItem.viewCount ?? 0,
  };

  MOCK_LISTINGS[index] = updatedItem;
  listingListeners.forEach((listener) => listener());
  return updatedItem;
};

