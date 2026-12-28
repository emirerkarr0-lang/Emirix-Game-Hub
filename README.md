# 🎮 Emirix Game Hub

Kendi tarayıcı oyunlarını tek bir şık sitede topladığın yer.
Oyunu klasöre at → tool siteyi otomatik günceller. Kod bilmene gerek yok.

## ✨ Özellikler

**Mağaza görünümü**

- Koyu, sinematik PC oyun mağazası arayüzü (Epic Games Store yaklaşımı, tamamen özgün EMIRIX kimliği)
- **Öne çıkanlar carousel'i:** geniş oyun görselleri, gradient okunabilirlik katmanı, OYNA / Detaylar, nokta göstergeleri ve ileri-geri kontrolleri
- **Tanıtım videosu:** oyun klasörüne `cover.mp4` (veya `video.mp4` / `trailer.mp4`) koyarsan hero slaytında ve oyunun detay ekranında sessiz olarak oynar; videoya ya da 🔊 düğmesine tıklayınca sesi açılır, video bitene kadar slayt değişmez, bittikten sonra 5 sn kapak fotoğrafı görünür
- **Yeni Eklenen Oyun:** kütüphaneye en son eklenen oyun (`addedAt` alanı en yeni olan) öne çıkarılır; yeni oyun eklenince bildirim düşer
- **Devam Et:** en son oynadığın oyunlara hızlı dönüş
- **Tüm Oyunlar:** oyun sayısı, sıralama (önerilen / A-Z / Z-A / en yeni / en çok oynanan), arama ve responsive ızgara
- Oyun kartları: sağ tarafta sola doğru gradyanla kararan kapak, solda başlık/süre, sağ üstte favori, sağ altta OYNA; kart tonu kapağın renginden gelir

**Oyun deneyimi**

- Oyun detay penceresi: büyük kapak/video, açıklama, kayıtlı süre, ilk/son oynanma, başlatma sayısı
- Mevcut iframe oynatıcı korunur: geri, yenile, tam ekran (F), favori, yeni sekmede aç
- Oyun süresi oynatıcı açıkken otomatik kaydedilir
- **Otomatik gizlenen üst bar:** oyun açıldıktan 3 saniye sonra üst bar yukarı kayar ve oyun tüm ekranı kaplar; imleç üst kenara geldiğinde bar geri iner

**Oyuncu sistemleri (tamamı LocalStorage, sunucu gerekmez)**

- **Profil:** ad, 8 yerleşik avatardan seçim, **kendi fotoğrafını yükleme** (kare kırpılır + optimize edilir), **profil arka plan resmi**, seviye, XP çubuğu
- **Başarımlar:** otomatik açılır, XP verir, kilitli/açık durumları ve ilerleme çubuğu gösterilir
- **İstatistikler:** toplam oyun, oynanan oyun, toplam süre, en çok oynanan, favori oyun, başarım yüzdesi, süre dağılımı grafiği
- **Bildirim merkezi:** başarım, seviye atlama, favori, yeni oyun eklenmesi
- **Ayarlar:** tema (Koyu / Gece / Füme), vurgu rengi (Pembe / Altın / Nötr), ızgara yoğunluğu, hareketi azaltma, profili sıfırlama ve yerel verileri temizleme (onaylı)

**Gezinme**

- Epic Launcher tarzı kabuk: solda sabit kenar menü (Mağaza, Kütüphane, Favoriler, Son Oynananlar + "Hızlı Başlat" + Profil, Başarımlar, İstatistikler, Ayarlar), üstte arama + sekmeler + bildirim/hesap
- Üst bardaki düğmeyle kenar menü daraltılıp genişletilebilir (ikon modu, tercih hatırlanır)
- Arayüz genelinde hareket dili: görünüm/kart giriş animasyonları, hover mikro etkileşimleri, grafik ve ilerleme çubuğu animasyonları (tamamı "Hareketi Azalt" ile kapanır)
- Kütüphane kartları: sağda kapak (sola doğru gradyanla kararır), solda başlık ve "Toplam oynanma", sağ üstte favori, sağ altta yuvarlak ▶ butonu; başlık satırında sıralama + ızgara/liste geçişi
- Klavye: `/` arama, `Esc` kapat, oynatıcıda `F` tam ekran, kartlarda Enter/Space
- 1920x1080 → mobil dahil tüm ekran boyutları (kenar menü mobilde çekmeceye dönüşür), `prefers-reduced-motion` desteği

### Tarayıcıda saklanan veriler (localStorage)

| Anahtar | İçerik |
|---------|--------|
| `emirix.favorites` | Favori oyun id'leri |
| `emirix.recent`     | Son oynananlar: `[{ id, at }]` |
| `emirix.plays`      | Oyun başına oynanma sayısı |
| `emirix.tab`        | En son açık görünüm |
| `emirix.v2.profile` | `{ name, avatar, since, level, photo, banner }` (photo/banner = sıkıştırılmış veri adresi) |
| `emirix.v2.achievements` | Açılan başarımlar: `{ id: tarih }` |
| `emirix.v2.playtime` | Oyun başına `{ seconds, first, last, launches }` |
| `emirix.v2.settings` | `{ theme, accent, density, reduceMotion, layout, sidebar }` |
| `emirix.v2.notifications` | Bildirim listesi |
| `emirix.v2.newest`  | Yeni eklenen oyun: `{ gameId }` |
| `emirix.v2.sort`    | Seçili sıralama |

> Mevcut anahtarlar (`emirix.favorites`, `emirix.recent`, `emirix.plays`, `emirix.tab`) aynen korunur; eski kayıtlar yeni arayüzde çalışmaya devam eder.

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
| `tags` | Etiketler (dizisi — arayüzde gösterilmez, arama için kullanılır) |
| `entry` | Açılacak HTML dosyası (varsayılan `index.html`) |
| `thumbnail` | Kapak dosya adı (`cover.png` gibi) |
| `video` | Tanıtım videosu (`cover.mp4` konursa otomatik bulunur) |
| `url` | Harici oyun adresi (`https://...` yazarsanız oyun dosyaları burada olmadan uzaktan açılır) |
| `order` | Sıralama (küçük olan önce) |
| `featured` | `true` ise "⭐ Öne çıkan" rozeti alır |

Kapak resmi koymazsan siten otomatik renkli bir yer tutucu üretir.

### 🌐 Harici (uzak) oyun ekleme

Oyunun dosyaları bu klasörde olmayacaksa — örneğin başka bir yerde (Netlify, GitHub Pages…) barındırıyorsan — `games/` içinde sadece bir klasör ve `game.json` yeterlidir:

```
games/
└── acik-deniz/
    ├── game.json      ← "url" alanı uzak adresi gösterir
    └── cover.png      ← (isteğe bağlı) sonradan ekleyebilirsin
```

```json
{
  "name": "Açık Deniz",
  "description": "3B gemi simülatörü...",
  "url": "https://emirixgemi.netlify.app",
  "thumbnail": "",
  "order": 999,
  "featured": false
}
```

- Site bu oyunu oynatıcı çerçevesinde (iframe) açar; harici siteyi güncellediğinizde buradaki oyun da **otomatik güncellenir**, dosya kopyalamaya gerek yoktur.
- Klasörde `index.html` yoksa build artık hata vermez; `game.json` içindeki `url` (http/https) kullanılır.
- Sonradan `cover.png` (veya `cover.mp4`) koyup `npm run build` çalıştırdığınızda kapak/video otomatik eklenir.
- Adresi değiştirmek için sadece `url` alanını güncelleyip yeniden build alın.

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
