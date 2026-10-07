export interface ListingItem {
  id: string;
  title: string;
  category: string;
  type: 'SATILIK' | 'ODUNC_TALEBI';
  price?: string;
  borrowNotice?: string;
  location: string;
  userName: string;
  userFaculty?: string;
  duration?: string;
  icon: string;
  cardColor: string;
}

export const CATEGORIES = [
  { id: 'all', label: 'Tümü'},
  { id: 'kitap', label: 'Kitap' },
  { id: 'elektronik', label: 'Elektronik'},
  { id: 'giyim', label: 'Giyim'},
  { id: 'ev', label: 'Ev & Eşya'},
  { id: 'okul', label: 'Okul'},
  { id: 'diger', label: 'Diğer'},
];

export const MOCK_LISTINGS: ListingItem[] = [
  {
    id: '1',
    title: 'Calculus Ders Kitabı',
    category: 'Kitap',
    type: 'SATILIK',
    price: '150 TL',
    location: 'Beyazıt',
    userName: 'Ayşe K.',
    userFaculty: 'Fen Fakültesi',
    icon: '📚',
    cardColor: '#EFF6FF',
  },
  {
    id: '2',
    title: 'Kablosuz Mouse',
    category: 'Elektronik',
    type: 'SATILIK',
    price: '300 TL',
    location: 'Avcılar',
    userName: 'Mehmet T.',
    userFaculty: 'Mühendislik Fak.',
    icon: '🖱️',
    cardColor: '#F0FDF4',
  },
  {
    id: '3',
    title: 'Kışlık Mont',
    category: 'Giyim',
    type: 'SATILIK',
    price: '450 TL',
    location: 'Beyazıt',
    userName: 'Zeynep A.',
    userFaculty: 'Edebiyat Fakültesi',
    icon: '🧥',
    cardColor: '#FEF2F2',
  },
  {
    id: '4',
    title: 'Laptop İhtiyacı',
    category: 'Elektronik',
    type: 'ODUNC_TALEBI',
    borrowNotice: 'Final haftasında 2 günlüğüne laptop arıyorum.',
    duration: '2 gün',
    location: 'Beyazıt',
    userName: 'Can E.',
    userFaculty: 'Hukuk Fakültesi',
    icon: '💻',
    cardColor: '#FFFBEB',
  },
  {
    id: '5',
    title: 'Mühendislik Hesap Makinesi',
    category: 'Okul',
    type: 'SATILIK',
    price: '220 TL',
    location: 'Avcılar',
    userName: 'Burak D.',
    userFaculty: 'Mühendislik Fak.',
    icon: '🎒',
    cardColor: '#F5F3FF',
  },
  {
    id: '6',
    title: 'Final İçin Çizim Masası',
    category: 'Ev & Eşya',
    type: 'ODUNC_TALEBI',
    borrowNotice: 'Proje teslimi için 3 günlüğüne çizim masası gerekli.',
    duration: '3 gün',
    location: 'Beyazıt',
    userName: 'Elif S.',
    userFaculty: 'Mimarlık Fakültesi',
    icon: '🪑',
    cardColor: '#FFF7ED',
  },
];

// Favori State Yardımcıları (Tüm ekranlar arasında senkronize)
let currentFavorites: Record<string, boolean> = {
  '1': true,
};

const favoriteListeners = new Set<() => void>();

export const getFavorites = (): Record<string, boolean> => ({ ...currentFavorites });

export const toggleFavorite = (id: string) => {
  currentFavorites = {
    ...currentFavorites,
    [id]: !currentFavorites[id],
  };
  favoriteListeners.forEach((listener) => listener());
};

export const subscribeFavorites = (listener: () => void) => {
  favoriteListeners.add(listener);
  return () => {
    favoriteListeners.delete(listener);
  };
};

export const addBorrowRequest = (newRequest: {
  title: string;
  category: string;
  borrowNotice: string;
  duration: string;
  location: string;
  userName?: string;
  icon?: string;
}) => {
  const item: ListingItem = {
    id: String(Date.now()),
    title: newRequest.title,
    category: newRequest.category,
    type: 'ODUNC_TALEBI',
    borrowNotice: newRequest.borrowNotice,
    duration: newRequest.duration,
    location: newRequest.location,
    userName: newRequest.userName || 'Miray D.',
    userFaculty: 'İÜ Öğrencisi',
    icon: newRequest.icon || '📦',
    cardColor: '#FFFBEB',
  };
  MOCK_LISTINGS.unshift(item);
  return item;
};
