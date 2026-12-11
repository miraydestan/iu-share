import { Alert, Linking } from 'react-native';

export const ACTIVE_TERMS_VERSION = '1.0';

export type LegalDocumentKey = 'terms' | 'kvkk' | 'privacy';

export const LEGAL_BASE_URL = 'https://miraydestan.github.io/iu-share';

export const LEGAL_URLS: Record<LegalDocumentKey, string> = {
  terms: `${LEGAL_BASE_URL}/terms-of-service/`,
  privacy: `${LEGAL_BASE_URL}/privacy-policy/`,
  kvkk: `${LEGAL_BASE_URL}/kvkk-aydinlatma/`,
};

export async function openLegalUrl(key: LegalDocumentKey): Promise<void> {
  const url = LEGAL_URLS[key];
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert(
      'Bağlantı Açılamadı',
      `Sayfa tarayıcıda açılamadı. Adres: ${url}`
    );
  }
}

export interface LegalDocumentContent {
  key: LegalDocumentKey;
  title: string;
  subtitle: string;
  body: string;
}

export const LEGAL_DOCUMENTS: Record<LegalDocumentKey, LegalDocumentContent> = {
  terms: {
    key: 'terms',
    title: 'Vefalaş Kullanım Koşulları',
    subtitle: `Sürüm ${ACTIVE_TERMS_VERSION}`,
    body: `1. Hizmetin Niteliği ve Kapsamı
Vefalaş, yalnızca 18 yaşını doldurmuş ve İstanbul Üniversitesi e-posta adresine sahip öğrencilerin ve mensupların eşya satış, kiralama ve ödünç alma/verme ilanları yayımlayabildiği, ilanları favorileyebildiği ve uygulama içi mesajlaşma üzerinden iletişim kurabildiği bir kampüs paylaşım platformudur.

Uygulama üzerinden herhangi bir ödeme, tahsilat, kargo, emanet (escrow) veya çevrimiçi satın alma işlemi gerçekleştirilmez. Satış, kiralama veya ödünç verme anlaşmaları, ürünün durumu, fiyat, teslimat yeri, iade tarihi ve ödeme koşulları ilgili kullanıcılar arasında belirlenir ve tarafların sorumluluğundadır.

2. Üyelik Şartları ve Hesap Güvenliği
Vefalaş'ın ilk sürümünde yalnızca 18 yaşını doldurmuş kişiler üye olabilir; ilk sürümde veli/vasi onayı sistemi bulunmamaktadır. Kayıt sırasında beyan edilen doğum tarihi gün, ay ve yıl birlikte değerlendirilerek sunucu tarafından kontrol edilir (resmî kimlik veya devlet sistemi doğrulaması yapılmaz). Üyelik yalnızca geçerli @ogr.iu.edu.tr ve @istanbul.edu.tr uzantılı e-posta adresleriyle yapılabilir. Doğrulanmamış e-posta hesaplarıyla giriş yapılamaz. Kullanıcı, kayıt ve profil bilgilerinin doğru olmasından ve hesabının/şifresinin gizliliğini korumaktan sorumludur. Arka arkaya 5 hatalı giriş denemesinde güvenlik amacıyla hesap geçici olarak (15 dakika) kilitlenir.

3. Kullanıcı İçerikleri ve Kabul Edilebilir Kullanım
Kullanıcılar tarafından oluşturulan ilan başlıkları, açıklamalar, konum metinleri, profil bilgileri, fotoğraflar (avatar, ilan ve sohbet ekleri) ile mesajlar ilgili kullanıcının kendi sorumluluğundadır. Türkiye Cumhuriyeti kanunlarına aykırı, yasa dışı ürün/hizmet ilanları, yanıltıcı/sahte içerikler, fikri mülkiyet veya kişilik haklarını ihlal eden paylaşımlar, hakaret, tehdit, taciz, spam ve yetkisiz erişim girişimleri yasaktır. İhlal bildirimleri vefalas.app@gmail.com adresine iletilebilir.

4. İlan Görselleri ve EXIF Temizliği
Yüklenen JPG, PNG ve WebP görsellerdeki EXIF, GPS koordinatları, cihaz/çekim bilgileri, yorum ve XMP meta verileri sunucu tarafından depolamaya kaydedilmeden önce otomatik olarak temizlenmektedir. Buna karşın görselin kendisinde yer alan açık kişisel verilerin (yüz, belge, plaka vb.) paylaşılmaması kullanıcının sorumluluğundadır.

5. Hesap Silme ve Hizmetin Askıya Alınması
Kullanıcı, profil ekranındaki "Hesabımı Sil" seçeneği ile hesabını istediği zaman silebilir. Bu durumda kullanıcının kimlik bilgileri değiştirilir ve hesabı pasifleştirilir; doğum tarihi ve profil bilgileri temizlenir, profil avatarı ve ilan görselleri fiziksel olarak silinir (Azure Blob Storage'daki 7 günlük Soft Delete sonrası yok edilir), ilanlar arşivlenir. Buna karşılık karşı tarafın sohbet geçmişi ile mesaj ekleri ve geçmiş ödünç işlem, şikâyet ve sözleşme onay kayıtları korunabilir. Koşullara aykırı kullanım, gerçeğe aykırı yaş beyanı veya güvenlik riski hâlinde hizmet sağlayıcı hesabı geçici veya kalıcı olarak pasife alma hakkını saklı tutar.

6. Sorumluluk Sınırı ve İletişim
Hizmet sağlayıcı (Miray Destan Yiğit — şahıs işletimi), kendi kastı veya ağır ihmali bulunmadığı durumlarda ve 6098 sayılı Türk Borçlar Kanunu m. 115 ile emredici hukuk kuralları saklı kalmak kaydıyla, kullanıcılar arasındaki işlemlerden veya üçüncü taraf altyapı kesintilerinden doğan dolaylı zararlardan sorumlu tutulamaz.
İletişim: vefalas.app@gmail.com`,
  },
  kvkk: {
    key: 'kvkk',
    title: 'KVKK Aydınlatma Metni',
    subtitle: '6698 Sayılı Kanun Kapsamında Bilgilendirme',
    body: `Veri Sorumlusu: Miray Destan Yiğit (şahıs işletimi)
İletişim: vefalas.app@gmail.com

1. İşlenen Kişisel Veriler
Vefalaş'a yalnızca 18 yaşını doldurmuş ve @ogr.iu.edu.tr / @istanbul.edu.tr uzantılı e-posta adresine sahip kişiler kayıt olabilir. Kimlik ve akademik profil verileri (ad-soyad, üniversite, isteğe bağlı fakülte/bölüm/sınıf, avatar), doğum tarihi (yalnızca 18 yaş kontrolü için; diğer kullanıcılara gösterilmez ve loglanmaz), iletişim verisi (İÜ e-posta adresi), parola ve OTP özetleri, sözleşme onay kayıtları, oturum/IP güvenlik verileri, ilan/konum metni/görseller (EXIF/GPS temizlenerek), mesajlaşma ve ödünç işlem verileri, şikâyet/engelleme kayıtları ile push bildirim/cihaz verileri işlenir.

Uygulama telefon numarası, biyografi, GPS/cihaz konumu, ödeme/kart bilgisi, reklam takip kimliği (IDFA) ve analitik/çerez verisi toplamaz.

2. İşleme Amaçları ve Hukuki Sebepler
Verileriniz KVKK m. 5/2-c (üyelik ve platform hizmetlerinin kurulması/ifası), m. 5/2-f (18 yaş ve sözleşme ehliyeti kontrolü, bilgi ve sistem güvenliği, hız sınırlama, hata takibi), m. 5/2-e (hakkın tesisi, kullanılması veya korunması) ve ilgili olduğu ölçüde m. 5/2-d (alenileştirme) hukuki sebepleri kapsamında işlenir.

3. Üçüncü Taraf Altyapılar ve Yurt Dışı Aktarım
Üretim veritabanı (Neon PostgreSQL — Frankfurt), API ve özel dosya depolama (Microsoft Azure — France Central), anlık bildirim (Expo Push Service, Apple APNs, Google FCM) ve e-posta iletimi (Brevo SMTP) altyapıları kullanılmaktadır. KVKK m. 9/4 kapsamında Standart Sözleşme imzalanması ve Kurum'a bildirilmesi süreci henüz tamamlanmamıştır.

4. Saklama ve Hesap Silme
OTP kodları 15 dakika, yenileme jetonları 14 gün geçerlidir ve süresi dolanlar otomatik temizlenir; tamamlanmış bildirim/medya kuyruğu kayıtları 14 gün sonunda temizlenir. "Hesabımı Sil" işleminde kimlik bilgileriniz değiştirilir ve hesabınız pasifleştirilir; doğum tarihiniz (birth_date), avatarınız ve ilan görselleriniz, favoriler, engelleme kayıtları, bildirim tokenları, oturum ve OTP kayıtları silinir. Karşı tarafın sohbet geçmişi/ekleri, geçmiş ödünç kayıtları, şikâyet ve sözleşme onay kayıtları korunabilir. 10 Aralık 2026 tarihli manuel Neon snapshot içindeki veriler hesap silme sonrası otomatik silinmez.

5. Başvuru Haklarınız (KVKK m. 11)
Haklarınıza ilişkin taleplerinizi hesabınızda kayıtlı üniversite e-postanız üzerinden vefalas.app@gmail.com adresine veya Veri Sorumlusuna Başvuru Usul ve Esasları Hakkında Tebliğ kapsamındaki geçerli kanallarla iletebilirsiniz.`,
  },
  privacy: {
    key: 'privacy',
    title: 'Vefalaş Gizlilik Politikası',
    subtitle: 'Veri Güvenliği ve Gizlilik İlkeleri',
    body: `Veri Sorumlusu: Miray Destan Yiğit (şahıs işletimi)
İletişim: vefalas.app@gmail.com

1. 18 Yaş Kontrolü ve Doğum Tarihi
Vefalaş'ın ilk sürümü yalnızca 18 yaşını doldurmuş kişilere açıktır; veli/vasi onayı sistemi bulunmamaktadır. Kayıt sırasında alınan doğum tarihi sunucu tarafında gün, ay ve yıl olarak kontrol edilir (resmî kimlik veya devlet sistemi üzerinden doğrulama yapılmaz). Doğum tarihiniz diğer kullanıcılara gösterilmez, loglara yazılmaz ve hesabınızı sildiğinizde temizlenir.

2. Topladığımız ve Toplamadığımız Veriler
Kayıt ve kullanım sırasında ad-soyad, doğum tarihi, İÜ e-posta adresi, hash'lenmiş parola, isteğe bağlı fakülte/bölüm/sınıf, profil fotoğrafı, ilan içerik ve fotoğrafları, mesajlar/ekler, ödünç işlem bilgileri, şikâyet/engelleme kayıtları, oturum/IP güvenlik kayıtları ve push bildirim cihaz bilgileri işlenir.
Vefalaş GPS konumu, telefon numarası, biyografi, ödeme/kart bilgisi, reklam takip kimliği (IDFA), analitik SDK'sı, çerez, kamera, mikrofon ve Face ID izni toplamaz.

3. Fotoğraflar ve EXIF / GPS Meta Verileri
Yüklenen JPG, PNG ve WebP görseller sunucuda doğrulanır ve depolamaya kaydedilmeden önce gömülü EXIF, GPS, cihaz ve XMP meta verileri otomatik olarak temizlenir.

4. Altyapı ve İstemci Güvenliği
Erişim ve yenileme jetonları mobil cihazda şifreli alanda (expo-secure-store) saklanır. Üretim verileri PostgreSQL (Neon — Frankfurt) ve herkese kapalı Azure Blob Storage (France Central) üzerinde barındırılır.

5. Hesap Silme
Hesabınızı sildiğinizde kimlik bilgileriniz değiştirilir ve hesabınız pasifleştirilir; doğum tarihiniz, avatar ve ilan görselleriniz temizlenir/silinir (7 günlük Soft Delete sonrası kalıcı olarak yok edilir). İlanlarınız arşivlenir; karşı tarafın sohbet geçmişi/ekleri ve geçmiş ödünç işlem, şikâyet ve sözleşme onay kayıtları korunabilir.`,
  },
};
