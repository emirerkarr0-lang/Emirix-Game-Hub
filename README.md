# 🎮 Emirix Game Hub

Kendi tarayıcı oyunlarını tek bir şık sitede topladığın yer.
Oyunu klasöre at → tool siteyi otomatik günceller. Kod bilmene gerek yok.

## ✨ Özellikler

- **3 sekme:** 🕑 Son Oynadıkların · 🎮 Tüm Oyunlar · ⭐ Favorilerin
- **Kayan üst bar:** Aşağı kaydırınca gizlenir, yukarı kaydırınca geri gelir
- **Hareketli arka plan:** canvas parçacıkları + yüzen renk blob'ları + imleç ışığı
- **LocalStorage kayıtları:** favoriler, son oynananlar (zamanlı), oynanma sayısı ve son açık sekme tarayıcıda saklanır
- Favori kalbi, oynanma sayısı, "x dk önce" gibi detaylar, toast bildirimleri
- Arama (isim/açıklama/etiket), etiket filtreleri, klavye ile gezinme (Enter ile aç, `/` ile ara, `Esc` ile çık)
- Farklı ekran boyutları ve `prefers-reduced-motion` desteği

### Tarayıcıda saklanan veriler (localStorage)

| Anahtar | İçerik |
|---------|--------|
| `emirix.favorites` | Favori oyun id'leri |
| `emirix.recent`     | Son oynananlar: `[{ id, at }]` |
| `emirix.plays`      | Oyun başına oynanma sayısı |
| `emirix.tab`        | En son açık sekme |

---

## ⚡ 3 Adımda Oyun Ekle

**1)** `games/` klasörünün içine oyununun klasörünü at.
Klasörün içinde bir **`index.html`** dosyası olmalı:

```
games/
└── uzay-oyunu/
    ├── index.html      ← oyunun (ZORUNLU)
    ├── cover.png       ← kapak resmi (isteğe bağlı)
    └── game.json       ← isim/açıklama (isteğe bağlı)
```

**2)** Terminali aç ve şunu yaz:

```bash
npm run build
```

**3)** Siteyi aç:

```bash
npm run dev
```

`npm run dev` siteyi açar **ve** `games/` klasörünü izler.
Yeni oyun koyduğunda otomatik güncellenir — tarayıcıyı yenile yeter.

---

## 📜 Komutlar

| Komut | Ne yapar |
|-------|----------|
| `npm run dev`   | Siteyi açar + klasörü izler (geliştirirken bunu kullan) |
| `npm run build` | Oyunları tarar, `data/games.json` üretir |
| `npm run new -- "Oyun Adı"` | `games/` içine hazır boş oyun şablonu oluşturur |
| `npm run serve` | Sunucuyu açar, izlemez |

---

## 📝 `game.json` (isteğe bağlı)

Oyunun ismini, açıklamasını ve etiketlerini buradan ayarlarsın.
Yoksa klasör adı kullanılır.

```json
{
  "name": "Uzay Macerası",
  "description": "Gezegenler arası bir yolculuğa çık.",
  "tags": ["uzay", "macera"],
  "entry": "index.html",
  "thumbnail": "cover.png",
  "order": 1,
  "featured": true
}
```

| Alan | Açıklama |
|------|----------|
| `name` | Sitede görünecek isim |
| `description` | Kısa açıklama |
| `tags` | Filtre etiketleri (dizisi) |
| `entry` | Açılacak HTML dosyası (varsayılan `index.html`) |
| `thumbnail` | Kapak dosya adı (`cover.png` gibi) |
| `order` | Sıralama (küçük olan önce) |
| `featured` | `true` ise "⭐ Öne çıkan" rozeti alır |

Kapak resmi koymazsan siten otomatik renkli bir yer tutucu üretir.

---

## 🗂️ Klasör Yapısı

```
Game Hub/
├── games/            ← OYUNLARINI BURAYA AT
├── data/games.json   ← tool otomatik üretir (elleme)
├── assets/           ← sitenin stil + kodu
├── tools/            ← Node.js tool'ları
├── index.html        ← ana site
└── package.json
```

---

## 💡 Notlar

- Oyun, `iframe` içinde açılır; tam ekran butonu da var.
- Klasör adı `_` ile başlıyorsa da listelenir (örnek oyun gibi).
- Desteklenen giriş dosyaları: `index.html`, `game.html`, `play.html`, `main.html` (yoksa ilk bulunan `.html`).
- `games/` içine tek tek `.html` dosyası da atabilirsin; yanına aynı isimde `.json` koyarsan ayarları okunur.
- Oyunlarında göreli yollar (`img/x.png` gibi) kendi klasörüne göre çalışır. ✅
