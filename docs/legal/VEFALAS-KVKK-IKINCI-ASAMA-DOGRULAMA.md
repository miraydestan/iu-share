# VEFALAŞ – KVKK YURT DIŞINA VERİ AKTARIMI İKİNCİ AŞAMA DOĞRULAMA VE DENETİM RAPORU

**Denetim Tarihi:** 11 Aralık 2026  
**Kapsam:** Birinci aşamada hazırlanan envanter, hukuki değerlendirme, eksiklik listesi, bildirim kontrol listesi, üç Standart Sözleşme taslağı ve güncellenen üç hukuki belgenin (`KVKK-AYDINLATMA-METNI.md`, `GIZLILIK-POLITIKASI.md`, `KULLANIM-KOSULLARI.md`) kod tabanı ve resmî sağlayıcı dokümanları karşısında ikinci kez denetlenmesi.

> **Denetim Kısıtı:** Bu aşamada mevcut hukuki belgeler, uygulama kodu, veritabanı, migration dosyaları ve Azure kaynakları değiştirilmemiştir; hiçbir sözleşme imzalanmamış ve Kurum'a bildirim yapılmamıştır.

---

## 1. Doğrulanan Bilgiler (Kod Tabanı ve Resmî Dokümanlarla Teyit Edilenler)

1. **KVKK Mevzuat Çerçevesi:**
   - 7499 sayılı Kanun ile değişik 6698 sayılı KVKK m. 9 uyarınca yeterlilik kararı (m. 9/1) bulunmayan ülkelere sürekli nitelikteki aktarımlarda **Standart Sözleşme** (m. 9/4) kullanılması ve imza tarihinden itibaren **5 iş günü içinde** Kurum'a bildirilmesi (m. 9/5) zorunludur.
   - 10.07.2024 tarihli ve 32598 sayılı Resmî Gazete'de yayımlanan Yönetmelik ve Kişisel Verileri Koruma Kurulu'nun **04.06.2024 tarihli ve 2024/959 sayılı Kararı** uyarınca Standart Sözleşme ana metinlerinde değişiklik yapılamaz (*Değişmezlik İlkesi*); yalnızca Ek-1 ve Ek-2 taraflarca doldurulur.
2. **Brevo SMTP Entegrasyonu (Kod Doğrulaması):**
   - `SmtpEmailSender.cs` (`MailKit`) sağlayıcıdan bağımsız SMTP istemcisidir (`Email:SmtpHost`, `Email:SmtpPort = 587`, `StartTls`).
   - `appsettings.json` içinde `SmtpHost: ""` ve `Provider: "Console"` yer almakta; `AuthFoundationTests.cs:200` içinde `smtp-relay.brevo.com` test referansı bulunmaktadır. Üretimde Brevo SMTP bilgileri ortam değişkenleri / Azure Container Apps secret'ları üzerinden sağlanmaktadır.
   - Gönderim sırasında yalnızca alıcı adı, alıcı e-posta adresi, e-posta konusu, HTML/düz metin gövdesi ve 6 haneli OTP kodu iletilir; uygulama loglarına OTP kodu, tam e-posta adresi ve gövde yazılmaz (`SmtpEmailSender.cs:55-59`).
3. **Expo – Google FCM – Apple APNs Aktarım Zinciri (Kod Doğrulaması):**
   - Backend (`PushOutboxProcessor.cs`) doğrudan Google FCM veya Apple APNs API'lerine bağlanmaz; yalnızca `https://exp.host` (`ExpoPush`) uç noktasına gönderim yapar.
   - `PushOutboxProcessor.BuildMinimizedPushText` (satır 479–499) aktör adı, ilan başlığı ve mesaj içeriğini çıkararak yalnızca `ExpoPushToken`, jenerik başlık/gövde, `notificationId`, `type`, `referenceType`, `referenceId`, `ChannelId` ve `TtlSeconds` gönderir.
   - İstemci tarafında (`src/services/push-notifications.ts`, `app.json`) `expo-notifications` ile `ExpoPushToken` alınır; `android.package = "com.vefalas.app"`, `android.googleServicesFile = "./google-services.json"`, `ios.bundleIdentifier = "com.vefalas.app"` ve `enableRemoteNotifications = true` tanımlıdır.
   - **Expo Go Testi vs. Gerçek iOS/Android Üretim Derlemesi Farkı:** Expo Go'da bildirimler Expo'nun kendi geliştirici/test kimlikleri üzerinden yönlendirilirken; gerçek EAS `production`/`preview` derlemelerinde (`eas.json`) iOS için Vefalaş'ın Apple Developer **APNs Key (.p8)** kimliği, Android için Vefalaş'ın `google-services.json` / FCM servis hesabı Expo sunucularına tanımlanır ve teslimat doğrudan Vefalaş'ın kendi Apple/Google uygulama kimlikleri üzerinden yapılır.
4. **Microsoft Azure ve Veritabanı Gerçekliği (Kod Doğrulaması):**
   - `eas.json` üretim API URL'si `francecentral.azurecontainerapps.io` (`Azure Container Apps`, **France Central**) olarak tanımlıdır.
   - `AzureBlobStorageService.cs` özel erişimli (`EnsurePrivateContainerExistsAsync`) Azure Blob Storage kullanır; öncesinde `ImageMetadataSanitizer.StripMetadataAsync` ile EXIF/GPS/XMP meta verileri temizlenir.
   - **Azure PostgreSQL kullanılmamaktadır:** Gerçek veritabanı `ConnectionStrings:DefaultConnection` üzerinden **Neon PostgreSQL (`aws-eu-central-1`, Frankfurt, Almanya)** üzerinde çalışmaktadır.
5. **Taslak Denetimi:**
   - Hazırlanan üç SS2 taslağı (`SS2-MICROSOFT-AZURE-TASLAK.md`, `SS2-BREVO-TASLAK.md`, `SS2-EXPO-TASLAK.md`) resmî KVKK metninden izinsiz değişiklik yapmamakta, Ek-1/Ek-2 bilgilerini ayırmakta ve doğrulanmamış imzacı/adres alanlarını `[DOĞRULANACAK]` olarak boş bırakmaktadır.

---

## 2. Önceki Rapordaki Yanlış, Çelişkili veya Eksik Bilgiler

1. **Expo Altyapı Sağlayıcısı Tutarsızlığı (AWS vs. GCP):**
   - *Önceki Hata/Eksik:* `KVKK-AYDINLATMA-METNI.md` (satır 103) ve envanterin bir bölümünde Expo altyapısı ağırlıklı *"Google Cloud Platform altyapısı"* olarak yazılmıştı.
   - *Doğrulanmış Durum:* Expo'nun resmî alt işleyen listesinde (güncelleme: **30 Kasım 2026**) web sitesi ve servisler için birincil bulut altyapısı **Amazon AWS (ABD)** olarak belirtilmektedir; **Google (ABD)** ise bulut/push teslimatı, **Apple (ABD)** iOS push teslimatı, **Cloudflare (ABD)** CDN, **Datadog (ABD)** metrikler ve **ClickHouse (ABD)** analitik için listelenmektedir.
2. **Brevo E-posta Log Saklama Süresinin Eksikliği:**
   - *Önceki Eksik:* Önceki belgelerde Brevo'nun kendi sunucularındaki gönderim logu saklama davranışı belirtilmemişti.
   - *Doğrulanmış Durum:* Resmî Brevo dokümantasyonuna göre işlemsel e-posta logları ve önizlemeleri **varsayılan olarak süresiz** saklanır (`Settings > Transactional emails > Retention rules` üzerinden 1–24 ay arası kısaltılabilir; 10 milyon olay üzeri hesaplarda 24 ay sınırı uygulanır). Vefalaş Brevo hesabında bu ayarın kaça ayarlandığı repo üzerinden **doğrulanamamıştır**.
3. **Expo Go ile Gerçek iOS APNs / Android Üretim Ayrımının Eksikliği:**
   - *Önceki Eksik:* Önceki raporlar test aşamasındaki Expo Go yönlendirmesi ile gerçek Apple APNs (`.p8` anahtarı) ve Google FCM üretim kimliklendirmesi arasındaki geçiş farkını açıklamamıştı.
4. **Dört Sağlayıcı İçin Ayrı Sözleşme Gerekliliği Varsayımı:**
   - *Önceki Eksik:* İlk aydınlatma metninde tüm sağlayıcılar için aynı şekilde Standart Sözleşme eksikliği vurgulanmışken, Google FCM'in (ve Apple APNs'in) mevcut mimaride **Expo Push Service üzerinden dolaylı alıcı** olduğu ve doğrudan Vefalaş'ın API çağırdığı bir veri işleyen olmadığı net biçimde ayrıştırılmalıdır.
5. **Resmî Belge Tarihleri ve URL Referanslarının Eksikliği:**
   - İlk raporlarda sağlayıcı dokümanlarının tam URL'leri ve son güncelleme tarihleri yer almıyordu (Bölüm 3'te tamamlandı).

---

## 3. Kaynak URL'leri ve Kanıtlar

| Kurum / Sağlayıcı | Resmî Belge Adı | Belge Tarihi / Sürümü | İlgili Bölüm | Resmî URL |
| :--- | :--- | :--- | :--- | :--- |
| **KVKK** | 6698 s. Kanun m. 9, Yönetmelik & Standart Sözleşme – 2 | RG 10.07.2024 / 32598; Kurul Kararı 04.06.2024, 2024/959 | Değişmezlik İlkesi, Ek-1, Ek-2, 5 iş günü bildirim | `https://www.kvkk.gov.tr` (Standart Sözleşmeler & Bildirim Modülü) |
| **Microsoft** | Microsoft Products and Services DPA & Subprocessor List | Güncel çevrimiçi DPA | Processor Obligations, Subprocessors, EU Data Boundary, Support Access | `https://aka.ms/dpa` & `https://aka.ms/subprocessor` |
| **Brevo** | General Terms of Use (Appendix 3 – DPA) & Transactional Log Retention | Güncel Terms / Yardım Merkezi | Appendix 3 (DPA), Data Storage Locations (OVH FR/DE, GCP BE), Retention Rules (1–24 ay / varsayılan süresiz) | `https://www.brevo.com/legal/termsofuse/` & `https://help.brevo.com` |
| **Expo** | Terms of Service, Privacy Policy & Subprocessors | Subprocessors güncellenme: **30 Kasım 2026** | End-User Processor Role, Push Payload Deletion, Subprocessors (AWS, Google, Apple, Cloudflare, Datadog, ClickHouse) | `https://expo.dev/terms`, `https://expo.dev/privacy`, `https://expo.dev/security` |
| **Google (Firebase)** | Firebase Data Processing and Security Terms & Subprocessors | Son değişiklik: **21 Ağustos 2024** | Section 4 (Scope), Section 10 (Data Transfers), Section 11 (Subprocessors), Global Infrastructure (FCM) | `https://firebase.google.com/terms/data-processing-terms` & `https://firebase.google.com/terms/subprocessors` |
| **Apple** | Apple Developer Program License Agreement & Apple Privacy Policy | Güncel PLA / Privacy | APNs Conduit / Independent Network Operator (DPA yok) | `https://developer.apple.com/support/terms/` & `https://www.apple.com/legal/privacy/` |

---

## 4. Her Sağlayıcı İçin Önerilen Hukuki Mekanizma

1. **Microsoft Azure (`Microsoft Ireland Operations Limited`):** **KVKK Standart Sözleşme – 2 (Veri Sorumlusundan Veri İşleyene / Modül 2)** + 5 iş günü içinde KVKK bildirimi. *(Kurumsal/destek kanalı üzerinden talep edilebilir; henüz imzalanmamıştır.)*
2. **Brevo (`Sendinblue SAS`):** **KVKK Standart Sözleşme – 2 (Veri Sorumlusundan Veri İşleyene / Modül 2)** + 5 iş günü içinde KVKK bildirimi. *(Bireysel hesapta kabul edilip edilmeyeceği belirsizdir; henüz imzalanmamıştır.)*
3. **Expo (`650 Industries, Inc.`):** **KVKK Standart Sözleşme – 2 (Veri Sorumlusundan Veri İşleyene / Modül 2)** + 5 iş günü içinde KVKK bildirimi. *(Alt işleyenler bölümünde Apple/Google yer alır; bireysel hesapta kabul edilip edilmeyeceği belirsizdir.)*
4. **Google Firebase / FCM (`Google Ireland Limited / Google LLC`):** **Doğrudan ayrı Standart Sözleşme gerekliliği belirsiz (Karar C).** Backend doğrudan Google FCM'e istek atmayıp Expo üzerinden yönlendirme yaptığı için Google, Expo'nun alt işleyeni / sonraki alıcısı konumundadır. Ancak `google-services.json` ile Android istemci telemetrisi/token kaydı bulunduğu için Google ile ayrıca sözleşme gerekip gerekmeyeceği hukuki değerlendirme gerektirir.
5. **Apple APNs (`Apple Distribution International Ltd. / Apple Inc.`):** Apple, APNs için veri işleyen DPA'sı sunmamakta; bağımsız ağ operatörü olarak çalışmaktadır ve Expo üzerinden dolaylı yönlendirme yapılmaktadır. Ayrı bir KVKK Standart Sözleşmesi imzalanması pratikte mümkün görünmemektedir.
6. *(Ek: **Neon — Databricks, Inc.**)* Veritabanı barındırma nedeniyle doğrudan **Modül 2** kapsamındadır; henüz imzalanmamıştır.

---

## 5. Standart Sözleşme Gerekliliği ve İmza Süreci Belirsiz Olan Konular

- **Sağlayıcıların İmzayı Kabul Edip Etmeyeceği:** Brevo, Expo, Databricks/Neon, Google ve Apple'ın şahıs olarak faaliyet gösteren bireysel bir geliştiriciyle Türk KVKK Standart Sözleşmesini imzalamayı kabul ettiğine dair doğrulanmış hiçbir kanıt yoktur. Sağlayıcıların imzalamayı reddetmesi hâlinde taslaklar "imzaya hazır" sayılamaz.
- **Dolaylı Push Zinciri (Expo → Google FCM / Apple APNs):** Vefalaş doğrudan FCM/APNs API'si kullanmadığından Google ve Apple için ayrı Standart Sözleşme mi gerektiği, yoksa Expo ile imzalanacak Modül 2'nin alt işleyen zincirinin yeterli görülüp görülmeyeceği belirsizdir.
- **Brevo Panel Log Ayarı ve Azure Destek Erişimi:** Üretim ortamındaki Brevo log saklama süresi ayarı ile Azure aboneliğinde destek erişim kısıtlarının (Customer Lockbox vb.) aktif olup olmadığı kod tabanından doğrulanamamıştır.

---

## 6. Sağlayıcılara Sorulması Gereken Sorular

- **Microsoft Azure:** Pay-As-You-Go bireysel/şahıs aboneliği için `Microsoft Ireland Operations Limited` ile KVKK m. 9/4 Standart Sözleşme – 2 imzalama süreci nasıl başlatılır; yetkili imzacı ve apostilli yetki belgesi sağlanabilir mi?
- **Brevo (`Sendinblue SAS`):** Bireysel hesaplarla KVKK Standart Sözleşme – 2 imzalanıyor mu? Hesabımızda işlemsel e-posta logları ve önizlemeleri için saklama süresi kaç gün/ay olarak ayarlıdır?
- **Expo (`650 Industries, Inc.`):** Standart/ücretsiz planda KVKK Standart Sözleşme – 2 imzalanıyor mu? Push bildirim yönlendirmesinde Apple APNs ve Google FCM'in alt işleyen zinciri kapsamındaki sözleşmesel statüsü nedir?
- **Google (Firebase):** Yalnızca `ExpoPush` üzerinden dolaylı FCM teslimatı ve `google-services.json` kullanımı durumunda bireysel geliştiricilerle KVKK Standart Sözleşmesi imzalanıyor mu?

---

## 7. Avukat İncelemesi Gereken Hususlar

1. Küresel sağlayıcıların (Brevo, Expo, Neon, Google, Apple) bireysel geliştiriciyle KVKK Standart Sözleşmesi imzalamaması hâlinde, **AB veya Türkiye merkezli alternatif sağlayıcılara geçiş** zorunluluğu doğup doğmayacağı.
2. Expo üzerinden dolaylı olarak Apple APNs ve Google FCM'e giden minimize edilmiş bildirim verileri (`BuildMinimizedPushText`) bakımından ayrı sözleşme gerekip gerekmediği.
3. Gerçek kişi veri sorumlusunun ikametgâh adresini kamuya açık yayımlamadan Tebliğ m. 5'e uygun yazılı/KEP başvuru adresini nasıl sağlayacağı.
4. `KVKK-AYDINLATMA-METNI.md` ve `GIZLILIK-POLITIKASI.md` belgelerindeki Expo altyapısı ("GCP" yerine "Amazon AWS / ABD ve alt işleyenler") ve Brevo log saklama detaylarının bir sonraki güncellemede düzeltilmesi.

---

## 8. Yayına Çıkmadan Önce Çözülmesi Gereken Gerçek Engeller

1. **Yurt Dışı Aktarım Güvencesi (KVKK m. 9/4):** Aktif kullanılan sürekli altyapılar (Neon, Microsoft Azure, Brevo, Expo) için KVKK Standart Sözleşmelerinin imzalanıp **5 iş günü içinde Kurum'a bildirilmesi** veya KVKK uyumlu alternatif mimariye geçilmesi.
2. **Yazılı Tebligat / KEP Adresi:** Gerçek kişi veri sorumlusu için resmî yazılı tebligat / KEP adresinin temin edilip hukuki metinlere eklenmesi.
3. **Brevo Panel Log Saklama Ayarının Kısıtlanması:** Brevo panelinde varsayılan "süresiz" log saklamanın en kısa süreye (1 ay) çekilmesi ve önizleme saklamanın kapatılması.
4. **Veritabanı Migration'ının Uygulanması:** Önceki aşamada oluşturulan `AddUserBirthDate` migration'ının üretim veritabanında çalıştırılması.
5. **Belge Güncellemesi (Bir Sonraki Aşama):** Bu denetimde tespit edilen Expo AWS altyapı düzeltmesi ve Brevo log saklama bilgisinin mevcut hukuki metinlere işlenmesi.
