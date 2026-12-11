# VEFALAŞ KİŞİSEL VERİLERİN KORUNMASI KANUNU (KVKK) AYDINLATMA METNİ

**Son Güncelleme Tarihi:** 11 Aralık 2026

Bu Aydınlatma Metni, 6698 sayılı Kişisel Verilerin Korunması Kanunu (**"KVKK"**) m. 10 ve Aydınlatma Yükümlülüğünün Yerine Getirilmesinde Uyulacak Usul ve Esaslar Hakkında Tebliğ uyarınca, **Vefalaş** mobil ve web uygulaması kapsamında işlenen kişisel verilerinize ilişkin olarak **bilgilendirme amacıyla** hazırlanmıştır. Bu metin bir açık rıza beyanı veya hizmet sözleşmesi onay metni değildir.

---

## 1. Veri Sorumlusunun Kimliği

- **Veri Sorumlusu:** Miray Destan Yiğit *(uygulamayı şahıs olarak yürüten gerçek kişi; ayrı bir şirket, dernek veya tüzel kişilik bulunmamaktadır)*
- **Uygulama:** Vefalaş
- **Başvuru ve İletişim E-posta Adresi:** `vefalas.app@gmail.com`
- **Yazılı Tebligat / KEP Adresi:** Bu metnin güncellendiği tarih itibarıyla kamuya açık ayrı bir yazılı tebligat adresi veya KEP adresi tanımlanmamıştır *(kişisel ikametgâh adresi güvenlik amacıyla kamuya açık olarak yayımlanmamaktadır)*.

---

## 2. Üyelik Kapsamı ve İşlenen Kişisel Veri Kategorileri

Vefalaş uygulamasına üyelik yalnızca **18 yaşını doldurmuş** ve geçerli İstanbul Üniversitesi kurumsal e-posta adresine (`@ogr.iu.edu.tr` veya `@istanbul.edu.tr`) sahip gerçek kişilerle sınırlandırılmıştır. İlk sürümde veli/vasi onayı sistemi bulunmamaktadır.

Uygulama kapsamında **telefon numarası, biyografi bilgisi, GPS/cihaz konum verisi, ödeme/kart bilgisi, reklam takip kimliği ve üçüncü taraf analitik/çerez verisi toplanmamaktadır.**

İşlenen kişisel veri kategorileri şunlardır:

1. **Kimlik ve Akademik Profil Verileri:** Ad-soyad, üniversite bilgisi (varsayılan: İstanbul Üniversitesi), isteğe bağlı olarak fakülte, bölüm, sınıf ve profil fotoğrafı (avatar).
2. **Doğum Tarihi Verisi:** Kayıt sırasında kullanıcının beyan ettiği doğum tarihi (`GG.AA.YYYY` formatında girilir, sunucuda `YYYY-AA-GG` tarih olarak işlenir). *Sistem resmî kimlik veya devlet sistemi (MERNİS/e-Devlet vb.) üzerinden yaş doğrulaması yapmaz; yalnızca kullanıcının beyan ettiği doğum tarihine göre gün, ay ve yıl birlikte değerlendirilerek 18 yaş kontrolü yapılır. Doğum tarihi profilde veya diğer kullanıcılara gösterilmez ve uygulama loglarına yazılmaz.*
3. **İletişim Verileri:** İstanbul Üniversitesi e-posta adresi (`@ogr.iu.edu.tr` veya `@istanbul.edu.tr`).
4. **Hesap Güvenliği ve Doğrulama Verileri:** Tek yönlü güvenli özetleme (hash) ile saklanan parola bilgisi, tek kullanımlık e-posta doğrulama ve şifre sıfırlama kodlarının (OTP) özetlenmiş kayıtları, e-posta/öğrenci doğrulama durumu, hatalı giriş sayacı ve hesap kilitleme zaman damgaları.
5. **Sözleşme Onay Verileri (Kullanım Koşulları Kabul Kayıtları):** Kayıt sırasında kullanıcının kabul ettiği Kullanım Koşulları sürümü (`1.0`) ve kabul zaman damgası.
6. **Oturum ve Ağ Güvenliği Verileri (IP Adresleri Dahil):**
   - **Veritabanında tutulan IP kayıtları:** Oturum açma ve token yenileme sırasında yenileme jetonu kaydına eklenen istemci IP adresi (`created_by_ip`) ile şifre sıfırlama talebi sırasında şifre sıfırlama token kaydına eklenen istemci IP adresi (`requested_by_ip`).
   - **Bellekte geçici olarak kullanılan IP adresleri:** İstek hız sınırlama (rate limiting) koruması için uygulama belleğinde 1, 5 veya 15 dakikalık pencereler boyunca geçici olarak tutulan IP adresleri *(kalıcı veritabanına yazılmaz)*.
   - **Diğer oturum bilgileri:** Özetlenmiş yenileme jetonu ve cihaz adı etiketi. *(Uygulama tarayıcı/cihaz `User-Agent` bilgisini toplamaz.)*
7. **İlan, Konum Metni ve Görsel Verileri:** İlan başlığı, açıklaması, kategorisi, ürün durumu, satış/kiralama fiyatı ve süresi, kullanıcının manuel olarak seçtiği veya yazdığı kampüs/teslimat konumu metni (ör. Beyazıt, Avcılar, Vezneciler, Cerrahpaşa), ilan fotoğrafları (ilan başına en fazla 8 adet JPG/PNG/WebP) ve favori ilan kayıtları.
   - **EXIF / GPS Meta Verisi Temizliği:** Yüklenen profil avatarı, ilan fotoğrafı ve sohbet eki görsellerindeki EXIF, GPS koordinatları, cihaz/çekim bilgileri, yorum ve XMP meta verileri **sunucu tarafından depolamaya kaydedilmeden önce otomatik olarak temizlenmektedir.**
8. **Sohbetler ve Mesaj İçerikleri:** Sohbet katılımcı bilgileri, mesaj metinleri (en fazla 2000 karakter), yanıt referansları ile iletildi/okundu zaman damgaları.
9. **Mesaj Ekleri:** Sohbet içi görsel ekleri (mesaj başına en fazla 4 adet JPG/PNG/WebP; orijinal dosya adı, depolama anahtarı, dosya türü ve dosya boyutu). *(Mesaj içerikleri ile mesaj ekleri, işleme amacı, hukuki dayanak ve saklama/imha süreçleri bakımından ayrı veri kategorileri olarak değerlendirilir.)*
10. **Ödünç Alma / Kiralama İşlem Verileri:** Ödünç talep eden ve veren kullanıcı bilgileri, talep edilen tarih ve süre bilgisi, talep mesajı, yanıt notu, kararlaştırılan ücret, metin tabanlı teslim yeri, son teslim tarihi, teslim/teslim alma/iade zaman damgaları ve işlem notları.
11. **Kullanıcı Engelleme ve Şikâyet Kayıtları:** Kullanıcının engellediği veya kendisini engelleyen kullanıcı ilişkileri; kullanıcı veya ilan hakkında oluşturulan şikâyetlerde şikâyet eden kullanıcı kimliği, hedef türü (kullanıcı veya ilan), hedef kimliği, şikâyet nedeni, isteğe bağlı açıklama metni, inceleme durumu ve varsa yetkili inceleme notu/zaman damgası. *(Şikâyet eden kullanıcının kimliği ve şikâyet açıklaması şikâyet edilen kullanıcıya gösterilmez; yalnızca yetkili inceleme kapsamında işlenir.)*
12. **Bildirim ve Cihaz Verileri:** Uygulama içi bildirim kayıtları, anlık bildirim jetonu (push token), işletim sistemi platformu, cihaz tanımlayıcısı (iOS'te uygulama kurulumuna özel güvenli cihaz kimliği; Android'de cihaz/derleme tanımlayıcısı), cihaz adı/modeli, uygulama sürümü, bildirim tercihleri ve bildirim teslimat/kuyruk kayıtları.

---

## 3. Kişisel Verilerin İşlenme Amaçları ve KVKK m. 5 Kapsamındaki Hukuki Sebepler

Kişisel verileriniz KVKK m. 4'teki temel ilkelere uygun olarak aşağıda belirtilen amaçlar ve KVKK m. 5/2 kapsamındaki hukuki sebeplerle işlenir:

- **Kimlik ve İletişim Verileri (Ad-Soyad, İÜ E-posta):**
  - *İşleme Amacı:* Üyelik kaydının oluşturulması, İstanbul Üniversitesi mensubiyetinin alan adı ile doğrulanması ve temel hesap iletişimi.
  - *Hukuki Sebep:* **KVKK m. 5/2-c** *(bir sözleşmenin kurulması veya ifasıyla doğrudan doğruya ilgili olması)*.
- **Doğum Tarihi Verisi:**
  - *İşleme Amacı:* İlk sürümde yalnızca 18 yaşını doldurmuş kişilerin üye olabilmesi şartının sunucu tarafında gün, ay ve yıl bazında hesaplanarak doğrulanması.
  - *Hukuki Sebep:* **KVKK m. 5/2-c** *(üyelik sözleşmesinin kurulması ve geçerli üyelik şartının sağlanması)* ve **KVKK m. 5/2-f** *(platformun hukuki işlem güvenliğini sağlama meşru menfaati)*.
- **İsteğe Bağlı Akademik Profil ve Avatar (Fakülte, Bölüm, Sınıf, Avatar):**
  - *İşleme Amacı:* Kullanıcı profilinin diğer kayıtlı kampüs kullanıcılarına gösterilmesi ve ilan sahibinin tanınması.
  - *Hukuki Sebep:* **KVKK m. 5/2-c** *(platform kullanım ilişkisinin ifası)*; kullanıcının kendi isteğiyle doldurduğu profil alanlarını diğer üyelere görünür kılması bakımından ilgili olduğu ölçüde **KVKK m. 5/2-d** *(ilgili kişinin kendisi tarafından alenileştirilmiş olması)*.
- **Kullanım Koşulları Kabul Kayıtları:**
  - *İşleme Amacı:* Kullanıcının hangi sözleşme sürümünü ne zaman kabul ettiğinin kayıt altına alınması ve olası uyuşmazlıklarda ispat sağlanması.
  - *Hukuki Sebep:* **KVKK m. 5/2-c** *(sözleşmenin kurulması)* ve **KVKK m. 5/2-e** *(bir hakkın tesisi, kullanılması veya korunması için veri işlemenin zorunlu olması)*.
- **Parola Özeti ve OTP Kayıtları:**
  - *İşleme Amacı:* Kimlik doğrulama, e-posta doğrulama ve parola sıfırlama işlemlerinin güvenli şekilde yürütülmesi.
  - *Hukuki Sebep:* **KVKK m. 5/2-c** *(hesap doğrulama ve giriş akışının ifası)* ve **KVKK m. 5/2-f** *(veri sorumlusunun sistem güvenliğini sağlama meşru menfaati)*.
- **Hatalı Giriş Sayacı, Kilitlenme, Oturum ve Güvenlik IP Verileri (`created_by_ip`, `requested_by_ip`, geçici rate limiting IP'leri):**
  - *İşleme Amacı:* Oturum sürekliliği, kaba kuvvet saldırılarının ve yetkisiz erişimlerin önlenmesi, hız sınırlama ile şüpheli işlemlerin tespiti.
  - *Hukuki Sebep:* **KVKK m. 5/2-f** *(sistem ve işlem güvenliğini sağlama meşru menfaati)*; olası hukuki ihlallerde delil teşkil etmesi hâlinde **KVKK m. 5/2-e**.
- **İlan, Konum Metni, Favori, Sohbet, Mesaj İçerikleri, Mesaj Ekleri ve Ödünç İşlem Verileri:**
  - *İşleme Amacı:* İlan yayımlanması, görsellerin barındırılması (EXIF/GPS temizlenerek), favori listesi tutulması, kullanıcılar arası mesajlaşma ve ödünç/kiralama süreçlerinin yürütülmesi.
  - *Hukuki Sebep:* **KVKK m. 5/2-c** *(platform hizmetlerinin sunulması kapsamında sözleşmenin ifası)*.
- **Kullanıcı Engelleme ve Şikâyet Kayıtları:**
  - *İşleme Amacı:* İstenmeyen iletişimin engellenmesi, platform güvenliğinin sağlanması ve kötüye kullanım bildirimlerinin yetkili inceleme kapsamında değerlendirilmesi.
  - *Hukuki Sebep:* **KVKK m. 5/2-f** *(platform ve kullanıcı güvenliğini sağlama meşru menfaati)* ve olası ihlallerde **KVKK m. 5/2-e** *(bir hakkın tesisi, kullanılması veya korunması)*.
- **Bildirim, Push Token ve Tercih Verileri:**
  - *İşleme Amacı:* Kullanıcının talep ettiği mesaj/ödünç/ilan bildirimlerinin iletilmesi, bildirim tercihlerinin uygulanması ve teslimat hatalarının takibi.
  - *Hukuki Sebep:* İşletim sistemi bildirim izni tek başına KVKK işleme şartı değildir. Temel iletişim ve işlem bildirimleri **KVKK m. 5/2-c** *(sözleşmenin ifası)*, teslimat ve hata takibi **KVKK m. 5/2-f** *(altyapı sürekliliği meşru menfaati)* kapsamında işlenir.
- **Hesap Silme Sonrası Korunan Mesaj, Ek, Şikâyet, Sözleşme Onayı ve Ödünç İşlem Kayıtları:**
  - *İşleme Amacı:* Karşı tarafın sohbet bütünlüğünün, geçmiş ödünç/kiralama işlem geçmişinin, sözleşme onay ispatının ve kötüye kullanım inceleme kayıtlarının korunması.
  - *Hukuki Sebep:* **KVKK m. 5/2-e** *(bir hakkın tesisi, kullanılması veya korunması)* ve **KVKK m. 5/2-f** *(diğer kullanıcının işlem ve sohbet bütünlüğünü koruma meşru menfaati)*.

---

## 4. Kişisel Verilerin Üçüncü Taraflara ve Yurt Dışına Aktarımı (KVKK m. 8 ve m. 9)

### Yurt İçi Alıcı Grubu: Diğer Kayıtlı Uygulama Kullanıcıları
Platformun doğası gereği, yalnızca doğrulanmış İstanbul Üniversitesi e-posta adresine sahip diğer kayıtlı kullanıcılara şu veriler gösterilir ve aktarılır:
- **Herkese Açık Profil ve İlan Bilgileri:** Ad-soyadınız, üniversite ve isteğe bağlı akademik profil bilgileriniz (fakülte, bölüm, sınıf, profil avatarı) ile yayımladığınız ilanların başlık, açıklama, görseller, manuel konum metni, fiyat ve süre bilgileri; diğer kayıtlı kullanıcıların ilanları inceleyebilmesi ve sizinle iletişime geçebilmesi amacıyla gösterilir. *(Doğum tarihi diğer kullanıcılara kesinlikle gösterilmez.)*
- **Sohbet Mesajları ve Mesaj Ekleri:** Yalnızca ilgili sohbetin diğer katılımcısına, iletişimin yürütülmesi amacıyla aktarılır. *(Şikâyet kayıtlarında şikâyetçinin kimliği ve açıklaması şikâyet edilen kullanıcıya aktarılmaz.)*

### Yurt Dışındaki Teknik Hizmet Sağlayıcıları ve Aktarım Durumu
Uygulamanın teknik altyapısı kapsamında kişisel veriler aşağıdaki yurt dışı hizmet sağlayıcılarına aktarılabilmektedir:

1. **Neon — Databricks, Inc. (Bulut PostgreSQL Veritabanı — `aws-eu-central-1`, Frankfurt, Almanya):**
   - *Aktarılan Veriler:* İlişkisel veritabanında tutulan kullanıcı, doğum tarihi, ilan, mesaj, mesaj eki üst verisi, ödünç işlem, şikâyet, engelleme, sözleşme onayı, bildirim ve oturum verileri.
   - *Amaç, Rol ve İşleme Ülkeleri:* Veritabanı barındırma hizmeti (sözleşme tarafı: **Databricks, Inc.** — ABD; veri işleyen). Veriler Frankfurt (Almanya) bölgesinde depolanır; alt işleyen zincirinde AWS ve platform izleme sağlayıcıları (örn. Grafana Labs — ABD) yer alabilir.
   - *Aktarım Mekanizması:* Sağlayıcı genel DPA/GDPR taahhütleri sunmakla birlikte KVKK m. 9/4 kapsamında imzalanıp Kurum'a bildirilmiş bir Standart Sözleşme henüz bulunmamaktadır.
2. **Microsoft Azure — Microsoft Ireland Operations Limited (`Azure Container Apps` ve `Azure Blob Storage` — `France Central`, Fransa):**
   - *Aktarılan Veriler:* API üzerinden işlenen tüm uygulama istekleri ile EXIF/GPS temizliği sonrası özel erişimli depolamaya kaydedilen profil avatarları, ilan görselleri ve sohbet ekleri.
   - *Amaç, Rol ve İşleme Ülkeleri:* Uygulama sunucusu ve bulut dosya depolama (sözleşme tarafı: **Microsoft Ireland Operations Limited** — İrlanda; veri işleyen). Veriler Microsoft EU Data Boundary kapsamında France Central (Fransa) bölgesinde depolanır; ancak küresel teknik destek veya bakım erişimi durumunda ABD ve diğer Microsoft destek merkezlerinden sınırlı erişim gerçekleşebilir.
   - *Aktarım Mekanizması:* Microsoft Products and Services DPA şartları bulunmakla birlikte KVKK m. 9/4 kapsamında imzalanıp Kurum'a bildirilmiş Standart Sözleşme (Modül 2) henüz tamamlanmamıştır.
3. **Brevo — Sendinblue SAS (SMTP E-posta Sağlayıcısı — Paris, Fransa):**
   - *Aktarılan Veriler:* Hesap doğrulama ve parola sıfırlama OTP e-postaları kapsamında alıcı adı, alıcı e-posta adresi, e-posta konusu ve 6 haneli OTP kodu.
   - *Amaç, Rol ve İşleme Ülkeleri:* İşlemsel e-posta iletimi (sözleşme tarafı: **Sendinblue SAS** — Fransa; veri işleyen). Birincil altyapı AB'de (OVH Fransa/Almanya ve GCP Belçika) konumlanmakla birlikte destek ve belirli alt işleyenler AB dışındaki ülkelerde bulunabilir.
   - *Aktarım Mekanizması:* Brevo genel kullanım koşulları ekinde GDPR DPA (Appendix 3) sunmakla birlikte KVKK m. 9/4 kapsamında Standart Sözleşme (Modül 2) imzası ve Kurum bildirimi henüz tamamlanmamıştır.
4. **Expo / EAS / Expo Push Service — 650 Industries, Inc. (`https://exp.host` — Palo Alto, ABD):**
   - *Aktarılan Veriler:* `ExpoPushToken`, gönderen adı/ilan başlığı/mesaj içeriği **içermeyen** minimize edilmiş bildirim başlık/gövdesi, yalnızca deep-link referans kimlikleri ve Expo Updates/EAS telemetri belirteçleri.
   - *Amaç, Rol ve İşleme Ülkeleri:* Anlık bildirim yönlendirmesi, teslimat makbuzu takibi ve uygulama derleme/güncelleme altyapısı (sözleşme tarafı: **650 Industries, Inc.** — ABD; son kullanıcı bildirim verilerinde veri işleyen). Altyapı ağırlıklı olarak ABD'de (AWS/GCP/Cloudflare/Sentry) işletilir; bildirim teslimi için Apple APNs ve Google FCM'e yönlendirme yapılır.
   - *Aktarım Mekanizması:* KVKK m. 9/4 kapsamında Standart Sözleşme (Modül 2) imzası ve Kurum bildirimi henüz tamamlanmamıştır.
5. **Apple (APNs — Apple Distribution International Ltd. / Apple Inc.) ve Google (Firebase Cloud Messaging — Google Ireland Limited / Google LLC):**
   - *Aktarılan Veriler:* Expo Push Service üzerinden dolaylı olarak yönlendirilen cihaz push tokenı ve minimize edilmiş bildirim metni/yönlendirme kimlikleri. *(Uygulamada Firebase Analytics, Crashlytics veya reklam/takip SDK'sı bulunmamaktadır.)*
   - *Amaç, Rol ve Aktarım Mekanizması:* iOS (APNs) ve Android (FCM) cihazlara bildirim ulaştırılması amacıyla küresel altyapılar üzerinden işlenir. Apple (bağımsız ağ operatörü/veri sorumlusu) ve Google (Firebase DPA kapsamında veri işleyen / dolaylı alıcı) ile olan aktarım zincirinde KVKK m. 9/4 kapsamındaki sözleşmesel güvenceler henüz tamamlanmamıştır.

**KVKK m. 9 Kapsamında Yurt Dışı Aktarım Güvence Durumu:**
- Türkiye Cumhuriyeti ile söz konusu sağlayıcıların bulunduğu ülkeler bakımından KVKK m. 9/1 kapsamında ilan edilmiş bir **yeterlilik kararı bulunmamaktadır**.
- Bulut veritabanı, API barındırma, e-posta ve push servisleri sürekli nitelikte olduğundan, KVKK m. 9/4 uyarınca ilgili taraflar arasında **Standart Sözleşme** imzalanması ve imzadan itibaren **5 iş günü içinde Kişisel Verileri Koruma Kurumu'na bildirilmesi** gerekmektedir.
- **Mevcut Durum:** Bu belge tarihi itibarıyla yukarıdaki sağlayıcılarla KVKK m. 9/4 kapsamında imzalanmış ve Kurum'a bildirilmiş Standart Sözleşmeler **henüz tamamlanmamıştır**.

---

## 5. Kişisel Verilerin Toplanma Yöntemi

Kişisel verileriniz; Vefalaş mobil ve web uygulaması üzerindeki kayıt (doğum tarihi ve Kullanım Koşulları onayı dahil), giriş, profil düzenleme, ilan oluşturma/düzenleme, mesajlaşma, favorileme, engelleme, şikâyet etme ve ödünç talep ekranlarına girdiğiniz bilgiler, cihaz galerisinden seçtiğiniz görseller ve uygulama içi istekler sırasında otomatik olarak iletilen IP adresi ile cihaz/bildirim tanımlayıcıları aracılığıyla elektronik ortamda toplanmaktadır.

---

## 6. Veri Saklama, Silme, Anonimleştirme ve Yedekleme Ölçütleri

Her veri kategorisi için işleme amacı, saklama ölçütü, silme/anonimleştirme yöntemi, yasal/uyuşmazlık istisnası ve yedeklerdeki durum aşağıda açıklanmıştır:

1. **Hesap ve Profil Verileri:**
   - *Saklama Ölçütü:* Hesap aktif olduğu sürece saklanır.
   - *Silme / Anonimleştirme:* **"Hesabımı Sil"** işleminde kullanıcı kaydı fiziksel olarak silinmez; e-posta adresi sentetik adrese (`deleted-{userId}@deleted.vefalas.local`) dönüştürülür, ad-soyad `"Silinmiş Kullanıcı"` yapılır, parola özeti ve akademik profil alanları (fakülte, bölüm, sınıf, avatar) temizlenir, hesap pasifleştirilir ve silinme zaman damgası atanır. Kullanıcı kimliği diğer kayıtlarla ilişkili kalabildiğinden bu işlem teknik açıdan tam geri döndürülemez anonimleştirme değildir.
2. **Doğum Tarihi:**
   - *Saklama Ölçütü:* Aktif üyelik süresince yalnızca 18 yaş şartının sağlandığına dair kayıt olarak tutulur.
   - *Silme Yöntemi:* **"Hesabımı Sil"** işleminde `users.birth_date` alanı kalıcı olarak temizlenir (`null` yapılır).
3. **E-posta Doğrulama ve Parola Sıfırlama OTP Kayıtları ile Yenileme Jetonları:**
   - *Saklama Ölçütü:* OTP kodları **15 dakika**, yenileme jetonları **en fazla 14 gün** geçerlidir.
   - *Silme Yöntemi:* Süresi dolmuş, kullanılmış veya iptal edilmiş OTP kayıtları (`requested_by_ip` dahil) ve yenileme jetonları (`created_by_ip` dahil) arka planda 30 dakikada bir çalışan otomatik temizlik servisiyle (5 dakikalık teknik bekleme süresi sonrasında) **veritabanından kalıcı olarak silinir.** Hesap silmede aktif jeton ve OTP kayıtları da derhâl silinir.
4. **İlan ve İlan Görselleri:**
   - *Saklama Ölçütü:* İlan aktif olduğu sürece yayında tutulur; kullanıcı ilanı kaldırdığında veya hesabını sildiğinde arşivlenir (yumuşak silme).
   - *Silme Yöntemi:* Hesap silme işleminde profil avatarı ve ilan görsellerinin veritabanı referansları silinir ve fiziksel dosyalar medya silme kuyruğu üzerinden Azure Blob Storage'dan silinir *(7 günlük Blob Soft Delete sonrası kalıcı olarak yok edilir)*. İlan metin kayıtları arşivli olarak tutulmaya devam eder; otomatik süre bazlı fiziksel silme uygulanmamaktadır.
5. **Mesajlar ve Mesaj Ekleri:**
   - *Saklama Ölçütü:* İletişimin ve karşı tarafın sohbet bütünlüğünün korunması amacıyla aktif sohbet süresince saklanır.
   - *Silme Yöntemi:* Hesap silmede sohbetler yalnızca silen kullanıcı tarafında gizlenir; **karşı tarafın sohbet geçmişini korumak amacıyla mesaj içerikleri ve mesaj ekleri otomatik olarak silinmez** (`"Silinmiş Kullanıcı"` görünür). Kodda iki taraflı silinen sohbetler ve ekleri için **30 günlük** temizlik altyapısı hazırlanmış olmakla birlikte, üretimde **`DryRun` modunda ve kapalıdır**; bu nedenle şu an otomatik silme gerçekleşmemektedir.
6. **Şikâyetler ve Engellemeler:**
   - *Saklama Ölçütü:* Engelleme kayıtları engel kaldırılana veya hesap silinene kadar saklanır; hesap silmede engelleme kayıtları (`user_blocks`) kalıcı olarak silinir. Şikâyet kayıtları inceleme ve kötüye kullanım önleme amacıyla amaçla sınırlı olarak saklanır; otomatik silme süresi bulunmamaktadır.
7. **Bildirimler, Push Tokenları ve Outbox Kayıtları:**
   - *Saklama Ölçütü ve Silme:* Tamamlanmış push bildirim dağıtım ve medya silme kuyruğu kayıtları **14 günlük** operasyonel pencere sonunda otomatik temizlenir *(başarısız medya silme kayıtları hata takibi için korunur)*. Hesap silmede push tokenlar, bildirim tercihleri, kullanıcı bildirimleri ve bekleyen push kuyruğu kayıtları kalıcı olarak silinir. Pasif push tokenlar (`30 gün`) ve okunmuş bildirimler (`90 gün`) için kodda temizlik altyapısı mevcutsa da üretimde **`DryRun` modunda ve kapalıdır**.
8. **Satış, Kiralama, Ödünç ve Diğer İşlem Kayıtları:**
   - *Saklama Ölçütü:* Bekleyen ödünç talepleri hesap silmede iptal edilir. Geçmiş ödünç/kiralama işlem kayıtları, taraflar arasındaki olası uyuşmazlık ve borç ilişkilerinin ispatı (6098 sayılı Türk Borçlar Kanunu zamanaşımı ve HMK ispat hükümleri) kapsamında otomatik süre bazlı silmeye tabi olmaksızın saklanır.
9. **Kullanım Koşulları Kabul Kayıtları:**
   - *Saklama Ölçütü:* Sözleşmenin kurulduğunun ve kabul edilen sürümün ispatı amacıyla (KVKK m. 5/2-e) hesap silme sonrası da korunur; otomatik silme süresi tanımlı değildir.
10. **Uygulama ve Güvenlik Logları:**
    - *Saklama Ölçütü:* Hız sınırlama IP adresleri yalnızca bellekte **1, 5 ve 15 dakikalık** pencerelerde tutulur; veritabanına yazılmaz. Uygulama loglarında `UserId`, istek yolu, HTTP metodu, `TraceId`, hata detayları, e-posta konusu ve alıcı alan adı bulunabilir; **OTP kodları, parolalar, doğum tarihi, tam e-posta adresleri ve e-posta gövdeleri loglara yazılmaz.** Azure Container Apps / Log Analytics ve Neon altyapı loglarının saklama süreleri sağlayıcı panel ayarlarına bağlı olup repo üzerinden sabitlenmemiştir.
11. **Veritabanı Yedekleri ve Blob Soft-Delete Kopyaları:**
    - **Neon PostgreSQL (Frankfurt):** **6 saatlik** Point-in-Time Recovery (PITR) penceresi ile **10 Aralık 2026** tarihli, süresiz saklanan bir adet manuel snapshot bulunmaktadır; otomatik snapshot takvimi yoktur. **Hesap silme işlemi, 10 Aralık 2026 tarihli manuel snapshot içindeki verileri otomatik olarak silmez.**
    - **Azure Blob Storage (France Central):** Yerel yedekli depolama (**LRS**) kullanılır; **Blob Soft Delete** ve **Container Soft Delete** **7 gün** etkindir. Versioning, PITR, Azure Backup ve coğrafi yedekleme bulunmamaktadır. Silinen medya dosyaları en fazla 7 gün geçici silinmiş durumda kalıp ardından kalıcı olarak yok edilir.

---

## 7. İlgili Kişinin KVKK m. 11 Kapsamındaki Hakları ve Başvuru Usulü

KVKK m. 11 uyarınca kişisel verilerinizin işlenip işlenmediğini öğrenme, bilgi talep etme, işlenme amacını öğrenme, yurt içi/yurt dışı aktarılan üçüncü kişileri bilme, eksik/yanlış işlenmişse düzeltilmesini isteme, KVKK m. 7 çerçevesinde silinmesini/yok edilmesini isteme, yapılan işlemlerin üçüncü kişilere bildirilmesini isteme, münhasıran otomatik sistemlerle analiz sonucu aleyhinize bir durum çıkmasına itiraz etme ve zararın giderilmesini talep etme haklarına sahipsiniz.

**Başvuru Yöntemleri (Veri Sorumlusuna Başvuru Usul ve Esasları Hakkında Tebliğ m. 5):**
- **Kayıtlı Üniversite E-postanız Üzerinden:** Vefalaş hesabınızda kayıtlı ve doğrulanmış İstanbul Üniversitesi e-posta adresinizi kullanarak **`vefalas.app@gmail.com`** adresine başvurabilirsiniz.
- **Yazılı Başvuru / KEP:** Veri sorumlusuna ait resmî yazılı başvuru veya KEP adresi henüz kamuya açık olarak tanımlanmamıştır.

Başvurunuzda ad-soyad, yazılı ise imza, T.C. kimlik numarası (yabancılar için uyruk/pasaport no), tebligata esas adres, varsa bildirim e-posta/telefon/faks bilgisi ve talep konusu bulunmalıdır.

**Sonuçlandırma ve Kurul'a Şikâyet:**
- Başvurunuz talebin niteliğine göre en kısa sürede ve **en geç 30 gün içinde ücretsiz olarak** sonuçlandırılır; işlemin ayrıca bir maliyet gerektirmesi hâlinde Kurulca belirlenen tarifedeki ücret alınabilir (KVKK m. 13/2).
- Başvurunun reddedilmesi, cevabın yetersiz bulunması veya süresinde cevap verilmemesi hâlinde, cevabı öğrendiğiniz tarihten itibaren **30 gün** ve her hâlde başvuru tarihinden itibaren **60 gün** içinde **Kişisel Verileri Koruma Kurulu'na** şikâyette bulunabilirsiniz (KVKK m. 14).
