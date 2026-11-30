# iOS portu: test notlari

Hicbir sey iOS build'inde veya cihazda test edilmedi.

## Kurulum
1. Bu branch'i orijinal projeye al (yalniz commit'leri; klasor tasima commit'i haric).
2. `GoogleService-Info.plist` proje kokunde olsun ve EAS build'e dahil olsun.
3. `npm install`
4. `eas build --platform ios --profile production`

## Cihazda
- Uygulama aciliyor mu
- Ilk acilista ekran goruntuleri geliyor mu (tarama basina en fazla 100)
- Gorsel, detay, tam ekran, metin kopyalama, paylasma, kirpma/cizim, kaydetme
- Izin: tam / sinirli ("Daha fazla sec") / reddedilmis
- Hatirlatici bildirimi ve bildirimden detay acma
- Guncelleme sonrasi kayitli kopyalar aciliyor mu

## Android
- Tarama, bildirim, arka plan taramasi, paylasma, editor, satin alma, reklam

## Bilinen eksikler
- RevenueCat iOS anahtari yok: satin alma iOS'ta calismaz.
- iOS'ta Puanla ve DeciSpin gizli (App Store linki yok).
- Ceviri paketleri iOS'ta kapali: TR/EN disi metinde kategori dogrulugu duser.
- Tarama hatasi / izin reddi icin ayri mesaj yok.
