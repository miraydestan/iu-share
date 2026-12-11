# VEFALAŞ GİZLİLİK POLİTİKASI

**Son Güncelleme / Yürürlük Tarihi:** [YAYIN ÖNCESİ DOĞRULANACAK]

Bu Gizlilik Politikası, **Miray Destan Yiğit** tarafından sunulan **Vefalaş** mobil ve web uygulamasını kullanırken hangi verilerin işlendiğini, nerede ve nasıl saklandığını, hangi teknik servislerle paylaşıldığını ve verileriniz üzerindeki haklarınızı şeffaf biçimde açıklar. KVKK kapsamındaki yasal bilgilendirmeler için ayrıca [KVKK Aydınlatma Metni](./KVKK-AYDINLATMA-METNI.md) incelenmelidir.

- **Veri Sorumlusu:** Miray Destan Yiğit
- **Veri Sorumlusu İletişim E-posta Adresi:** `vefalas.app@gmail.com`
- **Resmî Yazılı Başvuru / KEP Kanalı:** [YAYIN ÖNCESİ DOĞRULANACAK]

---

## 1. Topladığımız Veriler

Vefalaş'a yalnızca `@ogr.iu.edu.tr` ve `@istanbul.edu.tr` uzantılı İstanbul Üniversitesi e-posta adresleriyle kayıt olunabilir.

### Sizin Sağladığınız Veriler
- **Hesap ve Profil Bilgileri:** Ad-soyad, İstanbul Üniversitesi e-posta adresi, parola (güvenli tek yönlü özetleme ile saklanır), isteğe bağlı fakülte, bölüm, sınıf bilgisi ve profil fotoğrafı (avatar).
- **İlan Bilgileri:** Başlık, açıklama, kategori, ürün durumu, satış/kiralama fiyatı ve süresi, manuel olarak seçtiğiniz veya yazdığınız kampüs/teslimat konumu metni (ör. Beyazıt, Avcılar, Vezneciler, Cerrahpaşa) ve ilan fotoğrafları (en fazla 8 adet JPG/PNG/WebP).
- **Sohbet Mesajları ve Mesaj Ekleri:** Diğer kullanıcılarla yaptığınız sohbet mesajları (metin içerikleri) ile sohbet içi görsel ekleri (en fazla 4 adet JPG/PNG/WebP; dosya adı, türü ve boyutu). Mesaj içerikleri ile mesaj ekleri ayrı veri kategorileri olarak değerlendirilir.
- **Ödünç İşlem ve Favori Bilgileri:** Favori ilanlarınız ile ödünç alma/kiralama taleplerine ve teslim/iade süreçlerine ilişkin tarih, süre, teslim yeri ve notlar.
- **Engelleme ve Şikâyet Bilgileri:** Uygulama içinde engellediğiniz kullanıcı ilişkileri; bir kullanıcıyı veya ilanı şikâyet ettiğinizde seçtiğiniz şikâyet nedeni ve isteğe bağlı açıklama metniniz.

### Otomatik Olarak İşlenen Veriler
- **Kullanım Koşulları Kabul Kayıtları:** Kayıt sırasında onayladığınız Kullanım Koşulları sürümü ve kabul tarihi/saati.
- **Oturum, Güvenlik ve IP Bilgileri:**
  - **Veritabanında tutulan IP kayıtları:** Oturum açma ve yenileme sırasında yenileme jetonu kaydına (`created_by_ip`), şifre sıfırlama talebinde ise şifre sıfırlama token kaydına (`requested_by_ip`) istemci IP adresi kaydedilir.
  - **Bellekte geçici IP kullanımı (Rate Limiting):** İstek hız sınırlama koruması için IP adresleri uygulama belleğinde **1, 5 ve 15 dakikalık** pencereler boyunca geçici olarak kullanılır *(bu süreler genel bir IP saklama süresi değildir)*.
  - **Diğer güvenlik verileri:** Özetlenmiş yenileme jetonları, cihaz adı etiketi ve e-posta doğrulama/şifre sıfırlama OTP kodlarının özetlenmiş kayıtları. *(Uygulama `User-Agent` bilgisini toplamaz.)*
- **Anlık Bildirim (Push Notification) ve Uygulama İçi Bildirim Bilgileri:** Uygulama içi bildirim kayıtları, push bildirim jetonu, işletim sistemi platformu, cihaz tanımlayıcısı (iOS'te uygulama kurulumuna özel güvenli cihaz kimliği; Android'de cihaz/derleme tanımlayıcısı), cihaz adı/modeli, uygulama sürümü, bildirim tercihleriniz ve teslimat/kuyruk kayıtları.

---

## 2. Toplamadığımız Veriler

Vefalaş aşağıdaki verileri **toplamaz ve işlemez:**
- **GPS / Cihaz Konumu:** Uygulama arka planda veya ön planda GPS konumu istemez ve toplamaz. Yalnızca kullanıcının elle girdiği/seçtiği metin tabanlı konum bilgisi kullanılır.
- **Telefon Numarası ve Biyografi:** Kayıt ve profil ekranlarında telefon numarası veya biyografi alanı yoktur.
- **Ödeme ve Kart Bilgileri:** Uygulama içi ödeme altyapısı bulunmamaktadır; kredi kartı, banka hesabı veya fatura bilgisi toplanmaz.
- **Reklam Takibi, Analitik ve Çerezler:** Reklam takip kimliği (IDFA/ATT), üçüncü taraf analitik SDK'sı, çökme raporlama SDK'sı veya kimlik doğrulama çerezi kullanılmaz.
- **Kamera, Mikrofon ve Yüz Tanıma (Face ID):** Uygulama yalnızca kullanıcının seçtiği görseller için cihazın fotoğraf arşivine erişir; kamera, mikrofon ve Face ID izni talep edilmez.

---

## 3. Fotoğraflar ve EXIF Meta Verileri

Profil avatarı, ilan fotoğrafı ve sohbet eki olarak yüklediğiniz görseller uygulamadan sunucuya gönderilmeden önce özel bir EXIF temizleme işleminden geçirilmez. Sunucu tarafında yalnızca boyut (en fazla 5 MB), uzantı, dosya türü ve dosya imzası (JPG, PNG, WebP) doğrulanır; **backend görselleri yeniden kodlamaz, boyutlandırmaz ve gelen dosyaları depolamaya aktarırken EXIF meta verilerini temizlemez.**

Mobil işletim sistemlerinin galeri seçiminde meta verileri değiştirip değiştirmediği cihaz ve işletim sistemine bağlıdır; bu konuda kesin bir güvence verilemez. **Fotoğrafın içinde gömülü GPS koordinatları bulunuyorsa bunlar dosyada korunabilir ve görsele erişen kişiler tarafından elde edilebilir.** Konum veya cihaz bilgisi paylaşmak istemiyorsanız görselleri yüklemeden önce cihazınızdan meta verilerini temizlemeniz önerilir.

---

## 4. Verilerin Saklandığı Altyapı ve Üçüncü Taraf Servisler

- **Veritabanı (Neon PostgreSQL):** Üretim veritabanı **AWS Europe Central 1 (Frankfurt, Almanya)** bölgesinde barındırılan bulut tabanlı PostgreSQL (Neon) altyapısında tutulmaktadır. *(Veri işleme sözleşmesi, altyapı loglarının saklama süresi ve KVKK m. 9 kapsamındaki aktarım güvenceleri: **[YAYIN ÖNCESİ DOĞRULANACAK]**.)*
- **API Barındırma ve Dosya Depolama (Microsoft Azure):** Üretim API sunucusu (`Azure Container Apps`) ve yüklenen görsellerin saklandığı herkese kapalı özel erişimli bulut depolama alanı (`Azure Blob Storage`), **Microsoft Azure France Central (Fransa)** bölgesinde çalışmaktadır; sohbet mesajı ekleri yalnızca ilgili sohbetin doğrulanmış katılımcılarına sunulur. *(Azure Container Apps / Log Analytics log saklama süresi ve KVKK m. 9 kapsamındaki aktarım güvenceleri: **[YAYIN ÖNCESİ DOĞRULANACAK]**.)*
- **Push Bildirim Altyapısı:** Anlık bildirimler **Expo Push Service (`https://exp.host`)** üzerinden iOS cihazlar için **Apple APNs** ve Android cihazlar için **Google FCM** servislerine yönlendirilir. Bu akışta yalnızca bildirim jetonu, bildirim başlığı, bildirim metni ve ilgili bildirim/referans kimlikleri iletilir.
- **E-posta İletimi (SMTP):** Üretim ortamında hesap doğrulama ve şifre sıfırlama kodlarının `MailKit` ile SMTP protokolü üzerinden gönderilmesi zorunludur; bu işlem sırasında alıcı adı, alıcı e-posta adresi, konu ve tek kullanımlık doğrulama kodu (OTP) e-posta sağlayıcısına iletilir. *(Üretim ortamında fiilen kullanılan SMTP sunucusu, sunucu lokasyonu ve sağlayıcı panelindeki gönderim log/önizleme ayarları bu teknik incelemede doğrulanamamıştır: **[YAYIN ÖNCESİ DOĞRULANACAK]**.)*
- **İstemci Tarafı Saklama:** Erişim ve yenileme jetonları ile iOS kurulum kimliği mobil cihazda güvenli şifreli alanda (iOS Keychain / Android Keystore) saklanır; web sürümünde ise yalnızca geçici bellek içinde tutulur.

Yurt dışındaki bulut ve bildirim sağlayıcılarına yapılan aktarımlar bakımından KVKK m. 9 kapsamındaki yeterlilik kararı, uygun güvenceler ve istisnai aktarım yolları değerlendirmesi için bkz. [KVKK Aydınlatma Metni](./KVKK-AYDINLATMA-METNI.md) Bölüm 4 (**[YAYIN ÖNCESİ DOĞRULANACAK]**).

---

## 5. Loglama Politikası

Sunucu uygulama loglarında **kullanıcı ID'si, istek yolu, HTTP metodu, izleme kimliği (`TraceId`), hata detayları, e-posta konusu, alıcı alan adı ve hata durumlarında bazı depolama anahtarları** bulunabilir; **OTP kodları, parolalar ve e-posta gövdeleri normal üretim loglarına yazılmaz.** İstemci tarafında ise yalnızca geliştirme modunda teknik yeniden deneme uyarıları konsola yazılır; üretim derlemesinde kişisel veri loglanmaz. *(Azure Container Apps / Log Analytics ve Neon altyapı loglarının saklama süreleri henüz doğrulanmamıştır: **[YAYIN ÖNCESİ DOĞRULANACAK]**.)*

---

## 6. Veri Saklama Süreleri, Yedekleme ve Hesap Silme Davranışı

- **Geçerlilik Süreleri ve Otomatik Temizlik:**
  - OTP kodları **15 dakika**, yenileme jetonları **en fazla 14 gün** geçerlidir. Süresi dolmuş, kullanılmış veya iptal edilmiş OTP kayıtları (`requested_by_ip` dahil) ile süresi dolmuş/iptal edilmiş yenileme jetonları (`created_by_ip` dahil), arka planda çalışan otomatik temizlik mekanizmasıyla periyodik olarak kalıcı biçimde silinir; geçerli/aktif kayıtlar korunur.
  - Hız sınırlama (rate limiting) için IP adresleri uygulama belleğinde **1, 5 ve 15 dakikalık** pencereler boyunca geçici olarak kullanılır *(genel IP saklama süresi değildir)*.
  - Tamamlanmış bildirim gönderim kuyruğu ve tamamlanmış fiziksel medya silme kuyruğu kayıtları için **14 günlük** operasyonel teknik temizlik penceresi uygulanır *(bu süre hukuki veri saklama süresi değildir; başarısız/bekleyen medya silme kayıtları takip için korunur)*.
  - Aktif kullanıcı hesapları, ilanlar, sohbetler, **mesaj içerikleri**, **mesaj ekleri**, **şikâyet kayıtları**, **ödünç alma talepleri/işlemleri** ve **Kullanım Koşulları kabul kayıtları** için kodda sabit bir otomatik silme süresi tanımlı değildir; amaçla sınırlı saklama ve imha süreleri **[HUKUKİ DEĞERLENDİRME GEREKLİ]** kapsamındadır (**[YAYIN ÖNCESİ DOĞRULANACAK]**).
- **Teknik Kurtarma Mekanizmaları ve Yedekleme Sınırı:**
  - **Neon PostgreSQL (AWS Europe Central 1, Frankfurt, Almanya):** **6 saatlik** Point-in-Time Recovery (PITR) penceresi vardır; ayrıca **10 Aralık 2026** tarihli, süresiz saklanan bir adet manuel snapshot bulunmaktadır. **Otomatik snapshot takvimi bulunmamaktadır.**
  - **Azure Blob Storage (France Central, Fransa):** **LRS** (yerel yedekli depolama) kullanılır ve **Blob Soft Delete** ile **Container Soft Delete** geçici silme koruması **7 gün** olarak etkindir. **Azure Blob Versioning, Point-in-Time Restore ve Azure Backup etkin değildir; bağımsız coğrafi yedek bulunmamaktadır.**
  - **Taahhüt Sınırı:** Soft Delete özelliği bağımsız bir yedekleme değildir. Vefalaş günlük, haftalık veya aylık düzenli otomatik yedekleme yapıldığına dair bir taahhüt vermez ve veri kaybı durumunda her verinin mutlaka kurtarılabileceğini garanti etmez.
- **Hesap Silme (`Hesabımı Sil`):** Profil ekranındaki onay adımlarının ardından hesabınızı sildiğinizde:
  - Kullanıcı kaydınız gerçek anlamda fiziksel olarak silinmez; **sentetik e-posta adresi ve `"Silinmiş Kullanıcı"` adıyla pasifleştirilir**, parola özeti, akademik profil alanları ve avatar bilgisi temizlenir. Silinen kullanıcı artık hesabına erişemez ve yeni mesaj gönderemez. Kullanıcı kimliği ve diğer kayıtlarla ilişkilendirilebilirlik devam edebileceğinden bu işlem teknik olarak tam anonimleştirme değildir.
  - Kullanıcının avatarı ve ilan görselleri için veritabanı referansları temizlenir ve dosyalar silme kuyruğuna alınarak depolama alanından silinir; **Azure Blob Storage'daki 7 günlük Soft Delete nedeniyle silinen dosyalar bu süre boyunca geçici olarak kurtarılabilir durumda kalabilir**, ardından kalıcı olarak yok edilir.
  - Favorileriniz, kullanıcı engelleme kayıtlarınız, push bildirim jetonlarınız, bildirim tercihleriniz, kullanıcı bildirimleriniz, bekleyen bildirim gönderim kuyruğu kayıtlarınız, yenileme jetonlarınız ve OTP kayıtlarınız (bağlı IP kayıtları dahil) **kalıcı olarak silinir**.
  - İlanlarınız arşivlenir ve yayından kaldırılır.
  - Hesap silindiğinde **sohbetler diğer katılımcı için korunur** (sohbet ekranında gönderen adı `"Silinmiş Kullanıcı"` olarak gösterilir); **mesaj içerikleri ve mesaj ekleri hesap silme işlemiyle otomatik olarak silinmez ve mesaj ekleri diğer katılımcının erişimi için korunabilir.** Mesaj içerikleri ile mesaj ekleri ayrı veri kategorileri olarak değerlendirilir; saklama amacı ve hukuki işleme şartı ortadan kalktığında silinmesi, yok edilmesi veya uygun şekilde anonim hale getirilmesi esası uygulanır.
  - Bekleyen ödünç talepleri iptal edilir; ancak **bazı işlem (geçmiş ödünç talepleri/işlemleri), şikâyet, Kullanım Koşulları kabulü ve ilişki kayıtları veritabanında kalır.**
  - **Neon Snapshot Notu:** **Neon üzerindeki 10 Aralık 2026 tarihli manuel snapshot'ta bulunan veriler, uygulamada hesap silindikten sonra snapshot içinden otomatik olarak silinmez.** Snapshot'ın saklama ve silinme süresi doğrulanmadığından kesin süre veya tam silinme garantisi verilmemektedir (**[YAYIN ÖNCESİ DOĞRULANACAK]** / **[HUKUKİ DEĞERLENDİRME GEREKLİ]**).
  - Kişisel verilerin silinmesi, anonimleştirilmesi ve yasal saklama yükümlülükleri birbirinden ayrı değerlendirilir; korunan kayıtların veri minimizasyonu, erişim sınırları ve azami saklama süreleri **[HUKUKİ DEĞERLENDİRME GEREKLİ]** kapsamındadır (**[YAYIN ÖNCESİ DOĞRULANACAK]**).

---

## 7. Yaş Sınırı ve Küçük Kullanıcılar

Vefalaş uygulamasında sabit bir yaş sınırı veya yaş doğrulaması uygulanmamaktadır; üyelik yalnızca geçerli İstanbul Üniversitesi e-posta adresi ile sınırlandırılmıştır. 18 yaşından küçük üniversite öğrencilerinin uygulama üzerindeki işlemlerinin hukuki geçerliliği ve işlem ehliyeti sınırları, yürürlükteki mevzuat çerçevesinde **[HUKUKİ DEĞERLENDİRME GEREKLİ]** kapsamındadır (**[YAYIN ÖNCESİ DOĞRULANACAK]**).

---

## 8. Haklarınız ve İletişim

Kişisel verilerinize ilişkin bilgi alma, düzeltme, silme ve KVKK m. 11 kapsamındaki talepleriniz için veri sorumlusunun **`vefalas.app@gmail.com`** iletişim adresine (hesabınızda kayıtlı üniversite e-postanız üzerinden) veya Tebliğ'de öngörülen diğer geçerli kanallar aracılığıyla başvurabilirsiniz. Başvuruda bulunması gereken zorunlu bilgiler için [KVKK Aydınlatma Metni](./KVKK-AYDINLATMA-METNI.md) Bölüm 7'ye bakınız.
