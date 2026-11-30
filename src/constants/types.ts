export type ListingType = 'SATILIK' | 'KIRALIK' | 'ODUNC_TALEBI';

export type RentalPeriod = 'günlük' | 'haftalık' | 'aylık';

export type ListingCondition = 'Yeni' | 'İkinci el';

export type BorrowRequestStatus = 'Aktif' | 'Tamamlandı';

export interface ListingItem {
  id: string;
  ownerId: string;
  title: string;
  category: string;
  type: ListingType;
  price?: string;
  rentalPeriod?: RentalPeriod;
  borrowNotice?: string;
  location: string;
  userName: string;
  userFaculty?: string;
  duration?: string;
  icon: string;
  cardColor: string;
  condition?: ListingCondition;
  status?: BorrowRequestStatus;
  createdAt?: string;
  imageUrl?: string;
  viewCount?: number;
}

export interface Category {
  id: string;
  label: string;
  icon: string;
}
