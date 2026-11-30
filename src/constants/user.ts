export const CURRENT_USER_ID = 'user-miray';
export const CURRENT_USER_NAME = 'Miray Destan Yiğit';

export interface UserProfile {
  id: string;
  name: string;
  university: string;
  faculty: string;
  department: string;
  grade: string;
  isVerifiedStudent: boolean;
  roleLabel: string;
}

export const CURRENT_USER: UserProfile = {
  id: CURRENT_USER_ID,
  name: CURRENT_USER_NAME,
  university: 'İstanbul Üniversitesi',
  faculty: 'İktisat Fakültesi',
  department: 'Yönetim Bilişim Sistemleri',
  grade: '3. Sınıf',
  isVerifiedStudent: true,
  roleLabel: 'Öğrenci hesabı',
};

export const isCurrentUser = (userId?: string | null): boolean =>
  Boolean(userId && userId === CURRENT_USER_ID);
