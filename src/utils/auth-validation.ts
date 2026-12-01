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
