# STANDART SÖZLEŞME TASLAĞI – BREVO (MODÜL 2: VERİ SORUMLUSUNDAN VERİ İŞLEYENE)

> **TASLAK UYARISI:** Bu belge henüz imzalanmamıştır. KVKK tarafından `kvkk.gov.tr` adresinde yayımlanan resmî **"Standart Sözleşme – 2 (Veri Sorumlusundan Veri İşleyene)"** metni ile birleştirilerek hukuk danışmanı incelemesine sunulmalıdır. Brevo'nun Genel Kullanım Koşulları ekindeki **Appendix 3 (GDPR DPA)** belgesi bu sözleşmeden ayrıdır ve Türk KVKK m. 9/4 yerine geçmez.

---

## TARAFLAR (Resmî Şablon Girişi İçin)

- **Veri Aktaran (Veri Sorumlusu):**
  - **Adı Soyadı / Unvanı:** Miray Destan Yiğit *(gerçek kişi)*
  - **Adresi:** `[DOĞRULANACAK: Tebligata esas adres]`
  - **İletişim E-posta:** `vefalas.app@gmail.com`
  - **Yetkili İmzacı:** Miray Destan Yiğit *(İmza: [BOŞ])*

- **Veri Alıcısı (Veri İşleyen):**
  - **Ticari Unvanı:** Sendinblue SAS *(Brevo)*
  - **Adresi:** `[DOĞRULANACAK: 9-17 rue Salneuve, 75017 Paris, Fransa — güncel sicil teyidi]`
  - **İrtibat / DPO Bilgisi:** `[DOĞRULANACAK]`
  - **Yetkili İmzacı ve Unvanı:** `[DOĞRULANACAK — İmza ve apostilli yetki belgesi eklenecek]`

---

## EK-1: AKTARIMA İLİŞKİN AYRINTILAR (TASLAK)

1. **İlgili Kişi Grubu:** Vefalaş'a kayıt olan veya parola sıfırlama talebinde bulunan 18 yaşını doldurmuş İstanbul Üniversitesi mensubu kullanıcılar.
2. **Aktarılan Kişisel Veri Kategorileri:**
   - Kimlik verisi: Ad-soyad.
   - İletişim verisi: İstanbul Üniversitesi e-posta adresi (`@ogr.iu.edu.tr`, `@istanbul.edu.tr`).
   - İşlem güvenliği verisi: E-posta konusu ve 6 haneli tek kullanımlık doğrulama/şifre sıfırlama kodu (OTP).
   - *(Özel nitelikli kişisel veri aktarılmamaktadır.)*
3. **Aktarımın Hukuki Sebebi:** KVKK m. 5/2-c (üyelik ve hesap doğrulama sürecinin ifası) ve m. 5/2-f (hesap ve sistem güvenliğini sağlama meşru menfaati).
4. **Aktarımın Niteliği ve Sıklığı:** Sürekli ve düzenli (her yeni kayıt doğrulama ve parola sıfırlama talebinde SMTP/TLS üzerinden aktarım).
5. **Aktarımın Amacı:** İşlemsel e-posta doğrulama ve parola sıfırlama OTP kodlarının kullanıcıya iletilmesi.
6. **Saklama Süresi / Ölçütü:** Vefalaş veritabanındaki OTP kayıtları 15 dakika geçerlidir ve süresi dolanlar otomatik temizlenir. Brevo tarafındaki SMTP gönderim loglarının saklama süresi sağlayıcı panel ayarları ve Brevo DPA hükümlerine tabidir (`[SAĞLAYICIDAN TEYİT EDİLECEK]`).
7. **Alt İşleyenler ve İşleme Bölgeleri:** OVH SAS (Fransa/Almanya), Google Cloud Platform (Belçika) ve Brevo DPA Ek'indeki destek/altyapı alt işleyenleri.

---

## EK-2: TEKNİK VE İDARİ TEDBİRLER (TASLAK)

- SMTP bağlantısı `StartTls` / `SslOnConnect` şifreli protokolü üzerinden yapılır (`MailKit`).
- SMTP kimlik bilgileri Azure Container Apps Secrets (`secretRef`) içinde tutulur.
- Vefalaş uygulama loglarına OTP kodları, tam e-posta adresleri ve e-posta gövdeleri yazılmaz.
- Sendinblue SAS tarafından uygulanan ISO/IEC 27001 ve teknik/idari güvenlik önlemleri geçerlidir.
