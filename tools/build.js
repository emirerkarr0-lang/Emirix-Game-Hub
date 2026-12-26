#!/usr/bin/env node
/* ============================================================
   Emirix Game Hub - BUILD TOOL
   games/ klasorunu tarar ve data/games.json dosyasini uretir.
   Kullanim:  npm run build
   ============================================================ */

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const GAMES_DIR = path.join(ROOT, "games");
const OUT_DIR = path.join(ROOT, "data");
const OUT_FILE = path.join(OUT_DIR, "games.json");
const INDEX_FILE = path.join(ROOT, "index.html");

// Bir oyun klasorunde aranacak giris dosyasi isimleri (sirali).
const HTML_NAMES = ["index.html", "game.html", "play.html", "main.html"];
const IMG_EXT = [".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif", ".bmp"];
const THUMB_NAMES = ["thumbnail", "cover", "thumb", "preview", "poster", "icon"];
const VIDEO_EXT = [".mp4", ".webm", ".ogv", ".mov", ".m4v"];
const VIDEO_NAMES = ["cover", "video", "trailer", "intro", "teaser", "tanitim"];

const C = {
  r: "\x1b[0m", dim: "\x1b[2m", b: "\x1b[1m",
  green: "\x1b[32m", cyan: "\x1b[36m", yellow: "\x1b[33m", red: "\x1b[31m"
};

/* ---------- Yardimcilar ---------- */

function slugify(s) {
  const map = { "ç":"c","Ç":"c","ğ":"g","Ğ":"g","ı":"i","İ":"i","ö":"o","Ö":"o","ş":"s","Ş":"s","ü":"u","Ü":"u" };
  const clean = s.split("").map(ch => map[ch] !== undefined ? map[ch] : ch).join("")
    .toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return clean || "oyun";
}

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); }
  catch (e) { return null; }
}

function prettyName(name) {
  return name.replace(/^[_\-.]+/, "").replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ").trim().replace(/\b\w/g, c => c.toUpperCase());
}

function findEntry(files) {
  for (const cand of HTML_NAMES) {
    const f = files.find(x => x.toLowerCase() === cand);
    if (f) return f;
  }
  return files.find(f => /\.html?$/i.test(f)) || null;
}

function findThumb(files, meta) {
  if (meta && meta.thumbnail) {
    const f = files.find(x => x.toLowerCase() === String(meta.thumbnail).toLowerCase());
    if (f) return f;
  }
  const imgs = files.filter(f => IMG_EXT.includes(path.extname(f).toLowerCase()));
  for (const base of THUMB_NAMES) {
    const f = imgs.find(x => path.parse(x).name.toLowerCase() === base);
    if (f) return f;
  }
  /* "cover-son-damla.png", "kapak.jpg" gibi isimler */
  for (const base of THUMB_NAMES) {
    const f = imgs.find(x => path.parse(x).name.toLowerCase().indexOf(base) >= 0);
    if (f) return f;
  }
  return imgs[0] || null;
}

/* Oyun klasorunde tanitim videosu arar (orn. cover.mp4 / trailer.webm) */
function findVideo(files, meta) {
  if (meta && meta.video) {
    const f = files.find(x => x.toLowerCase() === String(meta.video).toLowerCase());
    if (f) return f;
  }
  const vids = files.filter(f => VIDEO_EXT.includes(path.extname(f).toLowerCase()));
  if (!vids.length) return null;
  for (const base of VIDEO_NAMES) {
    const f = vids.find(x => path.parse(x).name.toLowerCase() === base);
    if (f) return f;
  }
  /* "cover-kul-sehri.mp4" gibi isimler */
  for (const base of VIDEO_NAMES) {
    const f = vids.find(x => path.parse(x).name.toLowerCase().indexOf(base) >= 0);
    if (f) return f;
  }
  return vids[0];
}

function enc(p) { return p.split("/").map(encodeURIComponent).join("/"); }

/* ---------- Oyun isleme ---------- */

/* Harici oyun: klasorde dosya olmadan, baska bir adresten (orn. Netlify) acilir.
   game.json icindeki "url" alani http(s) ile basliyorsa oyun uzaktan yuklenir. */
function externalUrl(meta) {
  const u = String((meta && (meta.url || meta.external)) || "").trim();
  return /^https?:\/\//i.test(u) ? u : "";
}

function buildFromFolder(folderName) {
  const dir = path.join(GAMES_DIR, folderName);
  const files = fs.readdirSync(dir);
  const meta = readJson(path.join(dir, "game.json")) || {};
  const entry = findEntry(files);
  const remote = externalUrl(meta);

  if (!entry && !remote) {
    return { skip: `"${folderName}" -> icinde HTML dosyasi yok (index.html gerekli) ya da game.json icinde "url" tanimli degil, atlandi.` };
  }

  const thumb = findThumb(files, meta);
  const video = findVideo(files, meta);
  return {
    game: {
      id: slugify(meta.id || folderName),
      name: meta.name || prettyName(folderName),
      description: meta.description || "",
      tags: Array.isArray(meta.tags) ? meta.tags : [],
      thumbnail: thumb ? enc("games/" + folderName + "/" + thumb) : "",
      video: video ? enc("games/" + folderName + "/" + video) : "",
      url: entry ? enc("games/" + folderName + "/" + entry) : remote,
      folder: folderName,
      order: typeof meta.order === "number" ? meta.order : 999,
      featured: !!meta.featured,
      addedAt: meta.addedAt || fs.statSync(dir).mtime.toISOString()
    }
  };
}

function buildFromFile(fileName) {
  const base = fileName.replace(/\.html?$/i, "");
  const meta = readJson(path.join(GAMES_DIR, base + ".json")) || {};
  return {
    game: {
      id: slugify(base),
      name: meta.name || prettyName(base),
      description: meta.description || "",
      tags: Array.isArray(meta.tags) ? meta.tags : [],
      thumbnail: meta.thumbnail ? enc("games/" + meta.thumbnail) : "",
      video: meta.video ? enc("games/" + meta.video) : "",
      url: enc("games/" + fileName),
      folder: "",
      order: typeof meta.order === "number" ? meta.order : 999,
      featured: !!meta.featured,
      addedAt: new Date(fs.statSync(path.join(GAMES_DIR, fileName)).mtime).toISOString()
    }
  };
}

/* ---------- Ana akis ---------- */

function collect() {
  if (!fs.existsSync(GAMES_DIR)) fs.mkdirSync(GAMES_DIR, { recursive: true });

  const entries = fs.readdirSync(GAMES_DIR, { withFileTypes: true })
    .filter(e => !e.name.startsWith("."));

  const games = [];
  const warnings = [];

  for (const e of entries) {
    try {
      if (e.isDirectory()) {
        const r = buildFromFolder(e.name);
        if (r.skip) { warnings.push(r.skip); continue; }
        games.push(r.game);
      } else if (/\.html?$/i.test(e.name)) {
        games.push(buildFromFile(e.name).game);
      }
    } catch (err) {
      warnings.push(`"${e.name}" okunamadi: ${err.message}`);
    }
  }

  games.sort((a, b) => (a.order - b.order) || a.name.localeCompare(b.name, "tr"));

  const seen = new Set();
  for (const g of games) {
    if (seen.has(g.id)) g.id = g.id + "-" + Math.random().toString(36).slice(2, 6);
    seen.add(g.id);
  }

  return { games, warnings };
}

function main() {
  const started = Date.now();
  console.log(`\n${C.b}${C.cyan}Emirix Game Hub${C.r} ${C.dim}// oyunlar taraniyor...${C.r}\n`);

  const { games, warnings } = collect();

  const out = {
    siteName: "Emirix Game Hub",
    generatedAt: new Date().toISOString(),
    count: games.length,
    games
  };

  if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(out, null, 2), "utf8");

  if (games.length === 0) {
    console.log(`${C.yellow}!${C.r} Hic oyun bulunamadi.`);
    console.log(`${C.dim}  games/ klasorune bir oyun (index.html) koy ve tekrar calistir.${C.r}\n`);
  } else {
    games.forEach(g => {
      const remote = /^https?:\/\//i.test(g.url) ? " [harici]" : "";
      console.log(`  ${C.green}+${C.r} ${g.name}${g.featured ? " [one cikan]" : ""}${g.video ? " [video]" : ""}${remote}`);
      console.log(`    ${C.dim}${g.url}${C.r}`);
      if (g.video) console.log(`    ${C.dim}video: ${g.video}${C.r}`);
    });
  }

  warnings.forEach(w => console.log(`${C.yellow}!${C.r} ${C.dim}${w}${C.r}`));

  const ms = Date.now() - started;
  console.log(`\n${C.b}${games.length} oyun${C.r} -> ${C.cyan}data/games.json${C.r} ${C.dim}(${ms}ms)${C.r}\n`);
  if (!fs.existsSync(INDEX_FILE)) console.log(`${C.red}UYARI: index.html eksik!${C.r}\n`);
}

module.exports = { collect, slugify, prettyName };

if (require.main === module) main();
