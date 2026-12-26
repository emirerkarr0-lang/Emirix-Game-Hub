#!/usr/bin/env node
/* ============================================================
   Emirix Game Hub - SERVER + WATCHER
   Siteyi yerel sunucuda acar. --watch ile games/ klasorunu izler;
   yeni oyun koyunca otomatik yeniden tarar.
   Kullanim:  npm run dev        (izleme acik)
              npm run serve      (izleme kapali)
   ============================================================ */

const http = require("http");
const fs = require("fs");
const path = require("path");
const { exec } = require("child_process");
const { collect } = require("./build");

const ROOT = path.resolve(__dirname, "..");
const GAMES_DIR = path.join(ROOT, "games");
const OUT_FILE = path.join(ROOT, "data", "games.json");
const PORT = Number(process.env.PORT) || 5173;
const WATCH = process.argv.includes("--watch");

const C = { r: "\x1b[0m", dim: "\x1b[2m", b: "\x1b[1m", green: "\x1b[32m", cyan: "\x1b[36m", yellow: "\x1b[33m" };

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm"
};

/* ---------- Manifest uret ---------- */

function writeManifest(quiet) {
  const { games, warnings } = collect();
  const out = {
    siteName: "Emirix Game Hub",
    generatedAt: new Date().toISOString(),
    count: games.length,
    games
  };
  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(out, null, 2), "utf8");
  if (!quiet) {
    const t = new Date().toLocaleTimeString("tr-TR");
    console.log(`${C.dim}[${t}]${C.r} ${C.green}games.json guncellendi${C.r} - ${C.b}${games.length} oyun${C.r}`);
    warnings.forEach(w => console.log(`  ${C.yellow}!${C.r} ${C.dim}${w}${C.r}`));
  }
  return games.length;
}

/* ---------- Statik dosya sunucu ---------- */

function send(res, status, body, type) {
  res.writeHead(status, { "Content-Type": type || "text/plain; charset=utf-8" });
  res.end(body);
}

/* Uzantisi yanlis olsa bile (ornek: .png uzantili JPEG) dogru icerik tipini bulur */
function sniffImageType(file, buf, fallback) {
  if (!/\.(png|jpe?g|webp|gif|avif|bmp)$/i.test(file)) return fallback;
  if (buf.length > 3 && buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) return "image/jpeg";
  if (buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) return "image/png";
  if (buf.length > 12 && buf.slice(0, 4).toString("latin1") === "RIFF" && buf.slice(8, 12).toString("latin1") === "WEBP") return "image/webp";
  if (buf.length > 3 && buf.slice(0, 3).toString("latin1") === "GIF") return "image/gif";
  if (buf.length > 2 && buf.slice(0, 2).toString("latin1") === "BM") return "image/bmp";
  return fallback;
}

const server = http.createServer((req, res) => {
  let urlPath = decodeURIComponent(req.url.split("?")[0]);
  if (urlPath === "/") urlPath = "/index.html";

  const full = path.join(ROOT, urlPath);
  const resolved = path.resolve(full);

  // Guvenlik: ROOT disina cikmayi engelle
  if (!resolved.startsWith(ROOT)) return send(res, 403, "403 - Yasak");

  fs.stat(resolved, (err, stat) => {
    if (err) return send(res, 404, "404 - Bulunamadi: " + urlPath, "text/html; charset=utf-8");

    let file = resolved;
    if (stat.isDirectory()) {
      const idx = path.join(resolved, "index.html");
      if (fs.existsSync(idx)) file = idx;
      else return send(res, 404, "404 - Klasor (index.html yok)", "text/html; charset=utf-8");
    }

    const ext = path.extname(file).toLowerCase();
    fs.readFile(file, (e2, data) => {
      if (e2) return send(res, 500, "500 - Okunamadi");
      res.writeHead(200, {
        "Content-Type": sniffImageType(file, data, MIME[ext] || "application/octet-stream"),
        "Cache-Control": "no-cache"
      });
      res.end(data);
    });
  });
});

/* ---------- Izleyici ---------- */

function startWatch() {
  if (!fs.existsSync(GAMES_DIR)) fs.mkdirSync(GAMES_DIR, { recursive: true });
  let timer = null;
  try {
    fs.watch(GAMES_DIR, { recursive: true }, () => {
      clearTimeout(timer);
      timer = setTimeout(() => writeManifest(false), 350);
    });
    console.log(`${C.cyan}Izleme acik:${C.r} ${C.dim}games/ klasorune oyun ekleyince otomatik guncellenir.${C.r}`);
  } catch (e) {
    console.log(`${C.yellow}Not:${C.r} ${C.dim}Otomatik izleme baslatilamadi (${e.message}). 'npm run build' kullanabilirsin.${C.r}`);
  }
}

function openBrowser(url) {
  const cmd = process.platform === "win32" ? `start "" "${url}"`
    : process.platform === "darwin" ? `open "${url}"` : `xdg-open "${url}"`;
  exec(cmd, () => {});
}

/* ---------- Baslat ---------- */

const gameCount = writeManifest(true);

server.listen(PORT, () => {
  const url = `http://localhost:${PORT}/`;
  console.log(`\n${C.b}${C.cyan}Emirix Game Hub${C.r} calisiyor`);
  console.log(`${C.dim}Adres:${C.r} ${C.b}${url}${C.r}`);
  console.log(`${C.dim}Oyun sayisi:${C.r} ${gameCount}`);
  console.log(`${C.dim}Durdurmak icin:${C.r} Ctrl + C\n`);
  if (WATCH) startWatch();
  if (!process.env.NO_OPEN) openBrowser(url);
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.log(`\n${C.yellow}Port ${PORT} kullanimda.${C.r} Baska port: ${C.b}PORT=3000 npm run dev${C.r}\n`);
  } else {
    console.log(`\nSunucu hatasi: ${err.message}\n`);
  }
  process.exit(1);
});
