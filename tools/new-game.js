#!/usr/bin/env node
/* ============================================================
   Emirix Game Hub - YENI OYUN SABLONU
   games/ icine hazir bir oyun klasoru olusturur.
   Kullanim:  npm run new -- "Oyun Adi"
   ============================================================ */

const fs = require("fs");
const path = require("path");
const { slugify, prettyName } = require("./build");

const ROOT = path.resolve(__dirname, "..");
const GAMES_DIR = path.join(ROOT, "games");

const C = { r: "\x1b[0m", dim: "\x1b[2m", b: "\x1b[1m", green: "\x1b[32m", cyan: "\x1b[36m", yellow: "\x1b[33m" };

function main() {
  const rawName = process.argv.slice(2).join(" ").trim();

  if (!rawName) {
    console.log(`\n${C.yellow}Kullanim:${C.r} npm run new -- "Oyun Adi"`);
    console.log(`${C.dim}Ornek     :${C.r} npm run new -- "Uzay Macerasi"\n`);
    process.exit(0);
  }

  const name = prettyName(rawName);
  const slug = slugify(rawName);
  const dir = path.join(GAMES_DIR, slug);

  if (fs.existsSync(dir)) {
    console.log(`\n${C.yellow}Zaten var:${C.r} games/${slug}  ${C.dim}(baska isim dene)${C.r}\n`);
    process.exit(0);
  }

  fs.mkdirSync(dir, { recursive: true });

  // game.json - buradan isim/aciklama/etiketleri degistirebilirsin
  fs.writeFileSync(path.join(dir, "game.json"), JSON.stringify({
    name,
    description: "Buraya oyunun kisa aciklamasini yaz.",
    tags: ["oyun"],
    entry: "index.html",
    thumbnail: "",
    video: "",
    order: 999,
    featured: false
  }, null, 2), "utf8");

  // index.html - oyununun baslangici
  fs.writeFileSync(path.join(dir, "index.html"), `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${name}</title>
<style>
  html,body{margin:0;height:100%;background:#0b1020;color:#e8ecf7;
    font-family:system-ui,"Segoe UI",sans-serif;display:grid;place-items:center;text-align:center}
  h1{color:#7cf0c0;font-size:1.6rem;margin-bottom:8px}
  p{color:#93a3c7;max-width:420px;line-height:1.6}
  canvas{background:#0f1730;border:2px solid #23315c;border-radius:12px;margin-top:16px}
</style>
</head>
<body>
  <div>
    <h1>🎮 ${name}</h1>
    <p>Oyun kodunu buraya yaz. Bu dosyanin icindeki &lt;script&gt; ve &lt;canvas&gt; ile basla.</p>
    <canvas id="cv" width="360" height="240"></canvas>
  </div>
  <script>
    // Oyununu burada gelistir
    const ctx = document.getElementById('cv').getContext('2d');
    ctx.fillStyle = '#7cf0c0';
    ctx.font = '20px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('${name}', 180, 120);
  </script>
</body>
</html>
`, "utf8");

  // opsiyonel kapak gorseli icin not
  fs.writeFileSync(path.join(dir, "OKU-BEN.txt"), [
    `OYUN: ${name}`,
    "",
    "Nasil calisir?",
    "1) index.html dosyasini ac ve oyununu yaz.",
    "2) game.json icinde isim/aciklama/etiketleri duzenle.",
    "3) Istersen bu klasore 'cover.png' (kapak resmi) koy.",
    "4) Terminalde: npm run build   (veya  npm run dev)",
    "",
    "Klasor adini degistirmek istersen bu klasorun adini degistir.",
    "Basinda alt cizgi (_) olan klasorler de listelenir."
  ].join("\n"), "utf8");

  console.log(`\n${C.green}Yeni oyun olusturuldu!${C.r}`);
  console.log(`  Konum : ${C.cyan}games/${slug}${C.r}`);
  console.log(`  Dosya : index.html  (oyununu buraya yaz)`);
  console.log(`  Ayari : game.json   (isim/aciklama/etiket)`);
  console.log(`\n${C.dim}Sonraki adim: npm run dev   (siteyi ac ve izlemeye basla)${C.r}\n`);
}

main();
