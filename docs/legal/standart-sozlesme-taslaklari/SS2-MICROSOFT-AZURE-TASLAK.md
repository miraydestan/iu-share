# STANDART SÖZLEŞME TASLAĞI – MICROSOFT AZURE (MODÜL 2: VERİ SORUMLUSUNDAN VERİ İŞLEYENE)

> **TASLAK UYARISI:** Bu belge henüz imzalanmamıştır. KVKK tarafından `kvkk.gov.tr` adresinde yayımlanan resmî **"Standart Sözleşme – 2 (Veri Sorumlusundan Veri İşleyene)"** metninin ana maddeleri üzerinde hiçbir değişiklik yapılamaz. Bu taslak, resmî sözleşmenin eki niteliğindeki **Ek-1** ve **Ek-2** bilgilerini Vefalaş'ın gerçek teknik yapısına göre hazırlar. İmzadan önce `kvkk.gov.tr` üzerindeki güncel resmî Word/PDF şablonu ile birleştirilmeli ve hukuk danışmanı tarafından incelenmelidir. Microsoft'un kendi DPA belgesi (`Microsoft Products and Services DPA`) bu sözleşmeden ayrıdır ve bu sözleşmenin yerine geçmez.

---

## TARAFLAR (Resmî Şablon Girişi İçin)

- **Veri Aktaran (Veri Sorumlusu):**
  - **Adı Soyadı / Unvanı:** Miray Destan Yiğit *(gerçek kişi)*
  - **Adresi:** `[DOĞRULANACAK: Tebligata esas adres]`
  - **İletişim E-posta:** `vefalas.app@gmail.com`
  - **Yetkili İmzacı:** Miray Destan Yiğit *(İmza: [BOŞ])*

- **Veri Alıcısı (Veri İşleyen):**
  - **Ticari Unvanı:** Microsoft Ireland Operations Limited
  - **Adresi:** `[DOĞRULANACAK: One Microsoft Place, South County Business Park, Leopardstown, Dublin 18, İrlanda — resmi yazışmada teyit edilecek]`
  - **İrtibat / DPO Bilgisi:** `[DOĞRULANACAK]`
  - **Yetkili İmzacı ve Unvanı:** `[DOĞRULANACAK — İmza ve apostilli yetki belgesi eklenecek]`

---

## EK-1: AKTARIMA İLİŞKİN AYRINTILAR (TASLAK)

1. **İlgili Kişi Grubu / Grupları:** Vefalaş mobil ve web uygulamasının 18 yaşını doldurmuş ve İstanbul Üniversitesi e-posta adresine (`@ogr.iu.edu.tr`, `@istanbul.edu.tr`) sahip kayıtlı kullanıcıları.
2. **Aktarılan Kişisel Veri Kategorileri:**
   - Kimlik ve akademik profil verileri (ad-soyad, üniversite, isteğe bağlı fakülte, bölüm, sınıf, avatar görseli).
   - Doğum tarihi verisi (yalnızca 18 yaş kontrolü amacıyla; profilde gösterilmez ve loglanmaz).
   - İletişim verisi (İstanbul Üniversitesi e-posta adresi).
   - Hesap güvenliği, oturum ve ağ verileri (parola özeti, OTP özeti, yenileme jetonu özeti, `created_by_ip`, `requested_by_ip`, `UserId`, `TraceId`).
   - İlan, manuel konum metni, favori, sohbet mesajları, EXIF/GPS meta verisi temizlenmiş medya dosyaları (avatar, ilan görselleri, mesaj ekleri), ödünç işlem kayıtları, şikâyet ve engelleme kayıtları, Kullanım Koşulları kabul kayıtları.
   - *(Özel nitelikli kişisel veri kasten işlenmemekte ve aktarılmamaktadır.)*
3. **Aktarımın Hukuki Sebebi:** KVKK m. 5/2-c (sözleşmenin kurulması ve ifası), m. 5/2-e (hakkın tesisi, kullanılması ve korunması), m. 5/2-f (sistem ve işlem güvenliği meşru menfaati).
4. **Aktarımın Niteliği ve Sıklığı:** Sürekli ve düzenli nitelikte (API sunucusu istekleri ve bulut dosya depolama işlemleri sırasında otomatik aktarım).
5. **Aktarımın Amacı:** `Azure Container Apps` üzerinde backend API/SignalR uygulamasının çalıştırılması ve `Azure Blob Storage` (`France Central`, Fransa) üzerinde özel erişimli medya dosyalarının barındırılması.
6. **Saklama Süresi / Ölçütü:** API trafiği işlem süresince; Blob Storage üzerindeki avatar ve ilan görselleri hesap veya ilan silinene kadar (silme sonrası 7 günlük Soft Delete penceresi sonunda kalıcı olarak yok edilir); sohbet mesaj ekleri karşı tarafın sohbet bütünlüğü korunduğu sürece saklanır.
7. **Alt İşleyenler ve İşleme Bölgeleri:** Microsoft Online Services alt işleyen listesi (`learn.microsoft.com`). Birincil depolama bölgesi: **France Central (Fransa)**; istisnai küresel destek/bakım erişimi ABD veya diğer Microsoft destek merkezlerinden gerçekleşebilir.

---

## EK-2: TEKNİK VE İDARİ TEDBİRLER (TASLAK)

- Tüm API ve medya aktarımı TLS/HTTPS şifreli kanallar üzerinden gerçekleştirilir.
- Azure Blob Storage konteynerleri herkese kapalı özel erişimlidir; sohbet ekleri yalnızca ilgili sohbetin doğrulanmış katılımcılarına sunulur.
- Yüklenen görsellerdeki EXIF, GPS ve XMP meta verileri depolamaya yazılmadan önce sunucu tarafında otomatik olarak temizlenir.
- Üretim sırları ve bağlantı dizeleri Azure Container Apps Secrets (`secretRef`) üzerinden yönetilir.
- Uygulama loglarına OTP kodları, parolalar, doğum tarihi, tam e-posta adresleri ve e-posta gövdeleri yazılmaz.
- Microsoft tarafından sağlanan kurumsal güvenlik tedbirleri (ISO 27001, SOC 2, erişim kontrolü, şifreleme) Microsoft DPA kapsamında uygulanır.
