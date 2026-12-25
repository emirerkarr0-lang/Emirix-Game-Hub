/* ============================================================
   Emirix Game Hub — site mantığı
   data/games.json'u okur; sekmeler (son oynanan / tümü / favoriler),
   localStorage kayıtları, arama, arka plan ve oyun oynatıcıyı yönetir.
   Tool: npm run build  →  data/games.json üretir.
   ============================================================ */

const LS = {
  fav: "emirix.favorites",
  recent: "emirix.recent",
  plays: "emirix.plays",
  tab: "emirix.tab"
};

const TABS = { recent: "Son Oynadıkların", all: "Tüm Oyunlar", favorites: "Favorilerin" };

const state = {
  all: [],
  byId: new Map(),
  query: "",
  tag: "all",
  tab: "all",
  favorites: new Set(),
  recent: [],     // [{ id, at }] — en yeni başta
  plays: {},      // id -> kaç kez oynandı
  openId: null
};

/* ---------- localStorage ---------- */

function lsGet(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
  catch (e) { return fallback; }
}
function lsSet(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
}

function loadStore() {
  const fav = lsGet(LS.fav, []);
  state.favorites = new Set(Array.isArray(fav) ? fav : []);
  const rec = lsGet(LS.recent, []);
  state.recent = Array.isArray(rec) ? rec.filter(r => r && r.id) : [];
  const plays = lsGet(LS.plays, {});
  state.plays = (plays && typeof plays === "object") ? plays : {};
  const tab = lsGet(LS.tab, "all");
  if (TABS[tab]) state.tab = tab;
}

/* ---------- Küçük yardımcılar ---------- */

function timeAgo(ts) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 45) return "az önce";
  const m = Math.floor(s / 60);
  if (m < 60) return m + " dk önce";
  const h = Math.floor(m / 60);
  if (h < 24) return h + " saat önce";
  const d = Math.floor(h / 24);
  if (d < 7) return d + " gün önce";
  return new Date(ts).toLocaleDateString("tr-TR");
}

function initials(name) {
  return name.trim().split(/\s+/).slice(0, 2)
    .map(w => (w[0] ? w[0].toUpperCase() : "")).join("");
}

function colorsFor(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  const a = h % 360, b = (a + 55 + (h >> 3) % 130) % 360;
  return [`hsl(${a},72%,56%)`, `hsl(${b},68%,42%)`];
}

function fallbackThumb(name) {
  const [c1, c2] = colorsFor(name);
  const svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 200'>" +
    "<defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'>" +
    "<stop offset='0' stop-color='" + c1 + "'/><stop offset='1' stop-color='" + c2 + "'>" +
    "</stop></linearGradient></defs><rect width='320' height='200' fill='url(#g)'/></svg>";
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

function hay(g) {
  return (g.name + " " + (g.description || "") + " " + (g.tags || []).join(" ")).toLowerCase();
}

function gameById(id) { return state.byId.get(id); }
function recentGames() { return state.recent.map(r => gameById(r.id)).filter(Boolean); }
function favoriteGames() { return state.all.filter(g => state.favorites.has(g.id)); }

/* ---------- DOM ---------- */

const $ = (s) => document.querySelector(s);
const el = {
  nav: $("#navbar"), tabs: $("#tabs"), filters: $("#filters"), grid: $("#grid"),
  empty: $("#empty"), search: $("#search"), searchClear: $("#searchClear"),
  viewTitle: $("#viewTitle"), viewSub: $("#viewSub"),
  player: $("#player"), frame: $("#pFrame"), pTitle: $("#pTitle"), pMeta: $("#pMeta"),
  pBack: $("#pBack"), pFav: $("#pFav"), pReload: $("#pReload"), pOpen: $("#pOpen"),
  toast: $("#toast")
};

/* ---------- Yükleme ---------- */

async function load() {
  loadStore();
  syncTabsUI();
  try {
    const res = await fetch("data/games.json?v=" + Date.now(), { cache: "no-store" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    state.all = Array.isArray(data.games) ? data.games : [];
  } catch (err) {
    console.error(err);
    state.all = [];
    render();
    emptyView("⚠️", "Liste yüklenemedi",
      "<code>data/games.json</code> okunamadı. Terminalde <code>npm run build</code> çalıştır.");
    return;
  }
  buildIndex();
  updateCounts();
  render();
  handleHash();
}

function buildIndex() {
  state.byId = new Map(state.all.map(g => [g.id, g]));
  // Artık var olmayan oyunların kayıtlarını temizle
  const favs = [...state.favorites].filter(id => state.byId.has(id));
  if (favs.length !== state.favorites.size) { state.favorites = new Set(favs); lsSet(LS.fav, favs); }
  const rec = state.recent.filter(r => state.byId.has(r.id));
  if (rec.length !== state.recent.length) { state.recent = rec; lsSet(LS.recent, rec); }
}

/* ---------- Sayaçlar / sekmeler ---------- */

function updateCounts() {
  const a = document.querySelector('[data-count="recent"]');
  const b = document.querySelector('[data-count="all"]');
  const c = document.querySelector('[data-count="favorites"]');
  if (a) a.textContent = recentGames().length;
  if (b) b.textContent = state.all.length;
  if (c) c.textContent = state.favorites.size;
}

function syncTabsUI() {
  document.querySelectorAll(".tab").forEach(btn =>
    btn.classList.toggle("active", btn.dataset.tab === state.tab));
}

function setTab(tab) {
  if (!TABS[tab] || tab === state.tab) { scrollToTop(); return; }
  state.tab = tab;
  lsSet(LS.tab, tab);
  syncTabsUI();
  render({ animate: true });
  scrollToTop();
}

function scrollToTop() { window.scrollTo({ top: 0, behavior: "smooth" }); }

/* ---------- Başlık / filtreler / boş durum ---------- */

function renderHead() {
  const titles = { recent: "Son Oynadıkların", all: "Tüm Oyunlar", favorites: "Favorilerin" };
  el.viewTitle.textContent = titles[state.tab];
  let sub = "";
  if (state.tab === "recent")
    sub = recentGames().length ? recentGames().length + " oyun — en yeni başta." : "Oynadığın oyunlar burada listelenir.";
  else if (state.tab === "favorites")
    sub = state.favorites.size ? state.favorites.size + " oyun favorilerinde." : "Kalp ile işaretlediğin oyunlar burada.";
  else
    sub = state.all.length ? state.all.length + " oyun koleksiyonunda." : "Henüz oyun eklenmedi.";
  el.viewSub.textContent = sub;
}

function renderFilters() {
  if (state.tab !== "all") { el.filters.classList.add("hidden"); el.filters.innerHTML = ""; return; }
  const set = new Set();
  state.all.forEach(g => (g.tags || []).forEach(t => set.add(t)));
  if (set.size === 0) { el.filters.classList.add("hidden"); el.filters.innerHTML = ""; return; }

  el.filters.classList.remove("hidden");
  el.filters.innerHTML = "";
  const tags = ["all", ...Array.from(set).sort((x, y) => x.localeCompare(y, "tr"))];
  tags.forEach(t => {
    const c = document.createElement("button");
    c.className = "chip" + (t === state.tag ? " active" : "");
    c.textContent = t === "all" ? "Tümü" : t;
    c.onclick = () => { state.tag = t; renderFilters(); render({ animate: false }); };
    el.filters.appendChild(c);
  });
}

function emptyView(icon, title, text, action) {
  el.grid.innerHTML = "";
  el.empty.classList.remove("hidden");
  el.empty.innerHTML = "<span class='em-ico'>" + icon + "</span><h2>" + title + "</h2><p>" + text + "</p>";
  if (action) {
    const b = document.createElement("button");
    b.className = "em-btn";
    b.textContent = action.label;
    b.onclick = action.fn;
    el.empty.appendChild(b);
  }
}
function hideEmpty() { el.empty.classList.add("hidden"); el.empty.innerHTML = ""; }

/* ---------- Çizim ---------- */

function render(opts) {
  opts = opts || {};
  const animate = opts.animate !== false;

  renderHead();
  renderFilters();

  let list;
  if (state.tab === "recent") list = recentGames();
  else if (state.tab === "favorites") list = favoriteGames();
  else list = state.all.slice();

  const q = state.query.trim().toLowerCase();
  if (q) list = list.filter(g => hay(g).includes(q));
  if (state.tab === "all" && state.tag !== "all")
    list = list.filter(g => (g.tags || []).includes(state.tag));

  if (list.length === 0) { emptyFor(); return; }

  hideEmpty();
  el.grid.innerHTML = "";
  list.forEach((g, i) => {
    const c = card(g);
    if (animate && i < 18) { c.classList.add("card-anim"); c.style.animationDelay = (i * 32) + "ms"; }
    el.grid.appendChild(c);
  });
}

function emptyFor() {
  if (state.all.length === 0) {
    emptyView("🎮", "Henüz oyun yok",
      "Oyun eklemek için <code>games/</code> klasörüne bir oyun (index.html) koy ve <code>npm run build</code> çalıştır.");
    return;
  }
  if (state.tab === "recent") {
    emptyView("🕑", "Henüz oyun oynamadın",
      "Bir oyunu açtığında burada en son oynadıkların listelenir.",
      { label: "Tüm oyunlara göz at", fn: () => setTab("all") });
    return;
  }
  if (state.tab === "favorites") {
    emptyView("⭐", "Favorin yok",
      "Kartların sağ üstündeki kalbe tıklayarak oyunları favorilerine ekle.",
      { label: "Tüm oyunlara göz at", fn: () => setTab("all") });
    return;
  }
  emptyView("🔍", "Sonuç bulunamadı", "Aramana uygun oyun yok. Farklı bir kelime dene.");
}

/* ---------- Kart ---------- */

const ICON = {
  play: "<svg viewBox='0 0 24 24' fill='currentColor'><path d='M8 5.2v13.6l11.3-6.8z'/></svg>",
  heart: "<svg viewBox='0 0 24 24'><path d='M12 20.3l-1.4-1.3C5.4 14.4 2 11.4 2 7.6 2 4.6 4.5 2 7.6 2c1.7 0 3.3.8 4.4 2.1C13.1 2.8 14.7 2 16.4 2 19.5 2 22 4.6 22 7.6c0 3.8-3.4 6.8-8.6 11.4L12 20.3z'/></svg>"
};

function card(g) {
  const isFav = state.favorites.has(g.id);
  const c = document.createElement("article");
  c.className = "card";
  c.dataset.id = g.id;
  c.tabIndex = 0;
  c.setAttribute("role", "button");
  c.setAttribute("aria-label", g.name + " oyununu aç");

  // Kapak
  const thumb = document.createElement("div");
  thumb.className = "thumb";
  const ph = document.createElement("div");
  ph.className = "ph";
  ph.style.backgroundImage = "url(\"" + (g.thumbnail || fallbackThumb(g.name)) + "\")";
  thumb.appendChild(ph);
  if (!g.thumbnail) {
    const ini = document.createElement("span");
    ini.className = "initials";
    ini.textContent = initials(g.name);
    thumb.appendChild(ini);
  }

  // Oyna butonu
  const play = document.createElement("button");
  play.className = "play";
  play.type = "button";
  play.title = "Oyna";
  play.innerHTML = ICON.play;
  play.onclick = (e) => { e.stopPropagation(); openGame(g); };
  thumb.appendChild(play);

  // Favori
  const fav = document.createElement("button");
  fav.className = "fav" + (isFav ? " on" : "");
  fav.type = "button";
  fav.title = isFav ? "Favorilerden çıkar" : "Favorilere ekle";
  fav.setAttribute("aria-pressed", String(isFav));
  fav.innerHTML = ICON.heart;
  fav.onclick = (e) => { e.stopPropagation(); toggleFav(g); };
  c.appendChild(fav);

  if (g.featured) {
    const b = document.createElement("span");
    b.className = "badge";
    b.textContent = "Öne Çıkan";
    c.appendChild(b);
  }

  // Gövde
  const body = document.createElement("div");
  body.className = "card-body";
  const h3 = document.createElement("h3");
  h3.textContent = g.name;
  const desc = document.createElement("p");
  desc.className = "desc";
  desc.textContent = g.description || "Açıklama yok.";
  body.appendChild(h3);
  body.appendChild(desc);

  if (g.tags && g.tags.length) {
    const tw = document.createElement("div");
    tw.className = "card-tags";
    g.tags.slice(0, 3).forEach(t => {
      const s = document.createElement("span");
      s.textContent = t;
      tw.appendChild(s);
    });
    body.appendChild(tw);
  }

  if (state.tab === "recent") {
    const r = state.recent.find(x => x.id === g.id);
    const plays = state.plays[g.id] || 0;
    const meta = document.createElement("div");
    meta.className = "meta";
    meta.innerHTML = "<b>" + (r ? timeAgo(r.at) : "") + "</b>" +
      (plays ? "<span class='sep'></span><span>" + plays + " kez oynandı</span>" : "");
    body.appendChild(meta);
  }

  c.appendChild(thumb);
  c.appendChild(body);
  c.onclick = () => openGame(g);
  c.onkeydown = (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openGame(g); }
  };
  return c;
}

/* ---------- Favori ---------- */

function toggleFav(g) {
  const on = state.favorites.has(g.id);
  if (on) { state.favorites.delete(g.id); toast("Favorilerden çıkarıldı"); }
  else { state.favorites.add(g.id); toast("Favorilere eklendi ⭐"); }
  lsSet(LS.fav, [...state.favorites]);
  updateCounts();
  if (state.openId === g.id) syncPlayerFav();
  if (state.tab === "favorites") render({ animate: false });
  else updateFavButtons();
}

function updateFavButtons() {
  el.grid.querySelectorAll(".card").forEach(c => {
    const on = state.favorites.has(c.dataset.id);
    const b = c.querySelector(".fav");
    if (!b) return;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", String(on));
    b.title = on ? "Favorilerden çıkar" : "Favorilere ekle";
  });
}

/* ---------- Oyun oynatıcı ---------- */

function openGame(g, opts) {
  opts = opts || {};
  state.openId = g.id;

  if (!opts.silent) {
    const now = Date.now();
    state.recent = [{ id: g.id, at: now }, ...state.recent.filter(r => r.id !== g.id)].slice(0, 40);
    state.plays[g.id] = (state.plays[g.id] || 0) + 1;
    lsSet(LS.recent, state.recent);
    lsSet(LS.plays, state.plays);
    updateCounts();
  }

  el.pTitle.textContent = g.name;
  el.pMeta.textContent = ((g.tags && g.tags.length) ? g.tags.join(" · ") + "  ·  " : "") + "Emirix Game Hub";
  el.pOpen.href = g.url;
  el.frame.src = g.url;
  el.player.classList.remove("hidden");
  document.body.style.overflow = "hidden";
  syncPlayerFav();

  if (state.tab === "recent") render({ animate: false });
  if (!opts.silent && location.hash !== "#" + g.id)
    history.pushState({ game: g.id }, "", "#" + g.id);
}

function closeGame() {
  el.player.classList.add("hidden");
  el.frame.src = "about:blank";
  document.body.style.overflow = "";
  state.openId = null;
  if (location.hash) history.replaceState(null, "", location.pathname + location.search);
  if (state.tab === "recent") render({ animate: false });
}

function syncPlayerFav() {
  const on = !!(state.openId && state.favorites.has(state.openId));
  el.pFav.classList.toggle("on", on);
  el.pFav.title = on ? "Favorilerden çıkar" : "Favorilere ekle";
}

function handleHash() {
  const id = decodeURIComponent(location.hash.replace(/^#/, ""));
  const g = id && gameById(id);
  if (g) openGame(g, { silent: true });
}

/* ---------- Toast ---------- */

let toastTimer = null;
function toast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove("show"), 1800);
}

/* ---------- Navbar: aşağı inince gizle, yukarı çıkınca göster ---------- */

let lastY = window.scrollY || 0;
let scrollTick = false;
function onScroll() {
  const y = window.scrollY || 0;
  if (y > lastY + 4 && y > 150) el.nav.classList.add("nav-hidden");
  else if (y < lastY - 4 || y <= 150) el.nav.classList.remove("nav-hidden");
  el.nav.classList.toggle("nav-scrolled", y > 8);
  lastY = y;
}
function setNavHeight() {
  document.documentElement.style.setProperty("--nav-h", el.nav.offsetHeight + "px");
}

/* ---------- Hareketli arka plan ---------- */

function initBackground() {
  const cv = document.getElementById("bgCanvas");
  if (!cv || !cv.getContext) return;
  const ctx = cv.getContext("2d");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hues = [212, 250, 275, 190];
  let w = 0, h = 0, dpr = 1, parts = [];

  function spawn() {
    return {
      x: Math.random() * w, y: Math.random() * h,
      r: (Math.random() * 1.5 + 0.5) * dpr,
      vx: (Math.random() - 0.5) * 0.25 * dpr,
      vy: (Math.random() - 0.5) * 0.25 * dpr,
      a: Math.random() * 0.5 + 0.2,
      hue: hues[(Math.random() * hues.length) | 0]
    };
  }
  function paint() {
    ctx.clearRect(0, 0, w, h);
    for (const p of parts) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = "hsla(" + p.hue + ", 85%, 72%, " + p.a + ")";
      ctx.fill();
    }
  }
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = cv.width = Math.floor(window.innerWidth * dpr);
    h = cv.height = Math.floor(window.innerHeight * dpr);
    const count = Math.max(24, Math.min(80, Math.round(window.innerWidth / 18)));
    parts = Array.from({ length: count }, spawn);
    paint();
  }
  function step() {
    for (const p of parts) {
      p.x += p.vx; p.y += p.vy;
      if (p.x < -10) p.x = w + 10; else if (p.x > w + 10) p.x = -10;
      if (p.y < -10) p.y = h + 10; else if (p.y > h + 10) p.y = -10;
    }
    paint();
    requestAnimationFrame(step);
  }
  resize();
  window.addEventListener("resize", resize);
  if (!reduce) requestAnimationFrame(step);
}

function initSpotlight() {
  let mx = 0, my = 0, queued = false;
  window.addEventListener("pointermove", (e) => {
    mx = e.clientX; my = e.clientY;
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      const root = document.documentElement.style;
      root.setProperty("--mx", mx + "px");
      root.setProperty("--my", my + "px");
      queued = false;
    });
  }, { passive: true });
}

/* ---------- Başlat ---------- */

function init() {
  document.querySelectorAll(".tab").forEach(btn => {
    btn.onclick = () => setTab(btn.dataset.tab);
  });
  const brand = document.getElementById("brandHome");
  if (brand) brand.onclick = (e) => { e.preventDefault(); setTab("all"); };

  el.search.addEventListener("input", (e) => {
    state.query = e.target.value;
    el.searchClear.classList.toggle("hidden", !state.query);
    render({ animate: false });
  });
  el.searchClear.onclick = () => {
    state.query = ""; el.search.value = "";
    el.searchClear.classList.add("hidden");
    el.search.focus();
    render({ animate: false });
  };

  el.pBack.onclick = closeGame;
  el.pFav.onclick = () => { const g = gameById(state.openId); if (g) toggleFav(g); };
  el.pReload.onclick = () => {
    try { el.frame.contentWindow.location.reload(); }
    catch (e) { el.frame.src = el.frame.src; }
  };
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !el.player.classList.contains("hidden")) closeGame();
    else if (e.key === "/" && document.activeElement !== el.search) { e.preventDefault(); el.search.focus(); }
  });

  window.addEventListener("scroll", () => {
    if (scrollTick) return;
    scrollTick = true;
    requestAnimationFrame(() => { onScroll(); scrollTick = false; });
  }, { passive: true });

  window.addEventListener("resize", setNavHeight);
  setNavHeight();
  window.addEventListener("load", setNavHeight);

  initBackground();
  initSpotlight();
  load();
}

init();
