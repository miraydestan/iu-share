# Vefalaş — Marka ve Yeniden Adlandırma Görevi

Uygulamanın adı **IUShare** idi, yeni adı **Vefalaş**. Slogan: **"Al, Sat, Paylaş. Kampüste buluş."**

## Renkler
- Lacivert (ana): `#1F3A5F`
- Turuncu (vurgu, ana butonlar): `#F2994A`
- Krem (zemin): `#FAF6EF`
- Kontrast: lacivert üzerinde krem/beyaz metin kullan; turuncu yalnızca "Ekle", "Mesaj gönder" gibi ana aksiyonlarda.

## Yazı tipi
Poppins (500 ve 600). `@expo-google-fonts/poppins` ile yükle. Marka yazısı: "Vefa" ana renkte, "laş" turuncu.

## Logo
Sembol: turuncu bir nokta (baş) ve altında V şeklinde kollar. Dosyalar `assets/` klasöründe:
- `icon.png` (1024, tam kare, lacivert zemin) → `app.json` `icon`
- `adaptive-icon.png` (1024, şeffaf, sembol ortada küçük) → Android adaptive icon foreground, arka plan rengi `#1F3A5F`
- `splash-icon.png` (1024, şeffaf) → splash, arka plan rengi `#FAF6EF`
- `favicon.png` (48) → web
- `symbol-dark-bg.png` → koyu zeminde kullanım için

## Yapılacaklar
1. `app.json`: `name` = "Vefalaş", `slug` = "vefalas", `scheme` = "vefalas"; icon, adaptive icon, splash ve favicon yollarını yukarıdaki dosyalara çevir; splash `backgroundColor` = `#FAF6EF`; adaptive icon `backgroundColor` = `#1F3A5F`.
2. Bundle id / package adı (iOS `bundleIdentifier`, Android `package`): yayınlanmış bir sürüm yoksa `com.vefalas.app` gibi yeni bir değere çevir. Önce bana sor.
3. Kod içinde görünen tüm "IUShare" / "iushare" metinlerini tara (ekran başlıkları, e-posta şablonları, OTP e-postası metni, README, başlık metinleri). Kullanıcıya görünenleri "Vefalaş" yap.
4. Backend: proje/namespace adı (`IUShare.API`), Docker volume adları (`iushare_*`), veritabanı adı. Bunlar veri kaybı riski taşır, değiştirmeden önce migration ve volume etkisini açıkla ve onay iste. Mevcut veriyi silme.
5. Tema: renkleri tek bir yerde (ör. `src/theme/colors.ts`) topla ve yukarıdaki palete göre güncelle. Ana butonlar turuncu, başlık/üst çubuk lacivert, ekran zemini krem.
6. Giriş/splash ekranında slogan: "Al, Sat, Paylaş." (lacivert, kalın) ve altında "Kampüste buluş." (turuncu).
7. README başlığını ve açıklamasını güncelle.
8. Sonunda `npx tsc --noEmit` ve `npx expo lint` çalıştır, çıktıyı raporla.

Önce planı yaz, onayımı al, sonra uygula.
