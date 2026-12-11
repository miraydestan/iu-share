# VEFALAŞ – NEON VERİTABANI VE BREVO SMTP DOĞRULAMA RAPORU

**Hazırlanma Tarihi:** 11 Aralık 2026  
**Amaç:** Vefalaş'ın gerçek üretim veritabanı sağlayıcısı olan **Neon**'un (Azure PostgreSQL yerine kullanılan altyapı) KVKK m. 9 kapsamında eksiksiz değerlendirilmesi ve Brevo üretim SMTP yapılandırmasının güvenli kanıtlarla doğrulanması.

> **Kapsam Kısıtı:** Gizli anahtarlar, bağlantı dizeleri, parolalar ve tokenlar bu rapora yazılmamıştır. Mevcut hukuki metinlere (`KVKK-AYDINLATMA-METNI.md`, `GIZLILIK-POLITIKASI.md`, `KULLANIM-KOSULLARI.md`), uygulama koduna, veritabanına, migration dosyalarına ve Azure kaynaklarına dokunulmamıştır.

---

## 1. Mevcut KVKK Belgelerinde Neon'un Durumu

- **Eksiklik Tespiti:** Önceki aşamada oluşturulan [VEFALAS-VERI-AKTARIM-ENVANTERI.md](file:///c:/Users/M%C4%B0RAY/Desktop/iu-marketplace/docs/legal/VEFALAS-VERI-AKTARIM-ENVANTERI.md) ve [VEFALAS-KVKK-AKTARIM-HUKUKI-DEGERLENDIRME.md](file:///c:/Users/M%C4%B0RAY/Desktop/iu-marketplace/docs/legal/VEFALAS-KVKK-AKTARIM-HUKUKI-DEGERLENDIRME.md) dosyalarında Neon yalnızca kısa bir **"Ek Not"** olarak yer almış; ana sağlayıcı incelemelerinde ve özet karşılaştırma tablolarında yer almamıştı. Ayrıca Neon için ayrı bir Standart Sözleşme taslağı henüz oluşturulmamıştır.
- Bu raporla birlikte Neon, envanter ve hukuki değerlendirme tablolarına tam kapsamlı olarak eklenmiştir.

---

## 2. Neon Üretim Bağlantı Yapılandırması (Güvenli Doğrulama)

- **Kod ve Yapılandırma Kanıtı:**
  - Backend (`ApplicationDbContext.cs`, `Npgsql`) bağlantı dizesini `ConnectionStrings:DefaultConnection` anahtarından okumaktadır.
  - Repository içindeki `appsettings.json` (`"DefaultConnection": ""`) ve `backend/.env` dosyaları üretim bağlantı dizesini içermez; üretim ortamında bağlantı dizesi **Azure Container Apps (`France Central`)** ortam değişkenleri / `secretRef` üzerinden enjekte edilmektedir.
  - Doğrulanmış üretim altyapı envanterine göre üretim PostgreSQL veritabanı **Azure PostgreSQL değil**, **Neon (`aws-eu-central-1`, Frankfurt, Almanya)** üzerinde barındırılmaktadır.

---

## 3. Brevo Production SMTP Doğrulaması (Güvenli Kanıtlar)

- **Kod Tabanı Kanıtı:**
  - `SmtpEmailSender.cs` (`MailKit`) sağlayıcıya özgü sabit kodlanmış bir host içermez; `Email:Provider = "Smtp"`, `Email:SmtpHost`, `Email:SmtpPort` (varsayılan `587`), `Email:SecurityMode` (`StartTls`), `Email:Username` ve `Email:Password` ayarlarını okur.
  - `appsettings.json` içinde `Provider: "Console"` ve `SmtpHost: ""` bırakılmıştır; `backend/.env` dosyasında da üretim SMTP hostu yer almamaktadır.
  - `AuthFoundationTests.cs:200` içinde `SmtpHost = "smtp-relay.brevo.com"` yer almaktadır; **ancak tek başına bir birim testindeki bu dize üretim bağlantısının kesin kanıtı olarak kabul edilmemiştir.**
- **Üretim Doğrulama Durumu:**
  - `backend/README.md` (satır 63–64) ve `backend/.env.example` (satır 28–39) üretim ortamında `Email__Provider=Smtp` ve Azure Container Apps `secretRef` zorunluluğunu belgelemektedir.
  - Önceki teknik envanterde Brevo SMTP/OTP entegrasyonunun kurulduğu ve gerçek e-posta testinin başarıyla yapıldığı teyit edilmiştir; ancak üretim `Email__SmtpHost` değerinin (`smtp-relay.brevo.com` vb.) Azure Container Apps secret yapılandırması içinde bulunduğu ve repo dışından yönetildiği not edilmelidir.

---

## 4. Neon Sözleşme Tarafı, Bölge, Yedekleme ve Alt İşleyenler

- **Sözleşme Yapılan Tüzel Kişilik:** **Databricks, Inc.** *(Neon, LLC'nin ana şirketi; sözleşme çerçevesi: Neon Platform Terms + Databricks Master Cloud Services Agreement [MCSA] + Databricks DPA)*.
- **Şirketin Bulunduğu Ülke:** Amerika Birleşik Devletleri.
- **Verilerin Depolandığı Bölge:** **AWS Europe Central 1 (`aws-eu-central-1`, Frankfurt, Almanya)**. Neon proje bölgesi oluşturulduktan sonra sabittir; Postgres veritabanı ve dalları (branches) bu bölgede tutulur.
- **Yedekleme, PITR ve Snapshot Durumu:**
  - **6 saatlik** Point-in-Time Recovery (PITR) penceresi mevcuttur.
  - **10 Aralık 2026** tarihli, süresiz saklanan bir adet manuel snapshot bulunmaktadır; otomatik periyodik snapshot takvimi yoktur.
  - Hesap silme işlemi canlı tablolardaki verileri pasifleştirir/temizler; ancak **10 Aralık 2026 tarihli manuel snapshot içindeki veriler otomatik olarak silinmez**.
- **Destek Erişimi ve Alt İşleyenler:**
  - **Birincil Altyapı Alt İşleyeni:** **Amazon Web Services, Inc. (AWS)** — Frankfurt veri merkezi (`aws-eu-central-1`).
  - **Ek Alt İşleyenler:** `Neon Platform Terms` uyarınca Databricks'in standart alt işleyen listesine ek olarak altyapı izleme/hizmetleri için **Grafana Labs (ABD)** yer alır. Küresel teknik destek erişimi kapsamında ABD merkezli personel/sistemlerin sınırlı erişimi söz konusu olabilir.
- **Veri İşleme Rolü:** Vefalaş = **Veri Sorumlusu**; Databricks, Inc. (Neon) = **Veri İşleyen**.

---

## 5. Neon Üzerinden İşlenen Kişisel Veri Kategorileri (`ApplicationDbContext.cs`)

Vefalaş'ın tüm ilişkisel veritabanı tabloları (22 `DbSet` varlığı) Neon üzerinde tutulmaktadır:
1. **Kullanıcı ve Kimlik/Doğum Tarihi (`Users`):** Ad-soyad, doğum tarihi (`birth_date`), İÜ e-posta adresi, parola özeti (`PasswordHash`), fakülte, bölüm, sınıf, avatar URL'si, doğrulama/kilitlenme ve soft-delete (`DeletedAtUtc`) alanları.
2. **Sözleşme Onayları (`UserTermsAcceptances`):** Kabul edilen Kullanım Koşulları sürümü ve zaman damgası.
3. **Güvenlik ve Oturum (`RefreshTokens`, `EmailVerificationTokens`, `PasswordResetTokens`):** Özetlenmiş jetonlar/OTP'ler, `created_by_ip` ve `requested_by_ip` IP adresleri.
4. **İlan ve Etkileşim (`Listings`, `ListingImages`, `Favorites`):** İlan metinleri, manuel konum metni, fiyat/süre, görsel depolama anahtarları ve favoriler.
5. **Mesajlaşma (`Conversations`, `Messages`, `MessageAttachments`):** Sohbet katılımcıları, mesaj içerikleri, ek dosya üst verileri ve okundu/silindi zaman damgaları.
6. **Ödünç İşlemler (`BorrowRequests`, `BorrowTransactions`):** Talep, yanıt, teslim yeri, tarih ve işlem notları.
7. **Güvenlik ve Bildirim (`UserBlocks`, `ContentReports`, `Notifications`, `UserPushTokens`, `UserNotificationPreferences`, `PushOutbox`, `PushDeliveries`, `NotificationFanoutJobs`, `MediaDeletionOutbox`):** Engellemeler, şikâyetler, push tokenları ve bildirim/silme kuyrukları.

---

## 6. Neon DPA Değerlendirmesi ve KVKK m. 9 Mekanizması

- **Mevcut DPA:** `Databricks Data Processing Addendum (DPA)` (MCSA'ya atıfla geçerli; GDPR uyumu, 72 saat ihlal bildirimi, alt işleyen itiraz hakkı ve AB Standart Sözleşme Maddeleri [EU SCC] içerir) + `Neon Platform Terms` ekleri.
- **KVKK m. 9 Değerlendirmesi:**
  - Almanya/AB ve ABD bakımından KVKK m. 9/1 kapsamında ilan edilmiş bir **yeterlilik kararı yoktur**.
  - Veritabanı barındırma sürekli ve düzenli bir aktarım olduğundan KVKK m. 9/6 arızi istisnalarına dayanılamaz.
  - Databricks DPA / EU SCC belgeleri **KVKK Standart Sözleşmesi yerine geçmez**.
- **Sonuç (Karar A):** Neon için **KVKK Standart Sözleşme – 2 (Veri Sorumlusundan Veri İşleyene / Modül 2)** imzalanması ve **5 iş günü içinde Kişisel Verileri Koruma Kurumu'na bildirilmesi** gerekmektedir. Henüz **Databricks, Inc.** ile KVKK Modül 2 imzalandığına dair doğrulanmış bir kabul bilgisi yoktur.

---

## 7. Diğer Sağlayıcılarla Veri Aktarım Zinciri

```text
Mobil Uygulama (React Native / Expo)
   │  (TLS/HTTPS)
   ▼
Microsoft Azure Container Apps (France Central, Fransa)
   ├──► Neon PostgreSQL / Databricks, Inc. (aws-eu-central-1, Frankfurt, Almanya)
   │       └── Alt İşleyenler: AWS (Frankfurt), Grafana Labs (ABD)
   ├──► Microsoft Azure Blob Storage (France Central, Fransa) [EXIF temizlenmiş medya]
   ├──► Brevo / Sendinblue SAS (SMTP, AB altyapısı: OVH FR/DE, GCP BE) [OTP e-postaları]
   └──► Expo Push Service / 650 Industries, Inc. (ABD - AWS/GCP) [Minimize edilmiş push]
           ├──► Google FCM (Google Ireland / Google LLC — küresel)
           └──► Apple APNs (Apple Distribution Int. / Apple Inc. — küresel)
```
