# VEFALAŞ KİŞİSEL VERİLERİN KORUNMASI KANUNU (KVKK) AYDINLATMA METNİ

**Son Güncelleme / Yürürlük Tarihi:** [YAYIN ÖNCESİ DOĞRULANACAK]

Bu Aydınlatma Metni, 6698 sayılı Kişisel Verilerin Korunması Kanunu (**"KVKK"**) m. 10 ve Aydınlatma Yükümlülüğünün Yerine Getirilmesinde Uyulacak Usul ve Esaslar Hakkında Tebliğ uyarınca, **Vefalaş** mobil ve web uygulaması kapsamında işlenen kişisel verilerinize ilişkin olarak **bilgilendirme amacıyla** hazırlanmıştır. Bu metin bir açık rıza beyanı veya hizmet sözleşmesi onay metni değildir.

---

## 1. Veri Sorumlusunun Kimliği

- **Veri Sorumlusu:** Miray Destan Yiğit
- **Uygulama:** Vefalaş
- **Veri Sorumlusu İletişim E-posta Adresi:** `vefalas.app@gmail.com`
- **Yazılı Başvuru Adresi / KEP Adresi:** [YAYIN ÖNCESİ DOĞRULANACAK] *(Ev adresi kamuya açık olarak yayımlanmamaktadır; Veri Sorumlusuna Başvuru Usul ve Esasları Hakkında Tebliğ kapsamındaki resmi başvuru kanalları Bölüm 7'de açıklanmıştır.)*

---

## 2. Üyelik Kapsamı ve İşlenen Kişisel Veri Kategorileri

Vefalaş uygulamasına üyelik yalnızca İstanbul Üniversitesi kurumsal e-posta alan adları (`@ogr.iu.edu.tr` ve `@istanbul.edu.tr`) ile gerçekleştirilir. Uygulamada sabit bir yaş sınırı veya yaş doğrulaması bulunmamaktadır. Uygulama kapsamında **telefon numarası, biyografi bilgisi, GPS/cihaz konum verisi, ödeme/kart bilgisi, reklam takip kimliği ve analitik/çerez verisi toplanmamaktadır.**

İşlenen kişisel veri kategorileri şunlardır:

1. **Kimlik ve Akademik Profil Verileri:** Ad-soyad, üniversite bilgisi (varsayılan: İstanbul Üniversitesi), isteğe bağlı olarak fakülte, bölüm, sınıf ve profil fotoğrafı (avatar).
2. **İletişim Verileri:** İstanbul Üniversitesi e-posta adresi (`@ogr.iu.edu.tr` veya `@istanbul.edu.tr`).
3. **Hesap Güvenliği ve Doğrulama Verileri:** Tek yönlü güvenli özetleme (hash) ile saklanan parola bilgisi, tek kullanımlık e-posta doğrulama ve şifre sıfırlama kodlarının (OTP) özetlenmiş kayıtları, e-posta/öğrenci doğrulama durumu, hatalı giriş sayacı ve hesap kilitleme zaman damgaları.
4. **Sözleşme Onay Verileri (Kullanım Koşulları Kabul Kayıtları):** Kayıt sırasında kullanıcının kabul ettiği Kullanım Koşulları sürümü (ör. `1.0`) ve kabul zaman damgası.
5. **Oturum ve Ağ Güvenliği Verileri (IP Adresleri Dahil):**
   - **Veritabanında tutulan IP kayıtları:** Oturum açma ve token yenileme sırasında `refresh_tokens` kaydına eklenen istemci IP adresi (`created_by_ip`) ile şifre sıfırlama talebi sırasında `password_reset_tokens` kaydına eklenen istemci IP adresi (`requested_by_ip`).
   - **Bellekte geçici olarak kullanılan IP adresleri:** İstek hız sınırlama (rate limiting) koruması için uygulama belleğinde 1, 5 veya 15 dakikalık sabit pencereler boyunca geçici olarak tutulan IP adresleri *(bunlar genel bir IP saklama süresi değildir)*.
   - **Diğer oturum bilgileri:** Özetlenmiş yenileme jetonu ve cihaz adı etiketi. *(Uygulama tarayıcı/cihaz `User-Agent` bilgisini toplamaz.)*
6. **İlan, Konum Metni ve Görsel Verileri:** İlan başlığı, açıklaması, kategorisi, ürün durumu, satış/kiralama fiyatı ve süresi, kullanıcının manuel olarak seçtiği veya yazdığı kampüs/teslimat konumu metni (ör. Beyazıt, Avcılar, Vezneciler, Cerrahpaşa), ilan fotoğrafları (ilan başına en fazla 8 adet JPG/PNG/WebP) ve favori ilan kayıtları.
   - **EXIF Meta Verisi Bilgilendirmesi:** Fotoğraflar uygulamada sunucuya gönderilmeden önce özel bir EXIF temizleme işleminden geçirilmez; sunucu da görselleri yeniden kodlamaz, boyutlandırmaz veya EXIF verilerini sıyırmaz. Mobil işletim sistemlerinin galeri seçiminde meta verileri değiştirip değiştirmediği cihaz ve işletim sistemine bağlıdır; bu konuda kesin bir güvence verilemez. Fotoğrafın içinde gömülü GPS koordinatları bulunuyorsa bunlar dosyada korunabilir ve görsele erişen kişiler tarafından elde edilebilir.
7. **Sohbetler ve Mesaj İçerikleri:** Sohbet katılımcı bilgileri, mesaj metinleri (en fazla 2000 karakter), yanıt referansları ile iletildi/okundu zaman damgaları.
8. **Mesaj Ekleri:** Sohbet içi görsel ekleri (mesaj başına en fazla 4 adet JPG/PNG/WebP; orijinal dosya adı, depolama anahtarı, dosya türü ve dosya boyutu). *(Mesaj içerikleri ile mesaj ekleri, işleme amacı, hukuki dayanak ve saklama/imha süreçleri bakımından ayrı veri kategorileri olarak değerlendirilir.)*
9. **Ödünç Alma / Kiralama İşlem Verileri:** Ödünç talep eden ve veren kullanıcı bilgileri, talep edilen tarih ve süre bilgisi, talep mesajı, yanıt notu, kararlaştırılan ücret, metin tabanlı teslim yeri, son teslim tarihi, teslim/teslim alma/iade zaman damgaları ve işlem notları.
10. **Kullanıcı Engelleme ve Şikâyet Kayıtları:** Kullanıcının engellediği veya kendisini engelleyen kullanıcı ilişkileri; kullanıcı veya ilan hakkında oluşturulan şikâyetlerde şikâyet eden kullanıcı kimliği, hedef türü (kullanıcı veya ilan), hedef kimliği, şikâyet nedeni, isteğe bağlı açıklama metni, inceleme durumu ve varsa yetkili inceleme notu/zaman damgası.
11. **Bildirim ve Cihaz Verileri:** Uygulama içi bildirim kayıtları, anlık bildirim jetonu (push token), işletim sistemi platformu, cihaz tanımlayıcısı (iOS'te uygulama kurulumuna özel güvenli cihaz kimliği; Android'de cihaz/derleme tanımlayıcısı), cihaz adı/modeli, uygulama sürümü, bildirim tercihleri ve bildirim teslimat/kuyruk kayıtları.

---

## 3. Kişisel Verilerin İşlenme Amaçları ve KVKK m. 5 Kapsamındaki Hukuki Sebepler

Aşağıda her veri kategorisi ve işleme amacı için KVKK m. 5/2 kapsamındaki hukuki sebepler ayrı ayrı değerlendirilmiştir:

- **Kimlik ve İletişim Verileri (Ad-Soyad, İÜ E-posta):** Üyelik kaydının oluşturulması, İstanbul Üniversitesi mensubiyetinin alan adı ile doğrulanması ve temel hesap iletişimi amacıyla **KVKK m. 5/2-c** *(üyelik ve platform kullanım ilişkisinin kurulması ve ifasıyla doğrudan doğruya ilgili olması)* kapsamında işlenir.
- **İsteğe Bağlı Akademik Profil ve Avatar (Fakülte, Bölüm, Sınıf, Avatar):** Kullanıcı profilinin görüntülenmesi ve ilan sahibinin diğer kullanıcılarca tanınması amacıyla işlenir. Kullanıcının uygulama hizmetinden yararlanırken profil oluşturması bakımından **m. 5/2-c** değerlendirilebilir. **KVKK m. 5/2-d** *(ilgili kişinin kendisi tarafından alenileştirilmiş olması)* yalnızca ilgili kişi veriyi gerçekten herkese açık hâle getirmişse ve işleme amacı alenileştirme amacıyla uyumluysa uygulanabilir; kullanıcının yalnızca form alanına veri girmesi tek başına alenileştirme sayılmaz. Kesin hukuki sebep ayrımı **[HUKUKİ DEĞERLENDİRME GEREKLİ]** kapsamındadır.
- **Kullanım Koşulları Kabul Kayıtları:** Kullanıcının hangi sözleşme sürümünü ne zaman kabul ettiğinin kayıt altına alınması ve olası uyuşmazlıklarda ispat sağlanması amacıyla **m. 5/2-c** *(sözleşmenin kurulması)* ve **m. 5/2-e** *(bir hakkın tesisi, kullanılması veya korunması)* kapsamında işlenir.
- **Parola Özeti ve OTP Kayıtları:** Kimlik doğrulama, e-posta doğrulama ve şifre sıfırlama işlemlerinin yürütülmesi amacıyla **m. 5/2-c** *(hesap güvenliği ve giriş akışının ifası)* ve **m. 5/2-f** *(veri sorumlusunun sistem güvenliğini sağlama meşru menfaati)* kapsamında işlenir.
- **Hatalı Giriş Sayacı, Kilitlenme ve Oturum / Kalıcı IP Verileri:** Oturum sürekliliği, kaba kuvvet saldırılarının ve yetkisiz erişimlerin önlenmesi ile şüpheli işlemlerin tespiti amacıyla **m. 5/2-f** *(bilgi ve işlem güvenliğini sağlama meşru menfaati)*; olası hukuki ihlallerde delil teşkil etmesi hâlinde **m. 5/2-e** *(bir hakkın tesisi, kullanılması veya korunması)* kapsamında işlenir.
- **Geçici Bellek İçi IP (Hız Sınırlama):** Sistem kararlılığının sağlanması ve kötüye kullanımın önlenmesi amacıyla **m. 5/2-f** *(meşru menfaat)* kapsamında işlenir.
- **İlan, Konum Metni, Favori, Sohbet, Mesaj İçerikleri ve Ödünç İşlem Verileri:** İlan yayımlanması, favori listesi tutulması, kullanıcılar arası mesajlaşma ve ödünç/kiralama süreçlerinin yürütülmesi amacıyla **m. 5/2-c** *(platform hizmetlerinin sunulması kapsamında sözleşmenin ifası)* kapsamında işlenir.
- **Görsel Dosyalar (Avatar, İlan, Mesaj Ekleri) ve Gömülü EXIF Verisi:** Görsellerin barındırılması ve ilgili taraflara gösterilmesi amacıyla **m. 5/2-c** *(sözleşmenin ifası)* kapsamında işlenir. Mesaj ekleri mesaj metinlerinden ayrı bir kategori olarak değerlendirilir. Sunucu tarafından EXIF meta verisi temizliği yapılmadığından, gömülü EXIF/GPS verilerinin işlenmesi bakımından veri minimizasyonu ve hukuki sebep değerlendirmesi yapılmalıdır (**[HUKUKİ DEĞERLENDİRME GEREKLİ]**).
- **Kullanıcı Engelleme ve Şikâyet Kayıtları:** İstenmeyen iletişimin önlenmesi, kullanıcı güvenliğinin sağlanması ve kötüye kullanım/ihlal bildirimlerinin incelenmesi amacıyla **m. 5/2-f** *(platform güvenliğini sağlama meşru menfaati)* ve olası ihlallerde **m. 5/2-e** *(bir hakkın tesisi, kullanılması veya korunması)* kapsamında değerlendirilebilir (**[HUKUKİ DEĞERLENDİRME GEREKLİ]**).
- **Push Bildirim ve Cihaz Verileri (Token, Cihaz Kimliği, Tercihler, Teslimat Kayıtları):** İşlem/mesaj bildirimlerinin iletilmesi, kullanıcı bildirim tercihlerinin uygulanması ve teslimat hatalarının takibi amacıyla işlenir. İşletim sistemi düzeyinde verilen bildirim izni tek başına KVKK işleme şartı değildir. Kullanıcının talep ettiği temel iletişim/ödünç bildirimleri bakımından **m. 5/2-c**, isteğe bağlı bildirim tercihleri ve teslimat/hata takibi bakımından **m. 5/2-f** veya gerekli hallerde **açık rıza** değerlendirilmelidir (**[HUKUKİ DEĞERLENDİRME GEREKLİ]**).
- **Hesap Silme Sonrası Korunan Mesaj, Ek, Şikâyet, Sözleşme Onayı ve Ödünç İşlem Kayıtları:** Karşı tarafın sohbet bütünlüğünün, geçmiş ödünç/kiralama işlem geçmişinin, sözleşme onay ispatının ve kötüye kullanım inceleme kayıtlarının korunması amacıyla **m. 5/2-e** ve **m. 5/2-f** dayanakları değerlendirilebilir; ancak veri minimizasyonu ve azami süre sınırı açısından kesin hukuki dayanak **[HUKUKİ DEĞERLENDİRME GEREKLİ]** kapsamındadır.

---

## 4. Kişisel Verilerin Üçüncü Taraflara ve Yurt Dışına Aktarımı (KVKK m. 8 ve m. 9)

Uygulamanın teknik altyapısı kapsamında kişisel veriler aşağıdaki hizmet sağlayıcılara aktarılabilmektedir:

1. **Bulut PostgreSQL Veritabanı (Neon):** Kullanıcı, ilan, mesaj, mesaj eki üst verisi, ödünç işlem, şikâyet, engelleme, sözleşme onayı ve oturum verileri **AWS Europe Central 1 (Frankfurt, Almanya)** bölgesinde barındırılan Neon PostgreSQL veritabanında tutulmaktadır. *(Veri işleme sözleşmesi, altyapı loglarının saklama süresi ve KVKK m. 9 kapsamındaki aktarım güvenceleri: **[YAYIN ÖNCESİ DOĞRULANACAK]**.)*
2. **Microsoft Azure (API Barındırma ve Dosya Depolama — France Central, Fransa):** Üretim API sunucusu (`Azure Container Apps`) ile profil avatarı, ilan görselleri ve sohbet eklerinin saklandığı herkese kapalı özel erişimli bulut dosya depolama alanı (`Azure Blob Storage`) **France Central (Fransa)** bölgesinde barındırılmaktadır; sohbet ekleri yalnızca ilgili sohbetin doğrulanmış katılımcılarına sunulur. *(Azure Container Apps / Log Analytics sistem loglarının saklama süresi ve KVKK m. 9 kapsamındaki aktarım güvenceleri: **[YAYIN ÖNCESİ DOĞRULANACAK]**.)*
3. **Expo Push Service (`https://exp.host`):** Mobil anlık bildirimlerin iletilmesi ve teslimat makbuzlarının alınması için push bildirim jetonu, bildirim başlığı, bildirim metni ve ilgili bildirim/referans kimlikleri Expo altyapısına iletilir.
4. **Apple (APNs) ve Google (Firebase Cloud Messaging — FCM):** Expo Push Service aracılığıyla iOS cihazlara Apple APNs, Android cihazlara Google FCM üzerinden bildirim ulaştırılır.
5. **SMTP E-posta Sağlayıcısı:** Üretim ortamında e-posta doğrulama ve şifre sıfırlama kodlarının `MailKit` ile SMTP protokolü üzerinden gönderilmesi zorunludur; bu kapsamda alıcı adı, alıcı e-posta adresi, konu ve tek kullanımlık doğrulama kodu (OTP) e-posta sağlayıcısına iletilir. *(Üretim ortamında fiilen kullanılan SMTP sunucusu, sunucu lokasyonu ve sağlayıcı panelindeki gönderim log/önizleme ayarları bu teknik incelemede doğrulanamamıştır: **[YAYIN ÖNCESİ DOĞRULANACAK]**.)*

**KVKK m. 9 Kapsamında Yurt Dışı Aktarım Değerlendirmesi:**
KVKK'nın 9. maddesi uyarınca yurt dışına kişisel veri aktarımı üç ana hukuki rejime tabidir:
1. **Yeterlilik Kararı (m. 9/1):** Kişisel Verileri Koruma Kurulu tarafından ilgili ülke, sektör veya uluslararası kuruluş hakkında verilmiş bir yeterlilik kararının bulunması. *(Şu aşamada söz konusu hizmet sağlayıcıların bulunduğu ülkeler bakımından geçerli bir yeterlilik kararı doğrulanmamıştır.)*
2. **Uygun Güvenceler (m. 9/4):** Yeterlilik kararının bulunmaması hâlinde, Kurul tarafından ilan edilen standart sözleşmelerin imzalanarak 5 iş günü içinde Kurul'a bildirilmesi, bağlayıcı şirket kuralları veya yazılı taahhütname gibi uygun güvencelerin sağlanması. **Yukarıda sayılan hizmet sağlayıcılarla standart sözleşme veya diğer uygun güvencelerin tesis edildiği henüz doğrulanmamıştır: [YAYIN ÖNCESİ DOĞRULANACAK].**
3. **İstisnai (Arızi) Aktarım Halleri (m. 9/6):** Yeterlilik kararı ve uygun güvencelerin bulunmadığı durumlarda, yalnızca **arızi (istisnai ve sürekli olmayan)** olmak kaydıyla açık rıza veya sözleşmenin ifası için zorunluluk gibi istisnai aktarım yollarına başvurulabilir. Ancak bulut veritabanı, API barındırma ve bildirim altyapısı sürekli nitelikte olduğundan, bu altyapılar için uygun güvencelerin nasıl sağlanacağı **[HUKUKİ DEĞERLENDİRME GEREKLİ]** kapsamındadır (**[YAYIN ÖNCESİ DOĞRULANACAK]**).

---

## 5. Kişisel Verilerin Toplanma Yöntemi

Kişisel verileriniz; Vefalaş mobil ve web uygulaması üzerindeki kayıt (Kullanım Koşulları onayı dahil), giriş, profil düzenleme, ilan oluşturma/düzenleme, mesajlaşma, favorileme, engelleme, şikâyet etme ve ödünç talep ekranlarına girdiğiniz bilgiler, cihaz galerisinden seçtiğiniz görseller ve uygulama içi istekler sırasında otomatik olarak iletilen IP adresi ile cihaz/bildirim tanımlayıcıları aracılığıyla elektronik ortamda toplanmaktadır.

---

## 6. Veri Saklama Süreleri, Otomatik Temizlik, Yedekleme ve Hesap Silme Davranışı

### Teknik Geçerlilik Süreleri ve Otomatik Temizlik Mekanizmaları
Kod tabanında doğrulanan teknik işleyiş şu şekildedir:
- **OTP Kayıtları (E-posta Doğrulama ve Şifre Sıfırlama):** **15 dakika geçerlidir.** Süresi dolmuş, kullanılmış veya iptal edilmiş OTP kayıtları (şifre sıfırlama talebinde kaydedilen `requested_by_ip` bilgisi dahil), arka planda periyodik olarak (30 dakikada bir, 5 dakikalık teknik bekleme süresi sonrasında) çalışan otomatik temizlik mekanizmasıyla veritabanından kalıcı olarak silinir; henüz geçerli olan kodlar korunur.
- **Yenileme Jetonları (Refresh Token):** Aktif süresi **en fazla 14 gündür.** Süresi dolmuş veya iptal edilmiş yenileme jetonları (giriş ve yenilemede kaydedilen `created_by_ip` bilgisi dahil) aynı otomatik temizlik mekanizmasıyla periyodik olarak veritabanından kalıcı olarak silinir; aktif oturum jetonları korunur.
- **Geçici Bellek İçi IP Kullanımı (Rate Limiting):** Hız sınırlama politikaları için IP adresleri yalnızca uygulama belleğinde **1, 5 ve 15 dakikalık** pencereler boyunca geçici olarak kullanılır; bu süreler genel bir IP saklama süresi değildir ve kalıcı veritabanına yazılmaz.
- **Uygulama Logları:** Uygulama loglarında kullanıcı ID'si, istek yolu, HTTP metodu, izleme kimliği (`TraceId`), hata detayları, e-posta konusu, alıcı alan adı ve hata durumlarında bazı depolama anahtarları yer alabilir; **OTP kodları, parolalar ve e-posta gövdeleri normal üretim loglarına yazılmaz.** *(Azure Container Apps / Log Analytics ve Neon altyapı loglarının saklama süreleri henüz doğrulanmamıştır: **[YAYIN ÖNCESİ DOĞRULANACAK]**.)*
- **Teknik Bildirim ve Medya Silme Kuyrukları:** Tamamlanmış anlık bildirim gönderim/dağıtım kuyruğu kayıtları ve tamamlanmış fiziksel medya silme kuyruğu kayıtları için **14 günlük** operasyonel teknik temizlik penceresi uygulanmaktadır *(başarısız veya bekleyen medya silme kayıtları hata takibi tamamlanana kadar korunur)*. **Bu 14 günlük süreler hukuki kişisel veri saklama süresi değil, yalnızca teknik işlem kuyruklarının operasyonel temizlik süresidir.**
- **Otomatik Silme Süresi Bulunmayan Kayıtlar:** Aktif kullanıcı hesapları, ilanlar, sohbetler ve **mesaj içerikleri** (iletişimin sürdürülmesi ve karşı taraf sohbet bütünlüğü amacıyla), **mesaj ekleri** (sohbet içi görsel paylaşımı ve karşı taraf erişimi amacıyla), **şikâyet kayıtları** (ihlal incelemesi ve kötüye kullanım önleme amacıyla), **ödünç alma talepleri/işlemleri** (teslim/iade takibi ve uyuşmazlık ispatı amacıyla) ile **Kullanım Koşulları kabul kayıtları** (sözleşmesel ispat amacıyla) için kodda sabit bir otomatik silme süresi tanımlı değildir. Bu kategoriler için amaçla sınırlı azami saklama ve periyodik imha sürelerinin belirlenmesi **[HUKUKİ DEĞERLENDİRME GEREKLİ]** kapsamındadır (**[YAYIN ÖNCESİ DOĞRULANACAK]**).

### Teknik Kurtarma Mekanizmaları ve Yedekleme Sınırı
Uygulama altyapısında yalnızca aşağıdaki sınırlı teknik koruma ve kurtarma mekanizmaları bulunmaktadır; bunlar düzenli (günlük, haftalık veya aylık) otomatik yedekleme politikası yerine geçmez:
- **Veritabanı (Neon PostgreSQL — AWS Europe Central 1, Frankfurt, Almanya):** **6 saatlik** Point-in-Time Recovery (belirli bir ana geri dönüş) penceresi vardır. Ayrıca **10 Aralık 2026** tarihli, süresiz saklanan bir adet manuel snapshot bulunmaktadır; **otomatik snapshot takvimi bulunmamaktadır.**
- **Dosya Depolama (Azure Blob Storage — France Central, Fransa):** Yerel yedekli depolama (**LRS**) kullanılır; **Blob Soft Delete** ve **Container Soft Delete** geçici silme koruması **7 gün** olarak etkindir. **Azure Blob Versioning, Point-in-Time Restore ve Azure Backup etkin değildir; bağımsız coğrafi yedek bulunmamaktadır.** Soft Delete özelliği bağımsız bir yedekleme değildir.
- **Kurtarma Garantisi Bulunmaması:** Günlük, haftalık veya aylık düzenli yedekleme yapıldığına dair bir taahhüt verilmemektedir; veri kaybı durumunda her verinin mutlaka kurtarılabileceği garanti edilmemektedir.

### Hesap Silme İşlemi, Medya Akıbeti ve Korunan Kayıtlar
Uygulama içindeki **"Hesabımı Sil"** adımıyla hesabınızı sildiğinizde sistem şu işlemleri gerçekleştirir:
- **Hesabın Pasifleştirilmesi:** Kullanıcı kaydınız gerçek anlamda fiziksel olarak silinmez; e-posta adresiniz sistem tarafından üretilen sentetik bir adrese dönüştürülür, ad-soyadınız **`"Silinmiş Kullanıcı"`** yapılır, parola özeti ve akademik profil alanlarınız (fakülte, bölüm, sınıf, avatar bilgisi) temizlenir, hesabınız pasif duruma getirilir ve silinme zaman damgası atanır. Bu işlemden sonra hesabınıza erişemez ve yeni mesaj gönderemezsiniz. **Kullanıcı kimliği ve diğer kayıtlarla ilişkilendirilebilirlik devam edebileceğinden, bu işlem teknik açıdan tam ve geri döndürülemez bir anonimleştirme değildir.**
- **Fiziksel / Kalıcı Silinen Veriler ve Medya Kuyruğu:**
  - Profil avatarı ve ilan görselleriniz için veritabanı referansları temizlenir ve fiziksel dosyalar silme kuyruğuna alınarak depolama alanından silinir; ancak **Azure Blob Storage'daki 7 günlük Soft Delete nedeniyle silinen dosyalar bu süre boyunca geçici olarak kurtarılabilir durumda kalabilir**, ardından kalıcı olarak yok edilir.
  - Favorileriniz, kullanıcı engelleme kayıtlarınız, push bildirim jetonlarınız, bildirim tercihleriniz, kullanıcı bildirimleriniz, bekleyen bildirim gönderim kuyruğu kayıtlarınız, yenileme jetonlarınız (`created_by_ip` dahil) ve OTP kayıtlarınız (`requested_by_ip` dahil) kalıcı olarak silinir.
- **Korunan ve Yumuşak Silinen Kayıtlar (Mesajlar ve Ekler Dahil):**
  - İlanlarınız arşivlenir ve yayından kaldırılır (yumuşak silme).
  - Sohbetleriniz yalnızca sizin tarafınızdan gizlenir; **diğer katılımcının sohbet geçmişi korunur** ve sohbet ekranında adınız `"Silinmiş Kullanıcı"` olarak gösterilir. **Mesaj içerikleri ve mesaj ekleri hesap silme işlemiyle otomatik olarak silinmez; mesaj ekleri diğer katılımcının erişimi için korunabilir.** Mesaj içerikleri ve mesaj ekleri ayrı veri kategorileri olarak değerlendirilmekte olup, saklama amacı ve hukuki işleme şartı ortadan kalktığında silinmesi, yok edilmesi veya uygun şekilde anonim hale getirilmesi esası uygulanır.
  - Bekleyen ödünç talepleri iptal edilir; ancak **geçmiş ödünç talep ve işlem kayıtları, şikâyet kayıtları, Kullanım Koşulları kabul kayıtları ve bazı ilişki/arşiv kayıtları veritabanında kalır.**
- **Neon Snapshot Etkisi:** Neon üzerindeki **10 Aralık 2026 tarihli manuel snapshot'ta yer alan veriler, uygulamada hesap silme işlemi yapıldıktan sonra snapshot içinden otomatik olarak silinmez.** Snapshot'ın saklama ve silinme süresi henüz doğrulanmadığından bu kopya bakımından kesin bir süre veya tam silinme garantisi verilmemektedir (**[YAYIN ÖNCESİ DOĞRULANACAK]** / **[HUKUKİ DEĞERLENDİRME GEREKLİ]**).
- **Yasal Saklama ve İmha Ayrımı:** Kişisel verilerin silinmesi, anonimleştirilmesi ve yasal saklama yükümlülükleri birbirinden ayrı süreçler olup; hesap silme sonrası korunan kayıtların veri minimizasyonu, erişim sınırları ve azami saklama süreleri **[HUKUKİ DEĞERLENDİRME GEREKLİ]** kapsamındadır (**[YAYIN ÖNCESİ DOĞRULANACAK]**).

---

## 7. İlgili Kişinin KVKK m. 11 Kapsamındaki Hakları ve Başvuru Usulü

KVKK'nın 11. maddesi uyarınca veri sorumlusuna başvurarak kişisel verilerinizin işlenip işlenmediğini öğrenme, bilgi talep etme, işlenme amacını öğrenme, yurt içi/yurt dışı aktarılan üçüncü kişileri bilme, eksik/yanlış işlenmişse düzeltilmesini isteme, KVKK m. 7 çerçevesinde silinmesini/yok edilmesini isteme, bu işlemlerin üçüncü kişilere bildirilmesini isteme, münhasıran otomatik sistemlerle analiz sonucu aleyhinize bir durum çıkmasına itiraz etme ve kanuna aykırı işleme sebebiyle zararın giderilmesini talep etme haklarına sahipsiniz.

**Veri Sorumlusuna Başvuru Usul ve Esasları Hakkında Tebliğ uyarınca başvuru yöntemleri:**
Tebliğ m. 5/1 uyarınca başvurunuzu aşağıdaki yöntemlerden biriyle veri sorumlusuna iletebilirsiniz:
1. **Kayıtlı Üniversite E-posta Adresiniz Üzerinden:** Vefalaş hesabınızda kayıtlı ve doğrulanmış İstanbul Üniversitesi e-posta adresinizi kullanarak veri sorumlusunun **`vefalas.app@gmail.com`** iletişim adresine başvurabilirsiniz *(Tebliğ kapsamında "veri sorumlusuna daha önce bildirilen ve veri sorumlusunun sisteminde kayıtlı bulunan elektronik posta adresi" yönteminin işletilmesi yayın öncesi teyit edilecektir: **[YAYIN ÖNCESİ DOĞRULANACAK]**)*.
2. **KEP, Güvenli Elektronik İmza veya Mobil İmza ile:** Veri sorumlusunun KEP adresi veya güvenli/mobil imzalı elektronik başvuru kanalı üzerinden (**[YAYIN ÖNCESİ DOĞRULANACAK]**).
3. **Yazılı Başvuru ile:** Islak imzalı dilekçe ile veri sorumlusunun tebligata esas yazılı başvuru adresine (**[YAYIN ÖNCESİ DOĞRULANACAK]**).

Tebliğ m. 5/2 gereğince başvurunuzda şu bilgilerin yer alması zorunludur:
- Adınız, soyadınız ve başvuru yazılı ise imzanız,
- Türkiye Cumhuriyeti vatandaşları için T.C. kimlik numaranız; yabancılar için uyruğunuz, pasaport numaranız veya varsa kimlik numaranız,
- Tebligata esas yerleşim yeri veya iş yeri adresiniz,
- Varsa bildirime esas elektronik posta adresiniz, telefon ve faks numaranız,
- Talep konunuz.
