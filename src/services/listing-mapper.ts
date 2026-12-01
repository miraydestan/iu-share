import type {
  BackendListingCategory,
  BackendListingCondition,
  BackendListingStatus,
  BackendListingType,
  BackendRentalPeriod,
  ListingSortBy,
} from '@/types/api';

export interface CategoryMeta {
  value: BackendListingCategory;
  label: string;
  icon: string;
}

export const LISTING_CATEGORIES: CategoryMeta[] = [
  { value: 'LectureNotes', label: 'Ders Notları ve Çıkmış Sorular', icon: 'book' },
  { value: 'BooksAndResources', label: 'Kitap ve Ders Kaynakları', icon: 'book' },
  { value: 'Electronics', label: 'Elektronik', icon: 'laptop' },
  { value: 'StationeryAndArt', label: 'Kırtasiye ve Sanat', icon: 'package' },
  { value: 'ClothingAndAccessories', label: 'Giyim ve Aksesuar', icon: 'shirt' },
  { value: 'HomeAndDorm', label: 'Ev, Yurt ve Yaşam', icon: 'home' },
  { value: 'SportsAndOutdoor', label: 'Spor ve Outdoor', icon: 'sparkles' },
  { value: 'HobbiesAndGames', label: 'Hobi ve Oyun', icon: 'sparkles' },
  { value: 'MusicalInstruments', label: 'Müzik Aletleri', icon: 'sparkles' },
  { value: 'BicyclesAndTransport', label: 'Bisiklet ve Ulaşım', icon: 'sparkles' },
  { value: 'PersonalCare', label: 'Kişisel Bakım', icon: 'heart' },
  { value: 'Other', label: 'Diğer', icon: 'package' },
];

const CATEGORY_MAP = new Map<BackendListingCategory, CategoryMeta>(
  LISTING_CATEGORIES.map((item) => [item.value, item])
);

export const LISTING_TYPE_LABELS: Record<BackendListingType, string> = {
  Sale: 'SATILIK',
  Rent: 'KİRALIK',
  BorrowNeed: 'ÖDÜNÇ TALEBİ',
};

export const LISTING_TYPE_SHORT_LABELS: Record<BackendListingType, string> = {
  Sale: 'SATILIK',
  Rent: 'KİRALIK',
  BorrowNeed: 'ÖDÜNÇ',
};

export const LISTING_CONDITION_LABELS: Record<BackendListingCondition, string> = {
  New: 'Yeni',
  Used: 'İkinci el',
};

export const LISTING_STATUS_LABELS: Record<BackendListingStatus, string> = {
  Active: 'Aktif',
  Reserved: 'Rezerve',
  Completed: 'Tamamlandı',
  Cancelled: 'İptal',
  Archived: 'Arşiv',
};

export const RENTAL_PERIOD_OPTIONS: {
  value: BackendRentalPeriod;
  label: string;
  unit: string;
}[] = [
  { value: 'Daily', label: 'Günlük', unit: 'gün' },
  { value: 'Weekly', label: 'Haftalık', unit: 'hafta' },
  { value: 'Monthly', label: 'Aylık', unit: 'ay' },
];

export const SORT_OPTIONS: { value: ListingSortBy; label: string }[] = [
  { value: 'newest', label: 'En yeni' },
  { value: 'popularity', label: 'En popüler' },
  { value: 'price_asc', label: 'Fiyat: düşükten yükseğe' },
  { value: 'price_desc', label: 'Fiyat: yüksekten düşüğe' },
  { value: 'oldest', label: 'En eski' },
];

export const BORROW_SORT_OPTIONS: { value: ListingSortBy; label: string }[] = [
  { value: 'newest', label: 'En yeni' },
  { value: 'popularity', label: 'En popüler' },
  { value: 'oldest', label: 'En eski' },
];

export const COMMON_CAMPUSES = ['Beyazıt', 'Avcılar', 'Vezneciler', 'Cerrahpaşa'] as const;

export function getCategoryLabel(category: BackendListingCategory): string {
  return CATEGORY_MAP.get(category)?.label ?? 'Diğer';
}

export function getCategoryIcon(category: BackendListingCategory): string {
  return CATEGORY_MAP.get(category)?.icon ?? 'package';
}

export function getRentalPeriodUnit(period: BackendRentalPeriod | null): string {
  if (!period) return 'gün';
  return RENTAL_PERIOD_OPTIONS.find((p) => p.value === period)?.unit ?? 'gün';
}

export function getRentalPeriodLabel(period: BackendRentalPeriod | null): string {
  if (!period) return '';
  return RENTAL_PERIOD_OPTIONS.find((p) => p.value === period)?.label ?? '';
}

export function getSortLabel(sortBy: ListingSortBy): string {
  return SORT_OPTIONS.find((s) => s.value === sortBy)?.label ?? 'En yeni';
}

export function formatListingPrice(params: {
  type: BackendListingType;
  price: number | null;
  currency: string;
  isFree: boolean;
  rentalPeriod: BackendRentalPeriod | null;
}): string {
  if (params.type === 'BorrowNeed') {
    return 'Ödünç Talebi';
  }

  if (params.isFree || params.price === null) {
    return 'Ücretsiz';
  }

  const currencyLabel = params.currency === 'TRY' ? 'TL' : params.currency;
  const formattedNumber = Number.isInteger(params.price)
    ? params.price.toLocaleString('tr-TR')
    : params.price.toLocaleString('tr-TR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

  if (params.type === 'Rent') {
    return `${formattedNumber} ${currencyLabel} / ${getRentalPeriodUnit(params.rentalPeriod)}`;
  }

  return `${formattedNumber} ${currencyLabel}`;
}

export function formatTurkishDate(isoDate?: string | null): string | null {
  if (!isoDate) return null;
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function getInitials(fullName?: string | null): string {
  if (!fullName || fullName.trim().length === 0) return 'İÜ';
  return fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .toLocaleUpperCase('tr-TR')
    .slice(0, 2);
}

export function isValidHttpUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 1000) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function parseDurationDaysFromText(durationText?: string | null): number | null {
  if (!durationText) return null;
  const lower = durationText.trim().toLocaleLowerCase('tr-TR');
  const match = lower.match(/\d+/);
  if (!match) return null;
  const num = Number.parseInt(match[0], 10);
  if (!Number.isFinite(num) || num <= 0) return null;
  if (lower.includes('ay')) return num * 30;
  if (lower.includes('hafta')) return num * 7;
  return num;
}
