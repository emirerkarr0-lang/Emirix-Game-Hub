/* ============================================================
   Emirix Game Hub - site mantığı
   data/games.json dosyasını okur, kartları çizer, oyunu açar.
   Bu dosyayı elle düzenlemene gerek yok. Tool (npm run build)
   data/games.json'u otomatik üretir.
   ============================================================ */

const state = { all: [], query: "", tag: "all" };

const gridEl = document.getElementById("grid");
const emptyEl = document.getElementById("empty");
const tagsEl = document.getElementById("tags");
const searchEl = document.getElementById("search");
const statGames = document.getElementById("statGames");
const statTags = document.getElementById("statTags");
const statFeatured = document.getElementById("statFeatured");

const player = document.getElementById("player");
const frame = document.getElementById("pFrame");
const pTitle = document.getElementById("pTitle");
const pOpen = document.getElementById("pOpen");
const pBack = document.getElementById("pBack");

/* ---------- Yardımcılar ---------- */

// İsimden kararlı iki renk üretir (kapağı olmayan oyunlar için).
function colorsFor(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  const a = h % 360;
  const b = (a + 60 + (h >> 3) % 120) % 360;
  return [`hsl(${a},70%,52%)`, `hsl(${b},70%,42%)`];
}

function initials(name) {
  return name.trim().split(/\s+/).slice(0, 2)
    .map(w => (w[0] ? w[0].toUpperCase() : "")).join("");
}

function fallbackThumb(name) {
  const [c1, c2] = colorsFor(name);
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 200'>` +
    `<defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'>` +
    `<stop offset='0' stop-color='${c1}'/><stop offset='1' stop-color='${c2}'/>` +
    `</linearGradient></defs><rect width='320' height='200' fill='url(#g)'/></svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

/* ---------- Yükleme ---------- */

async function load() {
  try {
    const res = await fetch("data/games.json?v=" + Date.now(), { cache: "no-store" });
    if (!res.ok) throw new Error("games.json bulunamadi (" + res.status + ")");
    const data = await res.json();
    state.all = Array.isArray(data.games) ? data.games : [];
  } catch (err) {
    console.error(err);
    renderEmpty("data/games.json okunamadi. Terminalde <code>npm run build</code> calistir.");
    return;
  }
  buildTags();
  renderStats();
  render();
}

/* ---------- Etiketler ---------- */

function buildTags() {
  const set = new Set();
  state.all.forEach(g => (g.tags || []).forEach(t => set.add(t)));
  const tags = ["all", ...Array.from(set).sort()];
  tagsEl.innerHTML = "";
  tags.forEach(t => {
    const chip = document.createElement("button");
    chip.className = "chip" + (t === state.tag ? " active" : "");
    chip.textContent = t === "all" ? "Tümü" : t;
    chip.onclick = () => {
      state.tag = t;
      document.querySelectorAll(".chip").forEach(c => c.classList.remove("active"));
      chip.classList.add("active");
      render();
    };
    tagsEl.appendChild(chip);
  });
}

/* ---------- İstatistikler ---------- */

function renderStats() {
  const tagCount = new Set();
  state.all.forEach(g => (g.tags || []).forEach(t => tagCount.add(t)));
  statGames.textContent = state.all.length;
  statTags.textContent = tagCount.size;
  statFeatured.textContent = state.all.filter(g => g.featured).length;
}

/* ---------- Kart çizimi ---------- */

function render() {
  const q = state.query.trim().toLowerCase();
  const list = state.all.filter(g => {
    const matchTag = state.tag === "all" || (g.tags || []).includes(state.tag);
    const hay = (g.name + " " + (g.description || "") + " " + (g.tags || []).join(" ")).toLowerCase();
    return matchTag && (!q || hay.includes(q));
  });

  if (list.length === 0) {
    renderEmpty(state.all.length === 0
      ? "'games/' klasörüne oyun koyup <code>npm run build</code> çalıştır."
      : "Aramana uygun oyun bulunamadı. 🔍");
    gridEl.innerHTML = "";
    return;
  }

  emptyEl.classList.add("hidden");
  gridEl.innerHTML = "";
  list.forEach(g => gridEl.appendChild(card(g)));
}

function card(g) {
  const el = document.createElement("article");
  el.className = "card";

  const thumb = document.createElement("div");
  thumb.className = "thumb";
  if (g.thumbnail) {
    thumb.style.backgroundImage = "url('" + g.thumbnail + "')";
  } else {
    thumb.style.background = "url(\"" + fallbackThumb(g.name) + "\") center/cover";
    const ini = document.createElement("div");
    ini.className = "initials";
    ini.textContent = initials(g.name);
    thumb.appendChild(ini);
  }

  if (g.featured) {
    const b = document.createElement("span");
    b.className = "badge";
    b.textContent = "⭐ Öne çıkan";
    el.appendChild(b);
  }

  const body = document.createElement("div");
  body.className = "card-body";
  const h3 = document.createElement("h3");
  h3.textContent = g.name;
  const p = document.createElement("p");
  p.textContent = g.description || "Açıklama yok.";
  body.appendChild(h3);
  body.appendChild(p);

  if (g.tags && g.tags.length) {
    const tw = document.createElement("div");
    tw.className = "card-tags";
    g.tags.slice(0, 4).forEach(t => {
      const s = document.createElement("span");
      s.textContent = t;
      tw.appendChild(s);
    });
    body.appendChild(tw);
  }

  const play = document.createElement("button");
  play.className = "play";
  play.title = "Oyna";
  play.textContent = "▶";

  el.appendChild(thumb);
  el.appendChild(body);
  el.appendChild(play);
  el.onclick = () => openGame(g);
  return el;
}

function renderEmpty(html) {
  emptyEl.innerHTML = "<h2>Henüz oyun yok 🎮</h2><p>" + html + "</p>";
  emptyEl.classList.remove("hidden");
}

/* ---------- Oyun oynatıcı ---------- */

function openGame(g) {
  pTitle.textContent = g.name;
  pOpen.href = g.url;
  frame.src = g.url;
  player.classList.remove("hidden");
  document.body.style.overflow = "hidden";
  if (location.hash !== "#" + g.id) history.pushState(null, "", "#" + g.id);
}

function closeGame() {
  player.classList.add("hidden");
  frame.src = "about:blank";
  document.body.style.overflow = "";
  if (location.hash) history.pushState(null, "", " ");
}

pBack.onclick = closeGame;
addEventListener("keydown", e => {
  if (e.key === "Escape" && !player.classList.contains("hidden")) closeGame();
});

/* ---------- Olaylar ---------- */

searchEl.addEventListener("input", e => {
  state.query = e.target.value;
  render();
});

/* ---------- Başlat ---------- */

load();
