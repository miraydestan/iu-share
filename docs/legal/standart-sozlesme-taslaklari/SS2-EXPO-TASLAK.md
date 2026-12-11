# STANDART SÖZLEŞME TASLAĞI – EXPO (MODÜL 2: VERİ SORUMLUSUNDAN VERİ İŞLEYENE)

> **TASLAK UYARISI:** Bu belge henüz imzalanmamıştır. KVKK tarafından `kvkk.gov.tr` adresinde yayımlanan resmî **"Standart Sözleşme – 2 (Veri Sorumlusundan Veri İşleyene)"** metni ile birleştirilerek hukuk danışmanı incelemesine sunulmalıdır. Expo'nun standart Terms of Service ve Privacy Policy belgeleri bu sözleşmeden ayrıdır ve Türk KVKK m. 9/4 yerine geçmez.

---

## TARAFLAR (Resmî Şablon Girişi İçin)

- **Veri Aktaran (Veri Sorumlusu):**
  - **Adı Soyadı / Unvanı:** Miray Destan Yiğit *(gerçek kişi)*
  - **Adresi:** `[DOĞRULANACAK: Tebligata esas adres]`
  - **İletişim E-posta:** `vefalas.app@gmail.com`
  - **Yetkili İmzacı:** Miray Destan Yiğit *(İmza: [BOŞ])*

- **Veri Alıcısı (Veri İşleyen):**
  - **Ticari Unvanı:** 650 Industries, Inc. *(Expo / EAS)*
  - **Adresi:** `[DOĞRULANACAK: Palo Alto, California, ABD — tam sokak ve posta kodu teyit edilecek]`
  - **İrtibat / Gizlilik Birimi:** `[DOĞRULANACAK]`
  - **Yetkili İmzacı ve Unvanı:** `[DOĞRULANACAK — İmza ve apostilli yetki belgesi eklenecek]`

---

## EK-1: AKTARIMA İLİŞKİN AYRINTILAR (TASLAK)

1. **İlgili Kişi Grubu:** Vefalaş mobil uygulamasını kullanan ve anlık bildirim izni veren 18 yaşını doldurmuş kayıtlı kullanıcılar.
2. **Aktarılan Kişisel Veri Kategorileri:**
   - Cihaz / bildirim verisi: `ExpoPushToken`.
   - Bildirim içeriği (minimize edilmiş): Gönderen adı, ilan başlığı ve mesaj metni **içermeyen** jenerik bildirim başlık/gövdesi, bildirim kanalı (`ChannelId`), geçerlilik süresi (`TtlSeconds`) ve uygulama içi yönlendirme (`deep-link`) kimlikleri.
   - Uygulama güncelleme / EAS telemetrisi: Cihaz işletim sistemi ve güncelleme doğrulama belirteci.
   - *(Özel nitelikli kişisel veri aktarılmamaktadır.)*
3. **Aktarımın Hukuki Sebebi:** KVKK m. 5/2-c (talep edilen iletişim/ödünç bildirimlerinin iletilmesi kapsamında sözleşmenin ifası) ve m. 5/2-f (teslimat makbuzu takibi ve altyapı sürekliliği meşru menfaati).
4. **Aktarımın Niteliği ve Sıklığı:** Sürekli ve düzenli (`https://exp.host` API'si üzerinden bildirim gönderimi ve teslimat makbuzu kontrolü sırasında otomatik aktarım).
5. **Aktarımın Amacı:** iOS (Apple APNs) ve Android (Google FCM) cihazlara anlık bildirim yönlendirilmesi ve teslimat durumunun doğrulanması.
6. **Saklama Süresi / Ölçütü:** Expo, bildirim payload'ını Apple/Google'a ilettikten hemen sonra sildiğini; yalnızca bildirim yönlendirme için gerekli cihaz push tokenını tuttuğunu beyan etmektedir. Vefalaş tarafında tamamlanmış push kuyruğu kayıtları 14 gün sonunda otomatik silinir; hesap silmede push tokenlar derhâl silinir.
7. **Alt İşleyenler ve Sonraki Alıcılar:** Amazon Web Services (AWS — ABD), Google Cloud Platform (GCP), Cloudflare (ABD), Sentry (ABD) ve push teslimatı için sonraki alıcılar **Apple Inc. / Apple Distribution International Ltd. (APNs)** ile **Google LLC / Google Ireland Limited (FCM)**.

---

## EK-2: TEKNİK VE İDARİ TEDBİRLER (TASLAK)

- Harici push iletiminde `PushOutboxProcessor.BuildMinimizedPushText` ile sıkı veri minimizasyonu uygulanır: kullanıcı adları, ilan başlıkları ve mesaj içerikleri kesinlikle dışarı gönderilmez.
- Tüm API iletişimi HTTPS/TLS üzerinden gerçekleştirilir; `ExpoPush:AccessToken` ortam sırrı olarak korunur.
- Expo tarafından uygulanan AWS altyapı güvenliği, şifreleme ve erişim kontrolleri geçerlidir.
