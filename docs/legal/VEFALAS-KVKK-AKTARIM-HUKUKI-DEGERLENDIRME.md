# VEFALAŞ – KVKK MADDE 9 YURT DIŞINA VERİ AKTARIMI HUKUKİ DEĞERLENDİRMESİ

**Hazırlanma Tarihi:** 11 Aralık 2026  
**Mevzuat Dayanağı:** 6698 sayılı Kişisel Verilerin Korunması Kanunu (**"KVKK"**) m. 9 (7499 sayılı Kanun ile değişik güncel metin) ve Kişisel Verilerin Yurt Dışına Aktarılmasına İlişkin Usul ve Esaslar Hakkında Yönetmelik.

---

## 1. Genel Hukuki Çerçeve (KVKK m. 9 Değerlendirmesi)

1. **Yeterlilik Kararı (KVKK m. 9/1):** Bu değerlendirme tarihi itibarıyla Kişisel Verileri Koruma Kurulu tarafından İrlanda, Fransa, Almanya, Belçika, ABD veya bu sağlayıcıların küresel altyapıları bakımından ilan edilmiş bir **yeterlilik kararı bulunmamaktadır.**
2. **Arızi Aktarım İstisnaları (KVKK m. 9/6):** Bulut barındırma (Azure), işlemsel e-posta gönderimi (Brevo), push bildirim yönlendirmesi (Expo/FCM) ve veritabanı barındırma (Neon) uygulamaların olağan işleyişi gereği **sürekli ve düzenli** niteliktedir. Yönetmelik uyarınca istisnai aktarım halleri (arızi açık rıza vb.) yalnızca tek seferlik/arızi aktarımlar için geçerli olup **sürekli hizmet sağlayıcı aktarımlarında hukuki dayanak olarak kullanılamaz.**
3. **Uygun Güvenceler ve Standart Sözleşme (KVKK m. 9/4):** Yeterlilik kararı bulunmadığından, sürekli aktarımlar için KVKK m. 9/4 kapsamında **Standart Sözleşme** imzalanması ve imzalandığı tarihten itibaren **5 iş günü içinde Kişisel Verileri Koruma Kurumu'na bildirilmesi** gerekmektedir. Sağlayıcıların kendi GDPR DPA belgeleri, AB Standart Sözleşme Maddeleri (EU SCC) veya EU-US DPF sertifikaları Türk hukukunda KVKK m. 9/4 yerine geçmez.

---

## 2. Sağlayıcı Bazlı Karar ve Gerekçeler

### 1. Microsoft Azure (`Microsoft Ireland Operations Limited`)
- **Karar:** **A — KVKK Standart Sözleşmesi gerekiyor.**
- **Uygun Sözleşme Tipi:** **Standart Sözleşme – 2 (Veri Sorumlusundan Veri İşleyene / Modül 2)**.
- **Gerekçe:** Vefalaş, API sunucusunu (`Azure Container Apps`) ve medya dosyalarını (`Azure Blob Storage`) sürekli olarak Microsoft Azure `France Central` bölgesinde barındırmaktadır. Vefalaş veri sorumlusu, Microsoft Ireland Operations Limited veri işleyendir. Microsoft'un mevcut DPA ve EU Data Boundary taahhütleri GDPR uyumu sağlasa da KVKK m. 9/4 kapsamındaki Türk Standart Sözleşmesinin yerini tutmaz. Microsoft kurumsal/destek kanalları üzerinden KVKK Standart Sözleşmesi talebi alınabildiğinden Azure Portal üzerinden resmi başvuru yapılmalıdır.

### 2. Brevo (`Sendinblue SAS`)
- **Karar:** **A — KVKK Standart Sözleşmesi gerekiyor.**
- **Uygun Sözleşme Tipi:** **Standart Sözleşme – 2 (Veri Sorumlusundan Veri İşleyene / Modül 2)**.
- **Gerekçe:** Vefalaş, her yeni üyelik doğrulamasında ve şifre sıfırlama talebinde ad-soyad, İÜ e-posta adresi ve OTP kodunu sürekli olarak Fransa merkezli Sendinblue SAS'a (AB sunucularına) aktarmaktadır. Sendinblue SAS'ın Terms Appendix 3 GDPR DPA'sı Türk KVKK m. 9/4 yerine geçmez. Sendinblue SAS'ın bireysel/düşük hacimli hesaplarla KVKK Standart Sözleşmesi imzalayıp imzalamayacağı kendilerinden yazılı olarak teyit edilmelidir.

### 3. Expo (`650 Industries, Inc.`)
- **Karar:** **A — KVKK Standart Sözleşmesi gerekiyor.**
- **Uygun Sözleşme Tipi:** **Standart Sözleşme – 2 (Veri Sorumlusundan Veri İşleyene / Modül 2)**.
- **Gerekçe:** Vefalaş, `https://exp.host` üzerinden sürekli olarak `ExpoPushToken`, minimize edilmiş bildirim metni ve deep-link kimliklerini ABD merkezli 650 Industries, Inc. altyapısına aktarmaktadır. Mevcut Expo Terms/Privacy/DPF taahhütleri KVKK m. 9/4 yerine geçmez. Ayrıca Expo'nun push bildirimlerini Apple APNs ve Google FCM'e yönlendirmesi nedeniyle aktarım zincirindeki sonraki alıcılar Ek-1'de açıkça belirtilmelidir.

### 4. Google Firebase / Firebase Cloud Messaging (`Google Ireland Limited / Google LLC`)
- **Karar:** **C — Aktarım için farklı bir hukuki değerlendirme gerekiyor.**
- **Gerekçe:** Mevcut teknik mimaride Vefalaş backend'i doğrudan Google FCM API'sine bağlanmamakta; bildirimleri **Expo Push Service** üzerinden dolaylı olarak göndermektedir. Bu nedenle:
  1. Google FCM'in Expo'nun **alt işleyeni / sonraki alıcısı** mı (Modül 3: Expo → Google), yoksa `google-services.json` ve Android cihaz token kaydı sebebiyle Vefalaş ile doğrudan ilişkili bir **Veri İşleyen / Bağımsız Veri Sorumlusu** mu sayılacağı avukat incelemesi gerektirir.
  2. Google'ın bireysel geliştiricilerle Türk KVKK Standart Sözleşmesi imzalamadığı bilinen pratik bir engel olduğundan, hem Expo'nun alt-aktarım zinciri hem de Google'ın kendi DPA/hizmet şartları çerçevesinde nasıl konumlanacağı hukuk danışmanıyla netleştirilmelidir.

### 5. Neon (`Databricks, Inc.`)
- **Karar:** **A — KVKK Standart Sözleşmesi gerekiyor.**
- **Uygun Sözleşme Tipi:** **Standart Sözleşme – 2 (Veri Sorumlusundan Veri İşleyene / Modül 2)**.
- **Gerekçe:** Vefalaş'ın tüm kullanıcı, doğum tarihi, ilan, mesaj, ödünç işlem ve oturum verileri sürekli olarak Neon (`aws-eu-central-1`, Frankfurt, Almanya) üzerinde barındırılmaktadır. Sözleşme tarafı ABD merkezli **Databricks, Inc.**'tir. Databricks DPA ve EU SCC'ler Türk KVKK m. 9/4 yerine geçmez; Modül 2 imzalanması ve 5 iş günü içinde KVKK'ya bildirilmesi gerekir.

---

## 3. Özet Karar Tablosu

| Sağlayıcı | Karar Kodu | Önerilen Mekanizma | Hukuki Durum |
| :--- | :---: | :--- | :--- |
| **Neon (`Databricks, Inc.`)** | **A** | KVKK Standart Sözleşme – 2 (Veri Sorumlusundan Veri İşleyene) | İmza ve Kurum bildirimi bekliyor |
| **Microsoft Azure** | **A** | KVKK Standart Sözleşme – 2 (Veri Sorumlusundan Veri İşleyene) | İmza ve Kurum bildirimi bekliyor |
| **Brevo** | **A** | KVKK Standart Sözleşme – 2 (Veri Sorumlusundan Veri İşleyene) | İmza ve Kurum bildirimi bekliyor |
| **Expo** | **A** | KVKK Standart Sözleşme – 2 (Veri Sorumlusundan Veri İşleyene) | İmza ve Kurum bildirimi bekliyor |
| **Google Firebase (FCM)** | **C** | Dolaylı aktarım (Expo üzerinden) / Rol ayrımı ve Google tutumu değerlendirmesi | Avukat incelemesi ve sağlayıcı teyidi bekliyor |
