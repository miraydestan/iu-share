# VEFALAŞ – KVKK ÜÇÜNCÜ AŞAMA: HUKUKİ BULGULARIN DÜZELTİLMESİ, YAYIN ENGELLERİNİN AYRILMASI VE SAĞLAYICI İLETİŞİM HAZIRLIĞI

**Hazırlanma Tarihi:** 11 Aralık 2026  
**Veri Sorumlusu:** Miray Destan Yiğit *(şahıs olarak işleten gerçek kişi)*  
**Kapsam:** Birinci ve ikinci aşama denetim bulguları ile Neon incelemesinin düzeltilmiş sentezi, yayın engellerinin ayrılması ve sağlayıcılara gönderilecek İngilizce iletişim taslakları.

> **Önemli Kısıt:** Bu aşamada mevcut hukuki belgelere (`KVKK-AYDINLATMA-METNI.md`, `GIZLILIK-POLITIKASI.md`, `KULLANIM-KOSULLARI.md`), uygulama koduna, veritabanına, migration dosyalarına ve Azure kaynaklarına dokunulmamıştır. Hiçbir sözleşme imzalanmamış ve onayınız olmadan hiçbir e-posta gönderilmemiştir.

---

## 1. Sağlayıcı Tüzel Kişilikleri ve Neon Sözleşme Yapısı (Teyit Bekleyen Bilgiler)

Aşağıdaki tüzel kişilikler kamuya açık sağlayıcı dokümanlarından tespit edilmiş olup, **Vefalaş'ın kendi hesap ve abonelik sözleşmeleri bakımından sağlayıcılardan yazılı teyit bekleyen bilgilerdir** (henüz kesin sözleşme tarafı olarak doğrulanmamıştır):

- **Microsoft Azure:** Kamuya açık EMEA/Türkiye bulut şartlarında `Microsoft Ireland Operations Limited` (İrlanda) görülmektedir; bireysel/Pay-As-You-Go Vefalaş aboneliğinin kesin sözleşme tarafı Azure Portal / Microsoft yanıtıyla teyit edilmelidir.
- **Neon:** Kamuya açık dokümanlarda `Neon Platform Terms` (ürün eki), `Databricks Master Cloud Services Agreement (MCSA)` ve `Databricks DPA` ayrı belgeler olarak yer almakta ve `Databricks, Inc.` (ABD) ana şirket olarak görülmektedir. Ancak **Vefalaş'ın kendi Neon hesabının** `Databricks, Inc.` mi yoksa eski `Neon, Inc. / Neon, LLC` şartları altında mı olduğu hesap sözleşmesinden ve sağlayıcıdan teyit edilmelidir.
  - **Depolama vs. Şirket/Alt İşleyen Ayrımı:** Veritabanı verileri `aws-eu-central-1` (**Frankfurt, Almanya**) bölgesinde depolanmaktadır. Kamuya açık dokümanlara göre **Amazon Web Services, Inc. (AWS)** Frankfurt veri merkezi altyapı alt işleyeni, **Grafana Labs (ABD)** ise `Neon Platform Terms` kapsamında eklenen altyapı izleme alt işleyeni olarak görünmektedir; kesin alt işleyen listesi ve destek erişim ülkeleri sağlayıcıdan teyit edilmelidir.
- **Brevo:** Kamuya açık Genel Kullanım Koşullarında `Sendinblue SAS` (Paris, Fransa) ve **Appendix 3 (GDPR DPA)** yer almaktadır; hesabın bağlı olduğu tüzel kişilik sağlayıcıdan teyit edilmelidir.
- **Expo:** Kamuya açık `expo.dev/terms` belgesinde `650 Industries, Inc.` (ABD) görülmektedir; Vefalaş hesabının sözleşme tarafı sağlayıcıdan teyit edilmelidir.

---

## 2. KEP Adresi, Bildirim Kanalları ve İlgili Kişi Başvuruları

- **Standart Sözleşme Bildirimi (Yönetmelik m. 14/5):** İmzalanan Standart Sözleşmenin 5 iş günü içinde KVKK Kurumuna bildirilmesinde **KEP zorunlu değildir.** Mevzuatta birbirinden ayrı üç bildirim seçeneği vardır:
  1. **Standart Sözleşme Bildirim Modülü** *(kvkk.gov.tr üzerinden çevrim içi)*,
  2. **Kayıtlı Elektronik Posta (KEP)**,
  3. **Fiziki başvuru** *(elden veya posta ile)*.
- **İlgili Kişi Başvuruları (Tebliğ m. 5):**
  - Normal e-posta ile başvuru yapılabilmesi, Tebliğ m. 5/1 uyarınca **daha önce veri sorumlusuna bildirilmiş ve veri sorumlusunun sisteminde kayıtlı bulunan elektronik posta adresi** kullanılması şartına bağlıdır (Vefalaş'ta bu, kullanıcının kayıtlı/doğrulanmış İÜ e-postası üzerinden `vefalas.app@gmail.com` adresine başvurması anlamına gelir).
  - Tebliğ m. 5/2 gereğince başvuruda **tebligata esas yerleşim yeri veya iş yeri adresi** bilgisinin yer alması gerekir.
  - Kişisel ev adresinin kamuya açık yayımlanmasının zorunlu olduğu iddia edilmemektedir; veri sorumlusu için hem yazılı başvurularda hem Standart Sözleşmede kullanılabilecek **hukuken geçerli adres çözümü teyit bekleyen konu** olarak bırakılmıştır.
- **Sonuç:** **KEP adresi bulunmaması otomatik bir yayın engeli değildir.**

---

## 3. Expo – Google – Apple Veri İşleme Faaliyetleri ve KVKK m. 9/8 Değerlendirmesi

Bu bölümdeki roller ve sözleşme gereksinimleri **henüz kesinleşmiş hukuki sonuçlar değildir**; sağlayıcı yanıtı ve avukat incelemesi gerektirmektedir:

### 3.1. Expo Push Service ve EAS Updates Ayrımı
- **Expo Push Service (`https://exp.host`):** Backend (`PushOutboxProcessor.cs`) bildirim gönderimi ve makbuz takibi için `ExpoPushToken`, aktör adı/ilan başlığı/mesaj içeriği **içermeyen** jenerik başlık-gövde ve deep-link kimliklerini iletir.
- **EAS Updates / İstemci Telemetrisi:** Mobil uygulama derleme ve güncelleme altyapısı kapsamında cihaz işletim sistemi ve güncelleme doğrulama belirteçleri gibi teknik veriler işlenebilmektedir. Bu iki faaliyet farklı veri akışları olarak ayrı ayrı değerlendirilmelidir.

### 3.2. Alt İşleyenler ile Sonraki Alıcıların Ayrılması
- **Alt İşleyenler (Sub-processors):** Expo'nun kendi bulut ve operasyon altyapısını işletmek için kullandığı üçüncü taraflardır (kamuya açık 30 Kasım 2026 listesinde AWS, Cloudflare, Datadog vb. yer alır).
- **Sonraki Alıcılar (Onward Recipients):** Expo Push Service üzerinden gelen bildirimin nihai cihazlara ulaştırılması için verinin yönlendirildiği **Google FCM** (Android) ve **Apple APNs** (iOS) ekosistemleridir.

### 3.3. KVKK m. 9/8 ve Google / Apple Rolleri
- **KVKK m. 9/8:** Yurt dışına aktarılan kişisel verilerin sonraki aktarımlarında da KVKK m. 9 güvencelerinin sağlanması gerekir. Ancak bu durum, her sonraki alıcı için **otomatik ve kesin olarak ayrı bir Standart Sözleşme Modül 2 imzalanması gerektiği** şeklinde kesin hükme bağlanmamıştır.
- **Google FCM (`Google Ireland Limited / Google LLC`):** Doğrudan mı dolaylı mı aktarım sayılacağı, `google-services.json` entegrasyonundaki hukuki rolü (veri işleyen veya başka bir statü), işleme ülkesi ve sonraki aktarım güvenceleri sağlayıcıdan yazılı olarak sorulmalı ve avukat tarafından değerlendirilmelidir.
- **Apple APNs (`Apple Distribution International Ltd. / Apple Inc.`):** Apple'ın APNs için geleneksel DPA sunmaması tek başına Apple'ı "bağımsız veri sorumlusu" olarak kesinleştirmek için yeterli kabul edilmemelidir. Apple ve Google'ın push ekosistemindeki kesin hukuki rolleri ile ayrı sözleşme gerekip gerekmediği **hukuki değerlendirme gerektiren konu** olarak işaretlenmiştir.

---

## 4. Yetki Belgeleri Hakkında Not

İmzalanacak Standart Sözleşmelerde veri alıcısı olan yabancı şirketlerin imza yetkisini kanıtlayan belgelerin hangi biçimde kabul edileceği (imza sirküleri, vekâletname vb.) ile **noter onayı, apostil şerhi veya Türkçe tercüme** gerekip gerekmediği kesin zorunluluk olarak varsayılmamalı; sağlayıcıların kendi prosedürleri üzerinden yazılı olarak sorulmalı ve Kurum bildirim usulü bakımından hukuk danışmanıyla netleştirilmelidir.

---

## 5. Yayın Engellerinin Kategorize Edilmiş Listesi

### A. Gerçek Hukuki Engeller
1. Sürekli nitelikteki yurt dışı veri aktarımları için KVKK m. 9/4 kapsamında uygun güvencenin (Standart Sözleşme ve 5 iş günü içinde Kurum bildirimi veya hukuken geçerli alternatif çözüm) henüz tesis edilmemiş olması.

### B. Sözleşme ve Sağlayıcı Teyidi Bekleyen Hususlar
1. **Microsoft, Neon/Databricks, Brevo ve Expo:** Hesap sözleşmelerindeki kesin tüzel kişilikler, bireysel/gerçek kişi veri sorumlusu hesabıyla Modül 2 imzalayıp imzalayamayacakları, kabul edilen yetki belgesi biçimi (noter/apostil/tercüme gereksinimi dâhil), alt işleyenler ve sonraki aktarım zincirleri.
2. **Brevo:** Hesaptaki mevcut işlemsel e-posta logu ve önizleme saklama süresi.
3. **Google FCM / Apple APNs:** Doğrudan veya dolaylı aktarım statüsü, alıcı rolü, işleme ülkesi ve sonraki aktarım güvenceleri.
4. **Veri Sorumlusu Tebligat Adresi:** Kamuya açık ev adresi yayımlamadan kullanılabilecek hukuken geçerli adres çözümünün netleştirilmesi.

### C. Avukat İncelemesi Gereken Konular
1. Sağlayıcıların bireysel veri sorumlusuyla KVKK Modül 2 imzalamayı reddetmesi hâlinde izlenecek hukuki/teknik strateji.
2. Expo → Google FCM / Apple APNs sonraki aktarım zincirinde (KVKK m. 9/8) ayrı sözleşme gerekip gerekmediği ve tarafların kesin hukuki rolleri.
3. Hesap silme sonrası korunan geçmiş ödünç işlem, şikâyet, sözleşme onay kayıtları ve 10 Aralık 2026 tarihli manuel Neon snapshot için azami saklama ölçütleri.

### D. Teknik Olarak Tamamlanması Gereken İşler *(Yurt Dışı Aktarımından Ayrı)*
1. **18 Yaş Doğrulaması Teknik Bağımlılığı (`AddUserBirthDate` Migration):** Önceki aşamada oluşturulan `AddUserBirthDate` EF Core migration'ının üretim veritabanına uygulanması *(KVKK yurt dışı aktarım raporunun konusu değildir; 18 yaş kayıt kontrolünün teknik bağımlılığıdır ve bu görevde çalıştırılmamıştır)*.
2. Brevo panelinde işlemsel e-posta log saklama süresinin minimum süreye çekilmesi ve önizleme saklamanın kapatılması.
3. İkinci aşama denetiminde tespit edilen küçük teknik metin düzeltmelerinin (Expo birincil altyapısı ve Brevo log saklama notu) bir sonraki güncellemede belgelere yansıtılması.

### E. Yayından Sonra İzlenebilecek İyileştirmeler
1. İsteğe bağlı olarak KEP adresi edinilmesi.
2. Üretimde kapalı tutulan retention temizlik bayraklarının (`DryRun=true`, 30/90 gün) hukuki süreler kesinleşince devreye alınması.

---

## 6. Sağlayıcılara Gönderilecek İngilizce İletişim Taslakları (Onay Bekliyor)

> Aşağıdaki taslaklar yalnızca inceleme amaçlı hazırlanmıştır; onayınız olmadan hiçbir e-posta gönderilmeyecektir.

### 6.1. Microsoft Azure

```text
Subject: Inquiry Regarding Turkish KVKK Article 9(4) Standard Contract (Module 2) – Vefalaş ([Azure Subscription ID])

Dear Microsoft Privacy / Licensing Support Team,

I operate the mobile and web application "Vefalaş" as an individual (natural-person) data controller established in Türkiye (Istanbul University campus sharing platform), using Microsoft Azure (Azure Container Apps and Azure Blob Storage in France Central).

Under Article 9(4) of the Turkish Personal Data Protection Law No. 6698 ("KVKK"), we are evaluating executing the official Standard Contractual Clauses published by the Turkish Personal Data Protection Authority ("KVKK" – Module 2: Controller-to-Processor) as an appropriate safeguard for our continuous data transfers.

Could you please clarify and confirm the following in writing:
1. Which exact Microsoft legal entity (e.g., Microsoft Ireland Operations Limited) is the contracting party for our Pay-As-You-Go / individual Azure subscription?
2. Can Microsoft execute the Turkish KVKK Standard Contract Module 2 with an individual / natural-person data controller account as an appropriate safeguard for our current transfer structure?
3. How does the existing Microsoft Products and Services Data Protection Addendum (DPA) / EU Data Boundary relate to the Turkish KVKK Standard Contract?
4. If execution is possible, what is the official signing procedure, who is the authorized signatory, what corporate/registration details can be provided, and in what form do you accept/provide signatory authority proof (including whether notarization, apostille, or certified translation is required or available)?
5. Please confirm the applicable sub-processor list and any onward transfers or remote support access from outside France Central / the EEA.

Subscription ID: [Azure Subscription ID]
Data Controller: Miray Destan Yiğit (Individual Data Controller, Türkiye)
Contact Email: vefalas.app@gmail.com

Best regards,
Miray Destan Yiğit
Data Controller – Vefalaş
```

### 6.2. Databricks / Neon

```text
Subject: Inquiry Regarding Contracting Entity, Sub-processors & Turkish KVKK Article 9(4) Standard Contract – Vefalaş ([Neon Project ID])

Dear Databricks / Neon Legal and Privacy Team,

I operate the mobile and web application "Vefalaş" as an individual (natural-person) data controller established in Türkiye, using Neon PostgreSQL (hosted in aws-eu-central-1, Frankfurt) for our application database.

Under Article 9(4) of the Turkish Personal Data Protection Law No. 6698 ("KVKK"), we are evaluating executing the official Turkish KVKK Standard Contractual Clauses (Module 2: Controller-to-Processor) as an appropriate safeguard for our continuous data transfers.

Could you please clarify and confirm the following in writing:
1. Which exact legal entity (e.g., Databricks, Inc., Neon, LLC, or Neon, Inc.) is the contracting party for our specific Neon account/project?
2. Can your contracting entity execute the Turkish KVKK Standard Contract Module 2 with an individual / natural-person data controller account?
3. How do the existing Neon Platform Terms, Databricks MCSA, and Databricks DPA relate to the Turkish KVKK Standard Contract?
4. If execution is possible, what is the signing procedure, corporate/registration details, authorized signatory information, and what form of signatory authority documentation is accepted/provided (including whether notarization, apostille, or translation is needed)?
5. Please confirm the complete list of sub-processors (including AWS in Frankfurt and Grafana Labs in the US) and any onward transfers or remote support access outside Germany.

Neon Project / Account ID: [Neon Project ID / Account Email]
Data Controller: Miray Destan Yiğit (Individual Data Controller, Türkiye)
Contact Email: vefalas.app@gmail.com

Best regards,
Miray Destan Yiğit
Data Controller – Vefalaş
```

### 6.3. Brevo

```text
Subject: Inquiry Regarding Turkish KVKK Article 9(4) Standard Contract (Module 2) & Account Settings – Vefalaş ([Brevo Account ID])

Dear Brevo Legal / Data Protection Team,

I operate the mobile and web application "Vefalaş" as an individual (natural-person) data controller established in Türkiye, using Brevo transactional SMTP to send account verification and password reset OTP emails.

Under Article 9(4) of the Turkish Personal Data Protection Law No. 6698 ("KVKK"), we are evaluating executing the official Turkish KVKK Standard Contractual Clauses (Module 2: Controller-to-Processor) as an appropriate safeguard for our continuous email delivery transfers.

Could you please clarify and confirm the following in writing:
1. Is Sendinblue SAS the exact contracting legal entity for our Brevo account?
2. Can Brevo execute the Turkish KVKK Standard Contract Module 2 with an individual / natural-person data controller account?
3. How does Appendix 3 (GDPR DPA) of Brevo's Terms of Use relate to the Turkish KVKK Standard Contract?
4. If execution is possible, what is the signing procedure, official corporate/registration details, authorized signatory details, and what form of signatory authority documentation is accepted/provided (including whether notarization, apostille, or translation is required)?
5. Please confirm all active sub-processors and onward transfers (including OVH in France/Germany, GCP in Belgium, and any non-EU support sub-processors), and confirm the current retention period for transactional email logs and previews on our account.

Account Email / ID: [Brevo Account Email / ID]
Data Controller: Miray Destan Yiğit (Individual Data Controller, Türkiye)
Contact Email: vefalas.app@gmail.com

Best regards,
Miray Destan Yiğit
Data Controller – Vefalaş
```

### 6.4. Expo

```text
Subject: Inquiry Regarding Expo Push Service, EAS Updates & Turkish KVKK Article 9(4)/9(8) – Vefalaş (Project ID: 0116122e-0d4e-4843-b4b7-71defe23113c)

Dear Expo Legal / Privacy Team,

I operate the mobile application "Vefalaş" (Expo owner: miraydestan) as an individual (natural-person) data controller established in Türkiye.

Under Articles 9(4) and 9(8) of the Turkish Personal Data Protection Law No. 6698 ("KVKK"), we are evaluating executing the official Turkish KVKK Standard Contractual Clauses (Module 2: Controller-to-Processor) as an appropriate safeguard for our use of Expo services.

Could you please clarify and confirm the following in writing:
1. Is 650 Industries, Inc. the exact contracting legal entity for our Expo account, and can it execute the Turkish KVKK Standard Contract Module 2 with an individual / natural-person data controller account?
2. How do Expo's Terms of Service, Privacy Policy, and EU-U.S. DPF certification relate to the Turkish KVKK Standard Contract?
3. If execution is possible, what is the signing procedure, corporate/address details, authorized signatory details, and what form of signatory authority documentation is accepted/provided (including whether notarization, apostille, or translation is required)?
4. Regarding **Expo Push Service** (`https://exp.host`):
   - Please confirm the sub-processors used to operate the service (e.g., AWS, Cloudflare, Datadog) and their countries.
   - Please clarify the onward transfer chain to **Google FCM** and **Apple APNs** (including whether transfer is indirect via Expo, the legal roles of Google and Apple in this flow, processing countries, and onward transfer safeguards).
   - How long are push tokens and delivery receipts retained?
5. Regarding **EAS Updates / Build Telemetry**:
   - What personal or device-level data is processed when EAS / Expo Updates is used, in which countries, by which sub-processors, and for how long is it retained?

Expo Project ID: 0116122e-0d4e-4843-b4b7-71defe23113c
Data Controller: Miray Destan Yiğit (Individual Data Controller, Türkiye)
Contact Email: vefalas.app@gmail.com

Best regards,
Miray Destan Yiğit
Data Controller – Vefalaş
```
