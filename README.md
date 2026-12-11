# Bayat Spor

Futbol ve basketbol için canlı skor, puan durumu, takım kadrosu ve sporcu detayı gösteren, bağımlılıksız bir web uygulaması. Ücretli abonelik ya da API anahtarı gerektirmez.

## Çalıştırma

```
node serve.mjs
```

Ardından http://localhost:5173 adresini açın. Derleme adımı yoktur; dosyalar olduğu gibi GitHub Pages’e konabilir.

## Kapsam ve veri kaynakları

| Lig | Kaynak | Durum |
| --- | --- | --- |
| Süper Lig, 20 Avrupa ligi, Şampiyonlar Ligi, Avrupa Ligi, Konferans Ligi | ESPN (`site.web.api.espn.com`) | Canlı skor, tam puan durumu, kadro, sporcu detayı |
| NBA | ESPN | Canlı skor, tam puan durumu, kadro, sporcu istatistikleri |
| EuroLeague, EuroCup | EuroLeague sitesinin veri akışı | Maçlar, kadro; puan durumu sonuçlardan hesaplanır |
| TFF 1. Lig, TFF 2. Lig, Basketbol Süper Ligi, Türkiye Basketbol Ligi, Kadınlar Basketbol Süper Ligi | TheSportsDB ücretsiz anahtarı | Eksik: canlı skor yok, son ve sıradaki birer maç, ilk 5 sıra, en çok 10 takım |

Ücretsiz kaynaklarda bulunamayanlar: TFF 3. Lig, Türkiye Kupası, bölgesel ligler.

## Ekranlar

- **Maç sayfası** (ESPN ligleri): skor, devre/çeyrek skorları, önemli anlar, takım istatistikleri, kadrolar ya da oyuncu tablosu, son maçlar, aralarındaki maçlar, anlatım.
- **Takım sayfası**: kadro ve maçlar (sonuçlar, sıradaki maçlar, son altı sezon).
- **Sporcu sayfası** (ESPN ligleri): sezon özeti, oynadığı takımlar, ödüller, sezon sezon istatistikler (NBA), maç maç performans ve sezon seçimi.
- **Görünüm**: açık, koyu ya da sistem teması ve beş vurgu rengi; seçim tarayıcıda saklanır.
- **Bilgileri güncelle**: bellekteki verileri atar ve her şeyi kaynaktan yeniden alır.

## Uygulama olarak kurma

Site bir PWA’dır (`manifest.webmanifest`, `sw.js`). Edge ya da Chrome’da adres çubuğundaki “Uygulamayı yükle” ile kurulabilir. Ağ yokken uygulamanın kabuğu açılır, spor verileri gelmez.

## Bilinen sınırlar

- Kaynakların hiçbiri resmî bir geliştirici ürünü değildir; haber vermeden değişebilir.
- ESPN tarih aralığı isteklerini reddediyor, bu yüzden her gün ayrı istenir.
- `site.api.espn.com` tarayıcıdan çağrılamıyor (CORS); `site.web.api.espn.com` kullanılır.
- TheSportsDB dakikada yaklaşık 30 istekten sonra 429 döndürür; istekler 3 saniye arayla sıraya alınır ve 15 dakika saklanır.
- Kişisel kullanım içindir. Herkese açık ya da ticari yayın için lisanslı bir veri kaynağı gerekir.

## Yapı

- `src/leagues.js`: lig kataloğu. Yeni lig eklemek için buraya bir satır yeter.
- `src/sources/`: her kaynak için bir bağdaştırıcı (`espn`, `euroleague`, `tsdb`). Hepsi aynı beş işlevi sunar: `matches`, `standings`, `teams`, `team`, `player`. ESPN ayrıca `match`, `teamMatches`, `playerExtra`, `playerLog` sunar.
- `src/tr.js`: istatistik ve mevki adlarının Türkçe karşılıkları.
- `src/app.js`: ekranlar ve yönlendirme.
