const ALLOWED_UNIVERSITY_DOMAINS = ['ogr.iu.edu.tr', 'istanbul.edu.tr'] as const;

export function isStrictAscii(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    if (value.charCodeAt(i) > 127) {
      return false;
    }
  }
  return true;
}

export function validateEmailSyntax(rawEmail: string): string | null {
  const trimmed = rawEmail.trim();
  if (!trimmed) {
    return 'E-posta adresi zorunludur.';
  }
  if (trimmed.length > 256) {
    return 'E-posta adresi 256 karakteri geçemez.';
  }
  if (!isStrictAscii(trimmed)) {
    return 'E-posta adresi yalnızca standart ASCII karakterleri içermelidir (Türkçe karakter kullanmayın).';
  }
  if (/\s/.test(trimmed) || trimmed.includes('<') || trimmed.includes('>')) {
    return 'Geçerli bir e-posta adresi girin.';
  }

  const normalized = trimmed.toLowerCase();
  const atIndex = normalized.indexOf('@');
  if (atIndex <= 0 || atIndex !== normalized.lastIndexOf('@') || atIndex === normalized.length - 1) {
    return 'Geçerli bir e-posta adresi girin.';
  }

  const localPart = normalized.slice(0, atIndex);
  const domainPart = normalized.slice(atIndex + 1);
  if (
    localPart.length > 64 ||
    localPart.startsWith('.') ||
    localPart.endsWith('.') ||
    localPart.includes('..') ||
    !/^[a-z0-9._%+-]+$/.test(localPart)
  ) {
    return 'Geçerli bir e-posta adresi girin.';
  }

  if (
    domainPart.length > 253 ||
    domainPart.startsWith('.') ||
    domainPart.endsWith('.') ||
    !domainPart.includes('.') ||
    !/^[a-z0-9.-]+$/.test(domainPart)
  ) {
    return 'Geçerli bir e-posta adresi girin.';
  }

  return null;
}

export function validateUniversityEmail(rawEmail: string): string | null {
  const syntaxError = validateEmailSyntax(rawEmail);
  if (syntaxError) {
    return syntaxError;
  }

  const normalized = rawEmail.trim().toLowerCase();
  const [localPart, domainPart] = normalized.split('@');

  if (localPart.includes('+')) {
    return 'Üniversite kaydı için "+" içeren alt adresler kabul edilmez.';
  }

  if (!ALLOWED_UNIVERSITY_DOMAINS.includes(domainPart as (typeof ALLOWED_UNIVERSITY_DOMAINS)[number])) {
    return 'Yalnızca @ogr.iu.edu.tr veya @istanbul.edu.tr adresleri kabul edilir.';
  }

  return null;
}

export function validateStrongPassword(password: string, email?: string): string | null {
  if (!password) {
    return 'Şifre zorunludur.';
  }
  if (password.length < 8 || password.length > 128) {
    return 'Şifre 8 ile 128 karakter arasında olmalıdır.';
  }
  if (!/[A-Z]/.test(password)) {
    return 'Şifre en az bir büyük harf (A-Z) içermelidir.';
  }
  if (!/[a-z]/.test(password)) {
    return 'Şifre en az bir küçük harf (a-z) içermelidir.';
  }
  if (!/[0-9]/.test(password)) {
    return 'Şifre en az bir rakam (0-9) içermelidir.';
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return 'Şifre en az bir özel karakter (!@#$% vb.) içermelidir.';
  }

  const normalizedEmail = email?.trim().toLowerCase() ?? '';
  if (normalizedEmail) {
    if (password.toLowerCase() === normalizedEmail) {
      return 'Şifre e-posta adresinizle aynı olamaz.';
    }
    const atIndex = normalizedEmail.indexOf('@');
    const localPart = atIndex > 0 ? normalizedEmail.slice(0, atIndex) : '';
    if (localPart.length >= 4 && password.toLowerCase().includes(localPart)) {
      return 'Şifre e-posta kullanıcı adınızı içeremez.';
    }
  }

  return null;
}

export function validateOtpCode(rawCode: string): string | null {
  const code = rawCode.trim();
  if (!/^\d{6}$/.test(code)) {
    return 'Doğrulama kodu 6 haneli rakamlardan oluşmalıdır.';
  }
  return null;
}

export interface BirthDateParts {
  year: number;
  month: number;
  day: number;
}

export function formatBirthDateInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) {
    return digits;
  }
  if (digits.length <= 4) {
    return `${digits.slice(0, 2)}.${digits.slice(2)}`;
  }
  return `${digits.slice(0, 2)}.${digits.slice(2, 4)}.${digits.slice(4)}`;
}

export function parseBirthDate(raw: string): BirthDateParts | null {
  const trimmed = raw.trim();
  let yearStr: string;
  let monthStr: string;
  let dayStr: string;

  const dotMatch = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(trimmed);
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);

  if (dotMatch) {
    [, dayStr, monthStr, yearStr] = dotMatch;
  } else if (isoMatch) {
    [, yearStr, monthStr, dayStr] = isoMatch;
  } else {
    return null;
  }

  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const candidate = new Date(Date.UTC(year, month - 1, day));
  if (
    candidate.getUTCFullYear() !== year ||
    candidate.getUTCMonth() !== month - 1 ||
    candidate.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

export function isAtLeast18(birthDate: BirthDateParts, today: BirthDateParts): boolean {
  let age = today.year - birthDate.year;
  if (
    today.month < birthDate.month ||
    (today.month === birthDate.month && today.day < birthDate.day)
  ) {
    age -= 1;
  }
  return age >= 18;
}

function toIsoDate(parts: BirthDateParts): string {
  const y = String(parts.year).padStart(4, '0');
  const m = String(parts.month).padStart(2, '0');
  const d = String(parts.day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function validateAdultBirthDate(
  rawBirthDate: string,
  referenceDate: Date = new Date()
): { error: string | null; isoDate: string | null } {
  const trimmed = rawBirthDate.trim();
  if (!trimmed) {
    return { error: 'Doğum tarihi zorunludur.', isoDate: null };
  }

  const parsed = parseBirthDate(trimmed);
  if (!parsed) {
    return { error: 'Geçerli bir doğum tarihi girin (GG.AA.YYYY).', isoDate: null };
  }

  const today: BirthDateParts = {
    year: referenceDate.getFullYear(),
    month: referenceDate.getMonth() + 1,
    day: referenceDate.getDate(),
  };

  const isFuture =
    parsed.year > today.year ||
    (parsed.year === today.year && parsed.month > today.month) ||
    (parsed.year === today.year && parsed.month === today.month && parsed.day > today.day);

  if (isFuture) {
    return { error: 'Doğum tarihi gelecekte bir tarih olamaz.', isoDate: null };
  }

  if (parsed.year < 1900) {
    return { error: 'Geçerli bir doğum tarihi girin.', isoDate: null };
  }

  if (!isAtLeast18(parsed, today)) {
    return {
      error: 'Vefalaş’a yalnızca 18 yaşını doldurmuş kişiler üye olabilir.',
      isoDate: null,
    };
  }

  return { error: null, isoDate: toIsoDate(parsed) };
}
