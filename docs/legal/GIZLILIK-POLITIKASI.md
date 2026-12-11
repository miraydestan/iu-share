# VEFALAŞ GİZLİLİK POLİTİKASI

**Son Güncelleme Tarihi:** 11 Aralık 2026

Bu Gizlilik Politikası, **Miray Destan Yiğit** tarafından şahıs olarak sunulan **Vefalaş** mobil ve web uygulamasını kullanırken hangi verilerin işlendiğini, yaş kontrolünün nasıl yapıldığını, verilerin nerede ve nasıl saklandığını, hangi teknik servislerle paylaşıldığını ve haklarınızı açıklar. KVKK m. 10 kapsamındaki detaylı hukuki bilgilendirme için ayrıca [KVKK Aydınlatma Metni](./KVKK-AYDINLATMA-METNI.md) incelenmelidir.

- **Veri Sorumlusu:** Miray Destan Yiğit *(gerçek kişi; ayrı bir şirket, dernek veya tüzel kişilik bulunmamaktadır)*
- **İletişim E-posta Adresi:** `vefalas.app@gmail.com`
- **Yazılı Tebligat / KEP Adresi:** Kamuya açık ayrı bir yazılı tebligat veya KEP adresi henüz tanımlanmamıştır *(kişisel ikametgâh adresi yayımlanmamaktadır)*.

---

## 1. Üyelik Şartları, 18 Yaş Kontrolü ve Doğum Tarihi Kullanımı

Vefalaş'ın ilk sürümü yalnızca **18 yaşını doldurmuş** ve geçerli `@ogr.iu.edu.tr` veya `@istanbul.edu.tr` uzantılı İstanbul Üniversitesi e-posta adresine sahip kişilere açıktır. İlk sürümde veli veya vasi onayı sistemi bulunmamaktadır.

- **Doğum Tarihinin Alınması ve Kontrolü:** Kayıt sırasında doğum tarihiniz alınır; sunucu tarafında gün, ay ve yıl birlikte değerlendirilerek 18. doğum gününüzü doldurup doldurmadığınız hesaplanır. 18 yaşından küçük kişilerin, geçersiz tarihlerin ve gelecekteki tarihlerin kayıt isteği reddedilir.
- **Resmî Kimlik Doğrulaması Yapılmaz:** Vefalaş, resmî kimlik belgesi veya devlet sistemleri (MERNİS/e-Devlet vb.) üzerinden yaş doğrulaması yapmaz; kontrol yalnızca beyan ettiğiniz doğum tarihine göre gerçekleştirilir.
- **Veri Minimizasyonu:** Doğum tarihiniz profilinizde veya diğer kullanıcılara gösterilmez ve uygulama loglarına yazılmaz. Hesabınızı sildiğinizde doğum tarihi veriniz veritabanından temizlenir.

---

## 2. Topladığımız Veriler

### Sizin Sağladığınız Veriler
- **Hesap ve Profil Bilgileri:** Ad-soyad, doğum tarihi, İstanbul Üniversitesi e-posta adresi, parola (güvenli tek yönlü özetleme ile saklanır), isteğe bağlı fakülte, bölüm, sınıf bilgisi ve profil fotoğrafı (avatar).
- **İlan Bilgileri:** Başlık, açıklama, kategori, ürün durumu, satış/kiralama fiyatı ve süresi, manuel olarak seçtiğiniz veya yazdığınız kampüs/teslimat konumu metni (ör. Beyazıt, Avcılar, Vezneciler, Cerrahpaşa) ve ilan fotoğrafları (en fazla 8 adet JPG/PNG/WebP).
- **Sohbet Mesajları ve Mesaj Ekleri:** Diğer kullanıcılarla yaptığınız sohbet mesajları (metin içerikleri) ile sohbet içi görsel ekleri (en fazla 4 adet JPG/PNG/WebP; dosya adı, türü ve boyutu). Mesaj içerikleri ile mesaj ekleri ayrı veri kategorileri olarak değerlendirilir.
- **Ödünç İşlem ve Favori Bilgileri:** Favori ilanlarınız ile ödünç alma/kiralama taleplerine ve teslim/iade süreçlerine ilişkin tarih, süre, teslim yeri ve notlar.
- **Engelleme ve Şikâyet Bilgileri:** Uygulama içinde engellediğiniz kullanıcı ilişkileri; bir kullanıcıyı veya ilanı şikâyet ettiğinizde seçtiğiniz şikâyet nedeni ve isteğe bağlı açıklama metniniz *(şikâyetçinin kimliği ve açıklaması şikâyet edilen kullanıcıya gösterilmez)*.

### Otomatik Olarak İşlenen Veriler
- **Kullanım Koşulları Kabul Kayıtları:** Kayıt sırasında onayladığınız Kullanım Koşulları sürümü (`1.0`) ve kabul tarihi/saati.
- **Oturum, Güvenlik ve IP Bilgileri:**
  - **Veritabanında tutulan IP kayıtları:** Oturum açma ve yenileme sırasında yenileme jetonu kaydına (`created_by_ip`), şifre sıfırlama talebinde ise şifre sıfırlama token kaydına (`requested_by_ip`) istemci IP adresi kaydedilir.
  - **Bellekte geçici IP kullanımı (Rate Limiting):** İstek hız sınırlama koruması için IP adresleri uygulama belleğinde **1, 5 ve 15 dakikalık** pencereler boyunca geçici olarak kullanılır.
  - **Diğer güvenlik verileri:** Özetlenmiş yenileme jetonları, cihaz adı etiketi ve e-posta doğrulama/şifre sıfırlama OTP kodlarının özetlenmiş kayıtları. *(Uygulama `User-Agent` bilgisini toplamaz.)*
- **Anlık Bildirim (Push Notification) ve Uygulama İçi Bildirim Bilgileri:** Uygulama içi bildirim kayıtları, push bildirim jetonu, işletim sistemi platformu, cihaz tanımlayıcısı (iOS'te uygulama kurulumuna özel güvenli cihaz kimliği; Android'de cihaz/derleme tanımlayıcısı), cihaz adı/modeli, uygulama sürümü, bildirim tercihleriniz ve teslimat/kuyruk kayıtları.

---

## 3. Toplamadığımız Veriler

Vefalaş aşağıdaki verileri **toplamaz ve işlemez:**
- **GPS / Cihaz Konumu:** Uygulama arka planda veya ön planda GPS konumu istemez ve toplamaz. Yalnızca kullanıcının elle girdiği/seçtiği metin tabanlı konum bilgisi kullanılır.
- **Telefon Numarası ve Biyografi:** Kayıt ve profil ekranlarında telefon numarası veya biyografi alanı yoktur.
- **Ödeme ve Kart Bilgileri:** Uygulama içi ödeme altyapısı bulunmamaktadır; kredi kartı, banka hesabı veya fatura bilgisi toplanmaz.
- **Reklam Takibi, Analitik ve Çerezler:** Reklam takip kimliği (IDFA/ATT), üçüncü taraf analitik SDK'sı, çökme raporlama SDK'sı (Crashlytics vb.) veya kimlik doğrulama çerezi kullanılmaz.
- **Kamera, Mikrofon ve Yüz Tanıma (Face ID):** Uygulama yalnızca kullanıcının seçtiği görseller için cihazın fotoğraf arşivine erişir; kamera, mikrofon ve Face ID izni talep edilmez.

---

## 4. Fotoğraflar ve EXIF / GPS Meta Verilerinin Temizlenmesi

Profil avatarı, ilan fotoğrafı ve sohbet eki olarak yüklediğiniz görseller sunucu tarafında boyut (en fazla 5 MB), uzantı, MIME tipi ve dosya imzası (JPG, PNG, WebP) yönünden doğrulanır; ayrıca **depolamaya kaydedilmeden önce EXIF, GPS koordinatları, cihaz/çekim bilgileri, yorumlar ve XMP meta verileri sunucu tarafından otomatik olarak temizlenir.**

Buna karşın üçüncü kişilerin özel hayatını ihlal eden veya kimlik/kart gibi hassas belgeleri içeren görsellerin yüklenmemesi kullanıcının sorumluluğundadır.

---

## 5. Diğer Kullanıcılarla Paylaşılan Veriler, Altyapı ve Üçüncü Taraf Servisler

### Diğer Kayıtlı Kullanıcılarla Paylaşılan Veriler
- **Profil ve İlan Verileri:** Ad-soyadınız, üniversite ve isteğe bağlı akademik profil bilgileriniz (fakülte, bölüm, sınıf, avatar) ile yayımladığınız ilanların başlık, açıklama, görseller, manuel konum metni, fiyat ve süre bilgileri yalnızca doğrulanmış İstanbul Üniversitesi e-posta adresine sahip diğer kayıtlı kullanıcılara gösterilir. **Doğum tarihiniz hiçbir kullanıcıya gösterilmez.**
- **Sohbet Mesajları ve Ekleri:** Gönderdiğiniz mesaj içerikleri ve mesaj ekleri yalnızca ilgili sohbetin diğer katılımcısı tarafından görüntülenebilir. Şikâyet kayıtlarında ise şikâyetçinin kimliği ve açıklaması şikâyet edilen kullanıcıyla paylaşılmaz.

### Teknik Altyapı ve Yurt Dışı Hizmet Sağlayıcıları
- **Veritabanı (Neon PostgreSQL — Databricks, Inc.):** Üretim veritabanı **AWS Europe Central 1 (Frankfurt, Almanya)** bölgesinde barındırılmaktadır *(sözleşme tarafı ABD merkezli Databricks, Inc. olup alt işleyenler devreye girebilir)*.
- **API Barındırma ve Dosya Depolama (Microsoft Azure — Microsoft Ireland Operations Limited):** Üretim API sunucusu (`Azure Container Apps`) ve herkese kapalı özel erişimli bulut depolama alanı (`Azure Blob Storage`), **Microsoft Azure France Central (Fransa)** bölgesinde çalışmaktadır; sohbet mesajı ekleri yalnızca ilgili sohbetin doğrulanmış katılımcılarına sunulur *(destek/bakım erişimi küresel Microsoft merkezlerinden yapılabilir)*.
- **E-posta İletimi (Brevo SMTP — Sendinblue SAS):** Hesap doğrulama ve şifre sıfırlama OTP e-postaları Fransa merkezli **Sendinblue SAS (Brevo)** üzerinden (AB sunucuları: OVH Fransa/Almanya, GCP Belçika) iletilmektedir; bu işlem sırasında alıcı adı, alıcı e-posta adresi, konu ve 6 haneli OTP kodu aktarılır.
- **Push Bildirim Altyapısı (Expo Push — 650 Industries, Inc.; Apple APNs; Google FCM):** Anlık bildirimler ABD merkezli **650 Industries, Inc. (Expo Push Service, `https://exp.host`)** üzerinden iOS cihazlar için **Apple APNs** (`Apple Distribution International Ltd. / Apple Inc.`) ve Android cihazlar için **Google FCM** (`Google Ireland Limited / Google LLC`) servislerine yönlendirilir. Harici push iletiminde veri minimizasyonu uygulanır: gönderen adı, ilan başlığı veya mesaj içeriği gönderilmez; yalnızca push token, genel/anonim bildirim başlık-gövdesi ve uygulama içi yönlendirme (deep-link) kimlikleri iletilir.
- **İstemci Tarafı Saklama:** Erişim ve yenileme jetonları ile iOS kurulum kimliği mobil cihazda güvenli şifreli alanda (iOS Keychain / Android Keystore) saklanır; web sürümünde ise yalnızca geçici bellek içinde tutulur.

**Yurt Dışına Aktarım Durumu:** Yukarıdaki yurt dışı sağlayıcılarla KVKK m. 9/4 kapsamında Standart Sözleşme imzalanması ve Kişisel Verileri Koruma Kurumu'na 5 iş günü içinde bildirim yapılması süreci bu belge tarihi itibarıyla henüz tamamlanmamıştır (ayrıntılar için bkz. [KVKK Aydınlatma Metni](./KVKK-AYDINLATMA-METNI.md) Bölüm 4).

---

## 6. Loglama, Veri Saklama, Yedekleme ve Hesap Silme

- **Loglama Politikası:** Sunucu uygulama loglarında `UserId`, istek yolu, HTTP metodu, `TraceId`, hata detayları, e-posta konusu, alıcı alan adı ve hata durumlarında işlem/kuyruk kimlikleri bulunabilir; **OTP kodları, parolalar, doğum tarihi, tam e-posta adresleri ve e-posta gövdeleri üretim loglarına yazılmaz.** İstemci tarafında üretim derlemesinde kişisel veri loglanmaz. Azure ve Neon altyapı loglarının saklama süreleri sağlayıcı panel ayarlarına bağlıdır.
- **Aktif Otomatik Temizlikler:**
  - OTP kodları **15 dakika**, yenileme jetonları **en fazla 14 gün** geçerlidir; süresi dolmuş, kullanılmış veya iptal edilmiş OTP kayıtları (`requested_by_ip` dahil) ve yenileme jetonları (`created_by_ip` dahil) 30 dakikada bir çalışan otomatik temizlik servisiyle kalıcı olarak silinir.
  - Tamamlanmış bildirim gönderim/dağıtım kuyruğu ve tamamlanmış fiziksel medya silme kuyruğu kayıtları **14 gün** sonunda otomatik temizlenir *(başarısız medya silme kayıtları takip için korunur)*.
  - Hız sınırlama için IP adresleri uygulama belleğinde **1, 5 ve 15 dakikalık** pencerelerde geçici kullanılır.
- **Altyapısı Hazır Ancak Üretimde Kapalı Olan Temizlikler:** İki taraflı silinen sohbetler ve ekleri (`30 gün`), pasif push tokenlar (`30 gün`) ve eski okunmuş bildirimler (`90 gün`) için temizlik mekanizması kodda hazırlanmıştır; ancak üretimde **`DryRun` modunda ve kapalı** tutulmaktadır. Bu nedenle bu kategoriler için henüz fiilî otomatik silme gerçekleşmemektedir.
- **Otomatik Silme Süresi Bulunmayan Kayıtlar:** Aktif/pasifleştirilmiş kullanıcı kayıtları, arşivlenen ilanlar, tek taraflı silinmemiş sohbet/mesaj ve ekleri, şikâyet kayıtları, ödünç işlem kayıtları ve Kullanım Koşulları kabul kayıtları için şu aşamada otomatik süre bazlı silme uygulanmamaktadır.
- **Teknik Kurtarma ve Yedekleme Sınırı:**
  - **Neon PostgreSQL (Frankfurt):** **6 saatlik** PITR penceresi ve **10 Aralık 2026** tarihli, süresiz saklanan bir adet manuel snapshot vardır; otomatik snapshot takvimi yoktur.
  - **Azure Blob Storage (France Central):** **LRS** (yerel yedekli depolama) ve **7 günlük** Blob/Container Soft Delete etkindir; Versioning, PITR, Azure Backup ve coğrafi yedekleme yoktur. Soft Delete bağımsız bir yedekleme değildir; veri kaybı durumunda kesin kurtarma garantisi verilmez.
- **Hesap Silme (`Hesabımı Sil`):**
  - Kullanıcı kaydınız fiziksel olarak silinmez; sentetik e-posta (`deleted-{userId}@deleted.vefalas.local`) ve `"Silinmiş Kullanıcı"` adıyla pasifleştirilir, **doğum tarihiniz (`birth_date`), parola özetiniz ve profil bilgileriniz temizlenir**, artık erişemez ve mesaj gönderemezsiniz.
  - Avatar ve ilan görselleriniz veritabanından ve aktif depolamadan silinir *(7 günlük Soft Delete sonrası kalıcı olarak yok edilir)*. Favoriler, engelleme kayıtları, push tokenlar, bildirim tercihleri, kullanıcı bildirimleri, bekleyen push kuyruğu kayıtları, yenileme jetonları ve OTP kayıtları kalıcı olarak silinir.
  - İlan metinleri arşivlenir. Sohbetler yalnızca sizin tarafınızdan gizlenir; **karşı tarafın sohbet geçmişi ve mesaj ekleri otomatik olarak silinmez** (`"Silinmiş Kullanıcı"` görünür). Bekleyen ödünç talepleri iptal edilir; geçmiş ödünç işlem, şikâyet ve Kullanım Koşulları kabul kayıtları korunur.
  - **Neon Snapshot Notu:** Neon üzerindeki 10 Aralık 2026 tarihli manuel snapshot'ta yer alan veriler hesap silme işlemi sonrasında snapshot içinden otomatik olarak silinmez.

---

## 7. Başvuru, Silme ve Şikâyet Haklarınız

KVKK m. 7 ve m. 11 kapsamındaki taleplerinizi hesabınızda kayıtlı üniversite e-postanız üzerinden **`vefalas.app@gmail.com`** adresine iletebilirsiniz. Başvurunuz **en geç 30 gün içinde ücretsiz olarak** (maliyet gerektiren hâllerde Kurul tarifesi saklı kalmak üzere) sonuçlandırılır. Başvurunun reddedilmesi, yetersiz bulunması veya süresinde cevap verilmemesi hâlinde cevabı öğrendiğiniz tarihten itibaren **30 gün** ve her hâlde başvuru tarihinden itibaren **60 gün** içinde **Kişisel Verileri Koruma Kurulu'na** şikâyette bulunabilirsiniz. Başvuru usulü ve zorunlu bilgiler için [KVKK Aydınlatma Metni](./KVKK-AYDINLATMA-METNI.md) Bölüm 7'ye bakınız.
