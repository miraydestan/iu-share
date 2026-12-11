# VEFALAŞ – KVKK STANDART SÖZLEŞME EKSİKLERİ VE DOĞRULANACAK BİLGİLER

**Hazırlanma Tarihi:** 11 Aralık 2026

Bu belge, **KVKK m. 9/4** kapsamında Standart Sözleşme imzalanabilmesi için hem **Vefalaş (Veri Aktaran)** hem de **Hizmet Sağlayıcılar (Veri Alıcısı)** tarafında henüz eksik olan veya dışarıdan teyit edilmesi gereken bilgi ve belgeleri listeler.

---

## 1. Veri Aktaran (Vefalaş) Tarafında Eksik / Tamamlanacak Bilgiler

- **Tebligata Esas Adres:** Miray Destan Yiğit (şahıs olarak işleten gerçek kişi) için Standart Sözleşme metninde ve Ek-1'de yer alacak resmî tebligat adresi.
- **KEP / Resmî İletişim Kanalı:** KVKK Bildirim Modülü veya KEP üzerinden bildirim yapılacaksa aktif KEP adresi / e-Devlet doğrulaması.
- **Kimlik ve İmza Beyannamesi:** Gerçek kişi veri sorumlusunun T.C. kimlik / imza beyannamesi (noter onaylı imza beyannamesi veya e-İmza).
- **Veri Sorumlusu İrtibat Kişisi Bilgileri:** Standart Sözleşme Ek-1'de yazılacak irtibat kişisi adı-soyadı, telefon ve e-posta bilgisi (`vefalas.app@gmail.com`).

---

## 2. Hizmet Sağlayıcılar (Veri Alıcıları) Tarafında Doğrulanacak Bilgiler

Her sağlayıcı için aşağıdaki alanlar taslaklarda `[DOĞRULANACAK]` olarak boş bırakılmıştır ve sağlayıcının yazılı yanıtıyla doldurulmalıdır:

1. **Microsoft Ireland Operations Limited (Azure):**
   - Resmî tebligat adresi ve sicil numarası (One Microsoft Place, South County Business Park, Leopardstown, Dublin 18 — resmi yazışmada teyit edilmeli).
   - Standart Sözleşmeyi imzalayacak yetkili kişi adı, soyadı, unvanı ve **noter onaylı/apostilli imza yetki belgesi** (imza sirküleri / power of attorney).
   - Bireysel / Pay-As-You-Go Azure aboneliği için KVKK Standart Sözleşmesi imza kanalının teyidi.

2. **Sendinblue SAS (Brevo):**
   - Güncel ticari sicil adresi (9-17 rue Salneuve, 75017 Paris, Fransa — güncel sicil teyidi) ve KEP/e-posta iletişim noktası.
   - İmza yetkilisinin adı, unvanı ve **apostilli/noter onaylı yetki belgesi** (ve varsa Türkçe tercümesi).
   - Bireysel geliştirici hesabıyla KVKK Modül 2 imzalayıp imzalamayacağının yazılı teyidi.

3. **650 Industries, Inc. (Expo):**
   - Tam şirket adresi (Palo Alto, CA — tam sokak/posta kodu teyidi) ve DPO/gizlilik irtibat kişisi.
   - İmza yetkilisinin adı, unvanı ve **apostilli/noter onaylı yetki belgesi**.
   - Bireysel/ücretsiz veya standart EAS planında KVKK Modül 2 imzalayıp imzalamayacağının yazılı teyidi.

4. **Google Firebase / FCM (`Google Ireland Limited / Google LLC`):**
   - Expo üzerinden dolaylı aktarımın Modül 3 (Expo → Google) kapsamında mı yoksa doğrudan Vefalaş → Google kapsamında mı ele alınacağının hukuken netleştirilmesi.
   - Google'ın bireysel geliştiricilerle KVKK Standart Sözleşmesi imzalayıp imzalamadığına dair yazılı yanıt.

---

## 3. Avukat İncelemesi Gereken Hukuki Konular

1. **Bireysel / Küçük Ölçekli Geliştirici vs. Global Sağlayıcılar:** Brevo, Expo, Google ve Apple gibi küresel sağlayıcıların şahıs olarak faaliyet gösteren bireysel bir geliştiriciyle KVKK Standart Sözleşmesi (Modül 2) imzalamayı reddetmesi hâlinde izlenecek hukuki strateji (ör. AB/Türkiye merkezli alternatif sağlayıcıya geçiş, mevcut mimaride risk değerlendirmesi).
2. **Expo → Apple APNs / Google FCM Zinciri:** Expo Push Service üzerinden yapılan dolaylı push bildirim aktarımında Apple ve Google'ın rolünün (alt işleyen mi, bağımsız veri sorumlusu mu) KVKK m. 9/4 çerçevesinde değerlendirilmesi.
3. **Şahıs İşletimi ve Ev Adresi Gizliliği:** Gerçek kişi veri sorumlusunun kamuya açık Aydınlatma Metni'nde ev adresini yayımlamadan Tebliğ m. 5'e uygun başvuru kanalının (ör. KEP veya sanal/iş tebligat adresi) nasıl kurgulanacağı.
4. **Süresiz / Belirsiz Saklama Kayıtları:** Hesap silme sonrası korunan geçmiş ödünç işlem, şikâyet, Kullanım Koşulları kabul kayıtları ve 10 Aralık 2026 tarihli manuel Neon snapshot için azami saklama/imha politikasının hukuken netleştirilmesi.
