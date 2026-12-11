# VEFALAŞ – YURT DIŞINA VERİ AKTARIM ENVANTERİ

**Hazırlanma Tarihi:** 11 Aralık 2026  
**Veri Sorumlusu:** Miray Destan Yiğit *(şahıs olarak işleten gerçek kişi)*  
**Kapsam:** ASP.NET Core / .NET 10 backend, PostgreSQL veritabanı ve React Native / Expo mobil uygulaması üzerinden yurt dışındaki teknik hizmet sağlayıcılara yapılan kişisel veri aktarımları.

> **Güvenlik Notu:** Bu envanterde hiçbir gizli anahtar, bağlantı dizesi, API tokenı veya parola yer almamaktadır; yalnızca yapılandırma anahtar adları ve mimari akışlar belgelenmiştir.

---

## 1. Repository İçi Teknik Entegrasyon Özeti

- **Microsoft Azure:**
  - `eas.json` içinde üretim/önizleme API adresi `EXPO_PUBLIC_API_BASE_URL` olarak `Azure Container Apps` (`francecentral.azurecontainerapps.io`) uç noktasına yönlendirilmiştir.
  - `StorageOptions.cs` (`Storage:Provider = "AzureBlob"`, `Storage:AzureBlobConnectionString`, `Storage:ContainerName`) ve `AzureBlobStorageService.cs` üzerinden profil avatarı, ilan görselleri ve sohbet ekleri (EXIF/GPS meta verileri `ImageMetadataSanitizer.StripMetadataAsync` ile temizlendikten sonra) özel erişimli Azure Blob Storage'a yüklenir.
- **Brevo (SMTP):**
  - `EmailOptions.cs` ve `SmtpEmailSender.cs` (`MailKit`) üzerinden `Email:Provider = "Smtp"`, `Email:SmtpHost`, `Email:SmtpPort`, `Email:SecurityMode`, `Email:Username`, `Email:Password` (production ortamında ortam değişkeni / ACA secret olarak) yapılandırmasıyla e-posta doğrulama ve şifre sıfırlama OTP e-postaları iletilir.
- **Expo (EAS & Expo Push Service):**
  - `app.json` (`owner: "miraydestan"`, `extra.eas.projectId`, `expo-notifications`, `expo-secure-store`, `expo-image-picker`) ve `backend/IUShare.API/appsettings.json` (`ExpoPush:Enabled = true`, `ExpoPush:BaseUrl = "https://exp.host"`, `ExpoPush:AccessToken`) üzerinden bildirim gönderimi ve makbuz (receipt) takibi yapılır.
  - `PushOutboxProcessor.cs` (`BuildMinimizedPushText`) harici push iletiminde aktör adı, ilan başlığı ve mesaj içeriğini çıkararak yalnızca `ExpoPushToken`, jenerik bildirim metni, deep-link kimlikleri, `ChannelId` ve `TtlSeconds` iletir.
- **Google Firebase / Firebase Cloud Messaging (FCM):**
  - `app.json` (`android.package = "com.vefalas.app"`, `android.googleServicesFile = "./google-services.json"`, `POST_NOTIFICATIONS`) üzerinden Android push bildirimleri için FCM yapılandırması tanımlıdır.
  - Backend doğrudan Google FCM API'sine istek atmaz; bildirimler `ExpoPush` üzerinden Google FCM altyapısına yönlendirilir.
- **Veritabanı Altyapısı (Neon):**
  - `ConnectionStrings:DefaultConnection` üzerinden PostgreSQL bağlantısı sağlanır; üretim bağlantı dizesi repo yerine Azure Container Apps secret'larından okunur. Üretim veritabanı **Neon** (`aws-eu-central-1`, Frankfurt, Almanya) üzerinde barındırılmaktadır (Azure PostgreSQL kullanılmamaktadır).

---

## 2. Sağlayıcı Bazlı Ayrıntılı İnceleme

### 2.1. Microsoft Azure
- **Sözleşme Yapılan Şirket:** Microsoft Ireland Operations Limited *(EMEA/Türkiye bölgesi bulut hizmetleri sözleşme tarafı)*
- **Şirketin Bulunduğu Ülke:** İrlanda *(ana şirket: Microsoft Corporation, ABD)*
- **Verilerin Depolandığı Ülke / Bölge:** Fransa (`France Central` — `Azure Container Apps` ve `Azure Blob Storage`)
- **Verilerin İşlenebildiği Ülkeler:** EU Data Boundary kapsamında müşteri verileri AB/AEA içinde tutulur; ancak küresel destek erişimi, güvenlik/telemetri veya istisnai bakım durumlarında ABD ve diğer Microsoft destek merkezlerinden sınırlı erişim söz konusu olabilir.
- **Alt İşleyen Şirketler:** Microsoft Online Services alt işleyen listesi (`learn.microsoft.com` / Microsoft DPA kapsamındaki bağlı kuruluşlar ve altyapı alt işleyenleri).
- **Aktarılan Kişisel Veriler:** API üzerinden geçen tüm kullanıcı, kimlik, doğum tarihi, ilan, mesaj, ödünç işlem ve oturum verileri; Blob Storage'da saklanan EXIF temizlenmiş avatarlar, ilan fotoğrafları ve sohbet ekleri; sunucu loglarındaki `UserId`, `TraceId`, IP (geçici rate-limit/oturum bağlamında) ve hata kayıtları.
- **Aktarım Amacı:** Uygulama sunucusu (API/SignalR) barındırma ve özel erişimli medya dosyası depolama.
- **Roller:** Vefalaş = **Veri Sorumlusu**; Microsoft Ireland Operations Limited = **Veri İşleyen**.
- **Yedekleme ve Destek:** Blob Storage'da `LRS` ve 7 günlük Soft Delete etkindir (coğrafi yedekleme veya Azure Backup kapalıdır). Destek erişimi standart DPA ve Customer Lockbox/erişim denetimi hükümlerine tabidir.
- **Mevcut DPA ve KVKK m. 9 Durumu:** Microsoft Products and Services DPA (GDPR, EUDB, EU SCC) mevcuttur; ancak bunlar KVKK Standart Sözleşmesi değildir. KVKK m. 9/4 uyarınca **Modül 2** Standart Sözleşmesi imzalanması ve 5 iş günü içinde KVKK'ya bildirilmesi gerekir.

### 2.2. Brevo
- **Sözleşme Yapılan Şirket:** Sendinblue SAS *(Brevo ticari adıyla; 9-17 rue Salneuve, 75017 Paris, Fransa)*
- **Şirketin Bulunduğu Ülke:** Fransa
- **Verilerin Depolandığı Ülke / Bölge:** Avrupa Birliği — OVH (Fransa, Almanya) ve Google Cloud Platform (Belçika — dosya depolama ve yedekler).
- **Verilerin İşlenebildiği Ülkeler:** Ağırlıklı AB (Fransa, Almanya, Belçika); destek ve belirli alt işleyen araçları kapsamında ABD veya diğer ülkelerdeki alt işleyenler devreye girebilir.
- **Alt İşleyen Şirketler:** OVH SAS (Fransa/Almanya), Google Cloud (Belçika) ve Brevo DPA Ek'indeki destek/altyapı alt işleyenleri.
- **Aktarılan Kişisel Veriler:** Alıcı adı-soyadı, İstanbul Üniversitesi e-posta adresi, e-posta konusu ve 6 haneli doğrulama/şifre sıfırlama OTP kodu. *(OTP kodları uygulama loglarına yazılmaz; ancak SMTP iletimi sırasında Brevo'ya aktarılır.)*
- **Aktarım Amacı:** Hesap doğrulama ve parola sıfırlama işlemlerinde işlemsel OTP e-postası gönderimi.
- **Roller:** Vefalaş = **Veri Sorumlusu**; Sendinblue SAS = **Veri İşleyen**.
- **Mevcut DPA ve KVKK m. 9 Durumu:** Brevo Genel Kullanım Koşulları **Appendix 3** olarak yerleşik GDPR DPA (EU SCC) mevcuttur; ancak Türk KVKK Standart Sözleşmesi imzalanmamıştır.

### 2.3. Expo
- **Sözleşme Yapılan Şirket:** 650 Industries, Inc. *(Expo / EAS)*
- **Şirketin Bulunduğu Ülke:** Amerika Birleşik Devletleri (Palo Alto, Kaliforniya)
- **Verilerin Depolandığı Ülke / Bölge:** ABD (Amazon AWS / Google Cloud Platform altyapısı).
- **Verilerin İşlenebildiği Ülkeler:** ABD ve alt işleyenlerin bulunduğu küresel bölgeler.
- **Alt İşleyen Şirketler:** Amazon Web Services (AWS — ABD), Google Cloud Platform (GCP), Cloudflare (ABD), Sentry (ABD), ClickHouse, RudderStack ve bildirim teslimi için alt/sonraki alıcı olarak Apple (APNs) ve Google (FCM).
- **Aktarılan Kişisel Veriler:** `ExpoPushToken`, minimize edilmiş bildirim başlık ve gövdesi (aktör adı/ilan başlığı/mesaj içeriği **içermez**), deep-link referans kimlikleri (`listingId`, `conversationId` vb.); Expo Updates/EAS telemetri kapsamında cihaz işletim sistemi ve güncelleme doğrulama belirteçleri.
- **Aktarım Amacı:** Mobil anlık bildirim yönlendirmesi, teslimat makbuzu takibi ve EAS derleme/güncelleme altyapısı.
- **Roller:** Son kullanıcı bildirim/uygulama verileri bakımından Vefalaş = **Veri Sorumlusu**, 650 Industries, Inc. = **Veri İşleyen** *(geliştirici hesap verileri bakımından Expo kendi başına Veri Sorumlusudur)*.
- **Mevcut DPA ve KVKK m. 9 Durumu:** `expo.dev/terms` ve `expo.dev/privacy` (GDPR, CCPA, EU-US DPF) mevcuttur; standart planda imzalı bir KVKK Standart Sözleşmesi bulunmamaktadır.

### 2.4. Google Firebase / Firebase Cloud Messaging (FCM)
- **Sözleşme Yapılan Şirket:** Google Ireland Limited *(EMEA/Türkiye hesap tarafı)* / Google LLC *(ABD — küresel FCM altyapısı)*
- **Şirketin Bulunduğu Ülke:** İrlanda / Amerika Birleşik Devletleri
- **Verilerin Depolandığı Ülke / Bölge:** FCM için belirli bir tekil bölge seçilemez; Google'ın küresel altyapısı kullanılır.
- **Verilerin İşlenebildiği Ülkeler:** Google ve alt işleyenlerinin tesislerinin bulunduğu ülkeler (ABD dahil küresel).
- **Alt İşleyen Şirketler:** Google LLC, Google grup şirketleri ve `firebase.google.com/terms/subprocessors` listesinde yer alan alt işleyenler.
- **Aktarılan Kişisel Veriler:** Expo Push Service üzerinden dolaylı olarak yönlendirilen Android cihaz push tokenı, minimize edilmiş bildirim başlığı/gövdesi, deep-link kimlikleri ve `google-services.json` entegrasyonu nedeniyle cihaz-FCM bağlantı üst verileri. *(Uygulamada Firebase Analytics veya Crashlytics bulunmamaktadır.)*
- **Aktarım Amacı:** Android cihazlara anlık bildirim ulaştırılması.
- **Roller:** Firebase Data Processing and Security Terms kapsamında Google = **Veri İşleyen**; ancak Vefalaş doğrudan Google FCM'e değil **Expo Push Service** üzerinden dolaylı aktarım yapmaktadır. Ayrıca Google'ın push yönlendirme ağındaki rolünün (Expo'nun alt işleyeni mi yoksa ayrı veri sorumlusu/işleyen mi) hukuken netleştirilmesi gerekir.
- **Mevcut DPA ve KVKK m. 9 Durumu:** Firebase Data Processing and Security Terms / Google Cloud DPA (GDPR, EU SCC, EU-US DPF) mevcuttur; ancak Türk KVKK Standart Sözleşmesi imzalanmamıştır.

### 2.5. Neon (Veritabanı)
- **Sözleşme Yapılan Şirket:** Databricks, Inc. *(Neon, LLC'nin ana şirketi; Neon Platform Terms + Databricks MCSA)*
- **Şirketin Bulunduğu Ülke:** Amerika Birleşik Devletleri
- **Verilerin Depolandığı Ülke / Bölge:** Almanya (`aws-eu-central-1`, AWS Europe Central 1 — Frankfurt)
- **Verilerin İşlenebildiği Ülkeler:** Birincil veritabanı Frankfurt'ta tutulur; alt işleyenler (Grafana Labs — ABD) ve küresel destek erişimi kapsamında ABD'de işleme/erişim gerçekleşebilir.
- **Alt İşleyen Şirketler:** Amazon Web Services, Inc. (AWS — Frankfurt), Grafana Labs (ABD) ve Databricks alt işleyen listesi.
- **Aktarılan Kişisel Veriler:** `ApplicationDbContext` içindeki tüm ilişkisel tablolar (kullanıcı, doğum tarihi, İÜ e-posta, parola özeti, sözleşme onayları, oturum/IP kayıtları, ilanlar, mesajlar/ek üst verileri, ödünç işlemler, şikâyet/engelleme, push tokenları ve kuyruklar).
- **Aktarım Amacı:** Uygulamanın birincil ilişkisel PostgreSQL veritabanı barındırma ve 6 saatlik PITR / manuel snapshot (10 Aralık 2026) kurtarma altyapısı.
- **Roller:** Vefalaş = **Veri Sorumlusu**; Databricks, Inc. = **Veri İşleyen**.
- **Mevcut DPA ve KVKK m. 9 Durumu:** Databricks DPA (GDPR / EU SCC) MCSA'ya atıfla geçerlidir; ancak Türk KVKK Standart Sözleşmesi (Modül 2) imzalanmamış ve Kurum'a bildirilmemiştir.

---

## 3. Karşılaştırmalı Özet Tablo

| Sağlayıcı | Sözleşme Tarafı | Merkez Ülke | Depolama Bölgesi | İşleme / Destek Ülkeleri | Veri İşleme Rolü | Aktarılan Kişisel Veriler | Mevcut DPA | KVKK m. 9 Eksiği |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Neon (Veritabanı)** | Databricks, Inc. | ABD | Almanya (`aws-eu-central-1`) | Almanya + ABD (destek/Grafana Labs) | Veri İşleyen | Tüm ilişkisel DB tabloları (kimlik, doğum tarihi, İÜ e-posta, mesaj, ilan, IP) | Databricks DPA (GDPR/SCC) | KVKK Modül 2 imzalanmadı & bildirilmedi |
| **Microsoft Azure** | Microsoft Ireland Operations Limited | İrlanda (Ana: ABD) | Fransa (`France Central`) | AB/AEA + sınırlı küresel destek | Veri İşleyen | API trafiği, tüm uygulama/medya verileri (EXIF temiz), loglar | Microsoft DPA (GDPR/EUDB) | KVKK Modül 2 imzalanmadı & bildirilmedi |
| **Brevo** | Sendinblue SAS | Fransa | AB (OVH Fransa/Almanya, GCP Belçika) | AB + küresel destek/alt işleyenler | Veri İşleyen | Ad-soyad, İÜ e-posta, konu, OTP kodu | Terms Appendix 3 (GDPR DPA) | KVKK Modül 2 imzalanmadı & bildirilmedi |
| **Expo** | 650 Industries, Inc. | ABD | ABD (AWS / GCP) | ABD + küresel alt işleyenler | Veri İşleyen (Push) | `ExpoPushToken`, minimize bildirim metni, deep-link ID | Terms & Privacy (DPF/GDPR) | KVKK Modül 2 imzalanmadı & bildirilmedi |
| **Google Firebase (FCM)** | Google Ireland Limited / Google LLC | İrlanda / ABD | Küresel (bölge sabit değil) | ABD + küresel Google ağı | Veri İşleyen / Dolaylı Alıcı | Android push token, minimize bildirim metni (Expo üzerinden) | Firebase DPA (GDPR/DPF/SCC) | Doğrudan vs. dolaylı aktarım rolü + KVKK SCC eksik |

---

## 4. Resmî Kaynaklar
- Microsoft Products and Services DPA & EU Data Boundary: `microsoft.com/licensing/docs/view/Microsoft-Products-and-Services-Data-Protection-Addendum-DPA`
- Brevo Terms of Service (Appendix 3 — DPA) & Data Storage Locations: `brevo.com/legal/termsofuse/`, `help.brevo.com`
- Expo Terms of Service, Privacy Policy & Subprocessors: `expo.dev/terms`, `expo.dev/privacy`, `expo.dev/security`
- Firebase Data Processing and Security Terms & Subprocessors: `firebase.google.com/terms/data-processing-terms`, `firebase.google.com/terms/subprocessors`
- Kişisel Verileri Koruma Kurumu (KVKK) m. 9 & Standart Sözleşmeler: `kvkk.gov.tr`
