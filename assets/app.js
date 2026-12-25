/* ============================================================
   EMIRIX GAME HUB — site mantığı
   data/games.json okunur; keşfet / kütüphane / favoriler /
   son oynananlar / istek listesi / profil / başarımlar /
   istatistikler / ayarlar bölümleri ve oyun oynatıcı yönetilir.

   LocalStorage anahtarları:
     emirix.favorites, emirix.recent, emirix.plays, emirix.tab  (mevcut)
     emirix.v2.*                                                (yeni)
   ============================================================ */

const LS = {
  /* mevcut anahtarlar — korunur */
  fav: "emirix.favorites",
  recent: "emirix.recent",
  plays: "emirix.plays",
  tab: "emirix.tab",
  /* yeni, sürümlü anahtarlar */
  wishlist: "emirix.v2.wishlist",
  profile: "emirix.v2.profile",
  achievements: "emirix.v2.achievements",
  playtime: "emirix.v2.playtime",
  settings: "emirix.v2.settings",
  notifications: "emirix.v2.notifications",
  daily: "emirix.v2.daily",
  sort: "emirix.v2.sort"
};

const VIEWS = ["discover", "library", "favorites", "recent", "wishlist", "search", "profile", "achievements", "stats", "settings"];
const OLD_TABS = { home: "discover", all: "library", recent: "recent", favorites: "favorites" };

const state = {
  all: [],
  byId: new Map(),
  view: "discover",
  query: "",
  tag: "all",
  sort: "default",
  favorites: new Set(),
  wishlist: new Set(),
  recent: [],
  plays: {},
  playtime: {},
  profile: { name: "Oyuncu", avatar: "nova", since: Date.now(), level: 1 },
  achievements: {},
  settings: { theme: "dark", accent: "pink", density: "comfortable", reduceMotion: false },
  notifications: [],
  daily: { date: "", gameId: "" },
  openId: null,
  detailId: null,
  heroIndex: 0,
  heroTimer: null,
  playClock: null,
  playFrom: 0
};

/* ---------- localStorage ---------- */

function lsGet(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : JSON.parse(v);
  } catch (e) { return fallback; }
}

function lsSet(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
}

function lsDel(key) {
  try { localStorage.removeItem(key); } catch (e) {}
}

/* ---------- Avatarlar ---------- */

const AVATARS = [
  { id: "nova", name: "Nova", bg: "#2A141E", fg: "#F0487F" },
  { id: "ember", name: "Ember", bg: "#2B2114", fg: "#E0A45C" },
  { id: "frost", name: "Frost", bg: "#15202A", fg: "#7FB6D9" },
  { id: "moss", name: "Moss", bg: "#16241C", fg: "#6FBF8B" },
  { id: "coral", name: "Coral", bg: "#2A1A18", fg: "#E5806A" },
  { id: "lime", name: "Lime", bg: "#1D2412", fg: "#A8C765" },
  { id: "teal", name: "Teal", bg: "#12211F", fg: "#3FB6A8" },
  { id: "void", name: "Void", bg: "#1B1B22", fg: "#B9B9C6" }
];

function avatarSVG(id) {
  const a = AVATARS.find(x => x.id === id) || AVATARS[0];
  return "<svg viewBox='0 0 64 64' aria-hidden='true'>" +
    "<rect width='64' height='64' rx='12' fill='" + a.bg + "'/>" +
    "<circle cx='32' cy='23' r='11' fill='" + a.fg + "'/>" +
    "<path d='M9 60c1.6-12.4 11-19.6 23-19.6S53.4 47.6 55 60z' fill='" + a.fg + "' opacity='.82'/>" +
    "<rect x='1' y='1' width='62' height='62' rx='12' fill='none' stroke='" + a.fg + "' stroke-opacity='.3'/>" +
    "</svg>";
}

/* ---------- Başarımlar ---------- */

const ACHIEVEMENTS = [
  {
    id: "first-launch", title: "İlk Başlangıç", desc: "İlk oyununu başlat.",
    xp: 50, icon: "play",
    goal: () => 1, progress: () => uniquePlayed()
  },
  {
    id: "explorer", title: "Kaşif", desc: "5 farklı oyunu başlat.",
    xp: 150, icon: "compass",
    goal: () => 5, progress: () => uniquePlayed()
  },
  {
    id: "collector", title: "Koleksiyoner", desc: "5 oyunu favorilerine ekle.",
    xp: 120, icon: "heart",
    goal: () => 5, progress: () => state.favorites.size
  },
  {
    id: "dedicated", title: "Adanmış Oyuncu", desc: "5 saat oyun süresi kaydet.",
    xp: 300, icon: "clock", seconds: true,
    goal: () => 18000, progress: () => totalPlaySeconds()
  },
  {
    id: "completionist", title: "Tamamlayıcı", desc: "Mevcut tüm oyunları en az bir kez aç.",
    xp: 400, icon: "trophy",
    goal: () => state.all.length, progress: () => state.all.filter(g => state.playtime[g.id]).length
  },
  {
    id: "wishmaster", title: "İstek Avcısı", desc: "3 oyunu istek listesine ekle.",
    xp: 100, icon: "bookmark",
    goal: () => 3, progress: () => state.wishlist.size
  }
];

/* ---------- Yardımcılar ---------- */

function esc(s) {
  return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function initials(name) {
  return String(name).trim().split(/\s+/).slice(0, 2)
    .map(w => (w[0] ? w[0].toUpperCase() : "")).join("");
}

function gameById(id) { return state.byId.get(id); }

function hay(g) {
  return (g.name + " " + (g.description || "") + " " + (g.tags || []).join(" ")).toLowerCase();
}

function fmtTime(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  if (sec <= 0) return "0 dk";
  if (sec < 60) return sec + " sn";
  const m = Math.floor(sec / 60);
  if (m < 60) return m + " dk";
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return rm ? h + " sa " + rm + " dk" : h + " sa";
}

function fmtTimeShort(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  if (sec < 60) return sec + " sn";
  const m = Math.round(sec / 60);
  if (m < 60) return m + " dk";
  return (m / 60).toFixed(1).replace(".", ",") + " sa";
}

function fmtDate(ts) {
  if (!ts) return "—";
  try {
    return new Date(ts).toLocaleDateString("tr-TR", { day: "2-digit", month: "short", year: "numeric" });
  } catch (e) { return "—"; }
}

function timeAgo(ts) {
  if (!ts) return "";
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 45) return "az önce";
  const m = Math.floor(s / 60);
  if (m < 60) return m + " dk önce";
  const h = Math.floor(m / 60);
  if (h < 24) return h + " saat önce";
  const d = Math.floor(h / 24);
  if (d < 7) return d + " gün önce";
  return fmtDate(ts);
}

function todayKey() {
  const d = new Date();
  const p = n => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}

function motionOK() { return !state.settings.reduceMotion; }

/* ---------- Kayıtlar ---------- */

function loadStores() {
  const fav = lsGet(LS.fav, []);
  state.favorites = new Set(Array.isArray(fav) ? fav.filter(x => typeof x === "string") : []);

  const wl = lsGet(LS.wishlist, []);
  state.wishlist = new Set(Array.isArray(wl) ? wl.filter(x => typeof x === "string") : []);

  const rec = lsGet(LS.recent, []);
  state.recent = Array.isArray(rec) ? rec.filter(r => r && r.id) : [];

  const plays = lsGet(LS.plays, {});
  state.plays = (plays && typeof plays === "object") ? plays : {};

  const pt = lsGet(LS.playtime, {});
  state.playtime = (pt && typeof pt === "object") ? pt : {};

  const prof = lsGet(LS.profile, null);
  state.profile = Object.assign({ name: "Oyuncu", avatar: "nova", since: Date.now(), level: 1 }, prof || {});
  if (!AVATARS.some(a => a.id === state.profile.avatar)) state.profile.avatar = AVATARS[0].id;

  const ach = lsGet(LS.achievements, {});
  state.achievements = (ach && typeof ach === "object") ? ach : {};

  const st = lsGet(LS.settings, null);
  state.settings = Object.assign({ theme: "dark", accent: "pink", density: "comfortable", reduceMotion: false, layout: "grid" }, st || {});
  if (state.settings.layout !== "list") state.settings.layout = "grid";

  const nt = lsGet(LS.notifications, []);
  state.notifications = Array.isArray(nt) ? nt.slice(0, 60) : [];

  const dl = lsGet(LS.daily, null);
  if (dl && typeof dl === "object") state.daily = Object.assign({ date: "", gameId: "" }, dl);

  const sort = lsGet(LS.sort, "default");
  if (["default", "az", "za", "newest", "played"].indexOf(sort) >= 0) state.sort = sort;

  const tab = lsGet(LS.tab, "discover");
  state.view = OLD_TABS[tab] || (VIEWS.indexOf(tab) >= 0 ? tab : "discover");
  if (state.view === "search") state.view = "discover";
}

function saveFavorites() { lsSet(LS.fav, Array.from(state.favorites)); }
function saveWishlist() { lsSet(LS.wishlist, Array.from(state.wishlist)); }
function saveRecent() { lsSet(LS.recent, state.recent); }
function savePlays() { lsSet(LS.plays, state.plays); }
function savePlaytime() { lsSet(LS.playtime, state.playtime); }
function saveProfile() { lsSet(LS.profile, state.profile); }
function saveAchievements() { lsSet(LS.achievements, state.achievements); }
function saveSettings() { lsSet(LS.settings, state.settings); }
function saveNotifications() { lsSet(LS.notifications, state.notifications.slice(0, 60)); }

/* ---------- İkonlar ---------- */

const ICON = {
  play: "<svg viewBox='0 0 24 24' aria-hidden='true'><path d='M8 5.4v13.2l10.8-6.6z' fill='currentColor'/></svg>",
  heart: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linejoin='round' aria-hidden='true'><path d='M12 20.3l-1.35-1.24C5.5 14.6 2.2 11.6 2.2 7.9 2.2 5 4.5 2.6 7.4 2.6c1.6 0 3.2.76 4.6 2.2 1.4-1.44 3-2.2 4.6-2.2 2.9 0 5.2 2.4 5.2 5.3 0 3.7-3.3 6.7-8.45 11.16L12 20.3z'/></svg>",
  bookmark: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linejoin='round' aria-hidden='true'><path d='M7 4h10a1.4 1.4 0 0 1 1.4 1.4V20l-6.4-3.4L5.6 20V5.4A1.4 1.4 0 0 1 7 4z'/></svg>",
  clock: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linecap='round' aria-hidden='true'><circle cx='12' cy='12' r='8.4'/><path d='M12 7.4V12l3.1 1.9'/></svg>",
  search: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linecap='round' aria-hidden='true'><circle cx='11' cy='11' r='6.8'/><path d='M20 20l-3.6-3.6'/></svg>",
  grid: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.7' aria-hidden='true'><rect x='3.2' y='3.2' width='7.4' height='7.4' rx='1.8'/><rect x='13.4' y='3.2' width='7.4' height='7.4' rx='1.8'/><rect x='3.2' y='13.4' width='7.4' height='7.4' rx='1.8'/><rect x='13.4' y='13.4' width='7.4' height='7.4' rx='1.8'/></svg>",
  alert: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M12 4.6 21 19.4H3z'/><path d='M12 10v4'/><path d='M12 16.6h.01'/></svg>",
  compass: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.7' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='12' r='8.4'/><path d='M15.2 8.8l-1.9 4.5-4.5 1.9 1.9-4.5z'/></svg>",
  trophy: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M7 4h10v4.2a5 5 0 0 1-10 0z'/><path d='M7 5.6H4.4v2.2a3 3 0 0 0 2.8 2.9'/><path d='M17 5.6h2.6v2.2a3 3 0 0 1-2.8 2.9'/><path d='M12 13.2V16.6'/><path d='M8.6 20h6.8'/></svg>",
  star: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.7' stroke-linejoin='round' aria-hidden='true'><path d='M12 4.2l2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4-3.9-3.8 5.4-.8z'/></svg>",
  bell: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M18 15.6V10a6 6 0 1 0-12 0v5.6L4.4 18h15.2z'/><path d='M10 21h4'/></svg>",
  check: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M5 12.6l4.6 4.4L19 7.4'/></svg>"
};

/* ---------- DOM ---------- */

const $ = s => document.querySelector(s);

const els = {
  navbar: $("#navbar"), brand: $("#brandHome"), navMain: $("#navMain"), burger: $("#navBurger"),
  searchForm: $("#searchForm"), search: $("#search"), searchClear: $("#searchClear"),
  bell: $("#bellBtn"), bellBadge: $("#bellBadge"), notifPanel: $("#notifPanel"), notifList: $("#notifList"),
  notifEmpty: $("#notifEmpty"), notifMarkAll: $("#notifMarkAll"),
  profileBtn: $("#profileBtn"), profileMenu: $("#profileMenu"), menuAvatar: $("#menuAvatar"),
  menuName: $("#menuName"), menuLevel: $("#menuLevel"), navAvatar: $("#navAvatar"), navLevel: $("#navLevel"),
  sidebar: $("#sidebar"), sideBackdrop: $("#sideBackdrop"),
  quickBox: $("#quickBox"), quickList: $("#quickList"), viewToggle: $("#viewToggle"),

  hero: $("#hero"), heroStage: $("#heroStage"), heroPrev: $("#heroPrev"), heroNext: $("#heroNext"), heroDots: $("#heroDots"),
  dailySection: $("#dailySection"), dailyCard: $("#dailyCard"),
  continueSection: $("#continueSection"), continueRow: $("#continueRow"),

  slotDiscover: $("#slotDiscover"), slotLibrary: $("#slotLibrary"),
  collection: $("#collection"), collectionTitle: $("#collectionTitle"), collectionSub: $("#collectionSub"),
  collectionCount: $("#collectionCount"), sortSelect: $("#sortSelect"), categoryTabs: $("#categoryTabs"),
  grid: $("#grid"), empty: $("#empty"),

  favSub: $("#favSub"), favCount: $("#favCount"), gridFavorites: $("#gridFavorites"), emptyFavorites: $("#emptyFavorites"),
  recentSub: $("#recentSub"), recentCount: $("#recentCount"), gridRecent: $("#gridRecent"), emptyRecent: $("#emptyRecent"),
  wishSub: $("#wishSub"), wishCount: $("#wishCount"), gridWishlist: $("#gridWishlist"), emptyWishlist: $("#emptyWishlist"),
  searchTitle: $("#searchTitle"), searchCount: $("#searchCount"), searchSub: $("#searchSub"),
  gridSearch: $("#gridSearch"), emptySearch: $("#emptySearch"),

  profileHero: $("#profileHero"), profileName: $("#profileName"), profileSave: $("#profileSave"), avatarPicker: $("#avatarPicker"),
  achSub: $("#achSub"), achProgress: $("#achProgress"), achList: $("#achList"),
  statCards: $("#statCards"), playChart: $("#playChart"), statsRecent: $("#statsRecent"),

  themeSeg: $("#themeSeg"), accentSeg: $("#accentSeg"), densitySeg: $("#densitySeg"), motionSwitch: $("#motionSwitch"),
  resetProfile: $("#resetProfile"), clearData: $("#clearData"),

  footerCount: $("#footerCount"), footerFav: $("#footerFav"), year: $("#year"),

  detailModal: $("#detailModal"), detailArt: $("#detailArt"), detailKicker: $("#detailKicker"),
  detailTitle: $("#detailTitle"), detailDesc: $("#detailDesc"), detailTags: $("#detailTags"),
  detailPlay: $("#detailPlay"), detailFav: $("#detailFav"), detailWish: $("#detailWish"),
  detailMeta: $("#detailMeta"), detailClose: $("#detailClose"),

  confirmModal: $("#confirmModal"), confirmTitle: $("#confirmTitle"), confirmText: $("#confirmText"),
  confirmOk: $("#confirmOk"), confirmCancel: $("#confirmCancel"),

  player: $("#player"), frame: $("#pFrame"), loading: $("#pLoading"),
  pTitle: $("#pTitle"), pMeta: $("#pMeta"), pBack: $("#pBack"), pFav: $("#pFav"), pWish: $("#pWish"),
  pReload: $("#pReload"), pFull: $("#pFull"), pOpen: $("#pOpen"),

  toasts: $("#toasts"), boot: $("#boot")
};

/* ---------- XP / seviye ---------- */

function totalPlaySeconds() {
  return Object.keys(state.playtime).reduce((sum, id) => {
    const p = state.playtime[id];
    return sum + ((p && p.seconds) || 0);
  }, 0);
}

function uniquePlayed() {
  return state.all.filter(g => state.playtime[g.id] || state.plays[g.id]).length;
}

function unlockedList() {
  return ACHIEVEMENTS.filter(a => state.achievements[a.id]);
}

function xpTotal() {
  let xp = unlockedList().reduce((s, a) => s + a.xp, 0);
  xp += uniquePlayed() * 15;
  xp += Math.floor(totalPlaySeconds() / 600);
  return xp;
}

function xpForLevel(n) { return 50 * (n - 1) * n; }

function levelFromXP(xp) {
  const n = Math.floor((1 + Math.sqrt(1 + (4 * xp) / 50)) / 2);
  return Math.max(1, n);
}

function levelInfo() {
  const xp = xpTotal();
  const level = levelFromXP(xp);
  const cur = xpForLevel(level);
  const next = xpForLevel(level + 1);
  const span = Math.max(1, next - cur);
  return { xp: xp, level: level, into: xp - cur, span: span, pct: Math.min(100, Math.round(((xp - cur) / span) * 100)) };
}

/* ---------- Bildirimler ---------- */

function pushNotification(type, title, text) {
  state.notifications.unshift({
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    type: type, title: title, text: text, at: Date.now(), read: false
  });
  state.notifications = state.notifications.slice(0, 60);
  saveNotifications();
  renderNotifications();
}

function unreadCount() {
  return state.notifications.filter(n => !n.read).length;
}

function toast(title, text, kind, icon) {
  const box = document.createElement("div");
  box.className = "toast" + (kind ? " " + kind : "");
  const ic = document.createElement("span");
  ic.className = "toast-icon";
  ic.innerHTML = ICON[icon] || ICON.check;
  const body = document.createElement("div");
  const strong = document.createElement("strong");
  strong.textContent = title;
  body.appendChild(strong);
  if (text) {
    const span = document.createElement("span");
    span.textContent = text;
    body.appendChild(span);
  }
  box.appendChild(ic);
  box.appendChild(body);
  els.toasts.appendChild(box);
  setTimeout(() => {
    box.classList.add("is-out");
    setTimeout(() => box.remove(), 320);
  }, kind === "achievement" ? 4200 : 2600);
}

/* ---------- Ayarların uygulanması ---------- */

function applySettings() {
  const root = document.documentElement;
  root.dataset.theme = state.settings.theme || "dark";
  root.dataset.accent = state.settings.accent || "pink";
  root.dataset.density = state.settings.density || "comfortable";
  root.dataset.motion = state.settings.reduceMotion ? "reduced" : "normal";
  root.dataset.layout = state.settings.layout === "list" ? "list" : "grid";
}

function syncSettingsUI() {
  const mark = (host, attr, val) => {
    if (!host) return;
    host.querySelectorAll("button").forEach(b => {
      b.classList.toggle("is-active", b.getAttribute(attr) === val);
    });
  };
  mark(els.themeSeg, "data-theme-opt", state.settings.theme);
  mark(els.accentSeg, "data-accent-opt", state.settings.accent);
  mark(els.densitySeg, "data-density-opt", state.settings.density);
  mark(els.viewToggle, "data-layout", state.settings.layout === "list" ? "list" : "grid");
  if (els.motionSwitch) els.motionSwitch.setAttribute("aria-checked", String(!!state.settings.reduceMotion));
}

/* ---------- Görünüm yönetimi ---------- */

function scrollTop() {
  try { window.scrollTo({ top: 0, behavior: motionOK() ? "smooth" : "auto" }); }
  catch (e) { window.scrollTo(0, 0); }
}

function updateNavSurface() {
  /* üst bar artık her zaman sabit yüzeyde */
}

function applyView() {
  const v = state.view;

  /* Tüm Oyunlar bölümü keşfet ve kütüphane arasında taşınır */
  if (v === "library" && els.slotLibrary && els.collection.parentElement !== els.slotLibrary) {
    els.slotLibrary.appendChild(els.collection);
  } else if (v === "discover" && els.slotDiscover && els.collection.parentElement !== els.slotDiscover) {
    els.slotDiscover.appendChild(els.collection);
  }

  document.querySelectorAll(".view").forEach(sec => {
    sec.hidden = sec.dataset.view !== v;
  });

  renderChrome();
  renderView();
  updateNavSurface();
}

function setView(view, opts) {
  opts = opts || {};
  if (VIEWS.indexOf(view) < 0) return;
  if (view === state.view && !opts.force) {
    if (!opts.keepScroll) scrollTop();
    closeMenus();
    return;
  }
  state.view = view;
  lsSet(LS.tab, view);
  applyView();
  if (!opts.keepScroll) scrollTop();
  closeMenus();
}

/* ---------- Üst bar / sayaçlar ---------- */

function recentGames() {
  return state.recent.map(r => gameById(r.id)).filter(Boolean);
}

function favoriteGames() { return state.all.filter(g => state.favorites.has(g.id)); }
function wishlistGames() { return state.all.filter(g => state.wishlist.has(g.id)); }

function renderChrome() {
  document.querySelectorAll("button[data-view]").forEach(btn => {
    btn.classList.toggle("is-active", btn.dataset.view === state.view);
  });

  const setCount = (key, val) => {
    document.querySelectorAll('[data-count="' + key + '"]').forEach(n => {
      n.textContent = val > 0 ? String(val) : "";
    });
  };
  setCount("library", state.all.length);
  setCount("favorites", state.favorites.size);
  setCount("recent", recentGames().length);

  const info = levelInfo();
  if (els.navAvatar) els.navAvatar.innerHTML = avatarSVG(state.profile.avatar);
  if (els.menuAvatar) els.menuAvatar.innerHTML = avatarSVG(state.profile.avatar);
  if (els.navLevel) els.navLevel.textContent = String(info.level);
  if (els.menuName) els.menuName.textContent = state.profile.name;
  if (els.menuLevel) els.menuLevel.textContent = "Seviye " + info.level + " · " + info.xp + " XP";

  if (els.footerCount) els.footerCount.textContent = String(state.all.length);
  if (els.footerFav) els.footerFav.textContent = String(state.favorites.size);

  const un = unreadCount();
  if (els.bellBadge) {
    els.bellBadge.hidden = un === 0;
    els.bellBadge.textContent = un > 9 ? "9+" : String(un);
  }

  renderQuickLaunch();
}

/* ---------- Hızlı başlat (kenar menü) ---------- */

function renderQuickLaunch() {
  if (!els.quickBox || !els.quickList) return;

  const list = recentGames().slice(0, 4);
  els.quickBox.hidden = list.length === 0;
  els.quickList.innerHTML = "";

  list.forEach(g => {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "qrow";
    row.title = g.name + " oyununu oyna";

    const art = document.createElement("span");
    art.className = "qrow-art";
    if (g.thumbnail) {
      const img = document.createElement("img");
      img.src = g.thumbnail;
      img.alt = "";
      img.loading = "lazy";
      img.onerror = () => { img.remove(); art.textContent = initials(g.name); };
      art.appendChild(img);
    } else {
      art.textContent = initials(g.name);
    }

    const name = document.createElement("span");
    name.className = "qrow-name";
    name.textContent = g.name;

    row.appendChild(art);
    row.appendChild(name);
    row.onclick = () => openGame(g);
    els.quickList.appendChild(row);
  });
}

/* ---------- Bildirim paneli ---------- */

function renderNotifications() {
  if (!els.notifList) return;
  const list = state.notifications;
  els.notifList.innerHTML = "";
  els.notifEmpty.hidden = list.length > 0;

  list.slice(0, 30).forEach(n => {
    const row = document.createElement("div");
    row.className = "notif" + (n.read ? " is-read" : "");

    const dot = document.createElement("span");
    dot.className = "notif-dot";

    const body = document.createElement("div");
    body.className = "notif-body";
    const strong = document.createElement("strong");
    strong.textContent = n.title;
    const p = document.createElement("p");
    p.textContent = n.text || "";
    const small = document.createElement("small");
    small.textContent = timeAgo(n.at);
    body.appendChild(strong);
    if (n.text) body.appendChild(p);
    body.appendChild(small);

    row.appendChild(dot);
    row.appendChild(body);
    els.notifList.appendChild(row);
  });

  const un = unreadCount();
  if (els.bellBadge) {
    els.bellBadge.hidden = un === 0;
    els.bellBadge.textContent = un > 9 ? "9+" : String(un);
  }
}

/* ---------- Kapak kutuları ---------- */

/* Oyunun kendi tonu: koyu, nötr renk çiftleri (id'ye göre deterministik) */
const TINTS = [
  ["#1F2A22", "#18201A"],
  ["#16302F", "#122423"],
  ["#2C2320", "#1F1917"],
  ["#2A1D22", "#1E1519"],
  ["#1F2632", "#171C26"],
  ["#2A2A1E", "#1E1E15"],
  ["#2E2318", "#211912"],
  ["#212128", "#18181D"]
];

function tintFor(g) {
  const key = String(g.id || g.name || "oyun");
  let h = 0;
  for (let i = 0; i < key.length; i++) h = ((h * 33) + key.charCodeAt(i)) >>> 0;
  return TINTS[h % TINTS.length];
}

function artBox(g, cls) {
  const box = document.createElement("div");
  box.className = cls;

  const fallback = () => {
    box.classList.add("is-ph");
    const span = document.createElement("span");
    span.textContent = initials(g.name);
    box.appendChild(span);
  };

  if (g.thumbnail) {
    const img = document.createElement("img");
    img.src = g.thumbnail;
    img.alt = g.name + " kapak görseli";
    img.loading = "lazy";
    img.decoding = "async";
    img.onerror = () => { img.remove(); fallback(); };
    box.appendChild(img);
  } else {
    fallback();
  }
  return box;
}

function playSeconds(id) {
  const p = state.playtime[id];
  return (p && p.seconds) || 0;
}

/* ---------- Oyun kartı (kütüphane görünümü) ---------- */

function card(g) {
  const isFav = state.favorites.has(g.id);
  const isWish = state.wishlist.has(g.id);
  const tint = tintFor(g);

  const c = document.createElement("article");
  c.className = "gcard";
  c.dataset.id = g.id;
  c.tabIndex = 0;
  c.setAttribute("role", "button");
  c.setAttribute("aria-label", g.name + " detaylarını aç");
  c.style.setProperty("--tint", tint[0]);
  c.style.setProperty("--tint-2", tint[1]);

  const art = artBox(g, "gcard-art");

  const info = document.createElement("div");
  info.className = "gcard-info";

  /* sağ üst: favori + istek listesi */
  const tools = document.createElement("div");
  tools.className = "gcard-tools";

  const fav = document.createElement("button");
  fav.type = "button";
  fav.className = "icon-btn" + (isFav ? " on" : "");
  fav.innerHTML = ICON.heart;
  fav.title = isFav ? "Favorilerden çıkar" : "Favorilere ekle";
  fav.setAttribute("aria-label", fav.title);
  fav.setAttribute("aria-pressed", String(isFav));
  fav.onclick = (e) => { e.stopPropagation(); toggleFav(g); };
  tools.appendChild(fav);

  const wish = document.createElement("button");
  wish.type = "button";
  wish.className = "icon-btn" + (isWish ? " on" : "");
  wish.innerHTML = ICON.bookmark;
  wish.title = isWish ? "İstek listesinden çıkar" : "İstek listesine ekle";
  wish.setAttribute("aria-label", wish.title);
  wish.setAttribute("aria-pressed", String(isWish));
  wish.onclick = (e) => { e.stopPropagation(); toggleWish(g); };
  tools.appendChild(wish);

  info.appendChild(tools);

  const h3 = document.createElement("h3");
  h3.className = "gcard-title";
  h3.textContent = g.name;
  info.appendChild(h3);

  const tags = document.createElement("div");
  tags.className = "gcard-tags";

  if (g.featured) {
    const b = document.createElement("span");
    b.className = "is-featured";
    b.textContent = "Öne çıkan";
    tags.appendChild(b);
  }

  const list = (g.tags && g.tags.length) ? g.tags.slice(0, 3) : ["Oyun"];
  list.forEach(t => {
    const s = document.createElement("span");
    s.textContent = t;
    tags.appendChild(s);
  });
  info.appendChild(tags);

  const bottom = document.createElement("div");
  bottom.className = "gcard-bottom";

  const sec = playSeconds(g.id);
  const time = document.createElement("span");
  time.className = "gcard-time";
  time.textContent = sec > 0
    ? "Toplam oynanma: " + fmtTime(sec)
    : "Henüz oynanmadı";
  bottom.appendChild(time);

  const play = document.createElement("button");
  play.type = "button";
  play.className = "gcard-play";
  play.innerHTML = ICON.play;
  play.title = "Oyna";
  play.setAttribute("aria-label", g.name + " oyununu oyna");
  play.onclick = (e) => { e.stopPropagation(); openGame(g); };
  bottom.appendChild(play);

  info.appendChild(bottom);

  c.appendChild(art);
  c.appendChild(info);

  c.onclick = () => openDetail(g);
  c.onkeydown = (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openDetail(g); }
  };
  return c;
}

/* ---------- Küçük kart (devam et / istatistik) ---------- */

function miniCard(g, sub) {
  const m = document.createElement("article");
  m.className = "mini";
  m.dataset.id = g.id;

  const art = artBox(g, "mini-art");
  const play = document.createElement("button");
  play.type = "button";
  play.className = "mini-play";
  play.innerHTML = ICON.play;
  play.title = "Oyna";
  play.setAttribute("aria-label", g.name + " oyununu oyna");
  play.onclick = (e) => { e.stopPropagation(); openGame(g); };
  art.appendChild(play);

  const body = document.createElement("div");
  body.className = "mini-body";

  const t = document.createElement("div");
  t.className = "mini-title";
  t.textContent = g.name;
  body.appendChild(t);

  const s = document.createElement("div");
  s.className = "mini-sub";
  s.textContent = sub || ((g.tags && g.tags.length) ? g.tags[0] : "Oyun");
  body.appendChild(s);

  m.appendChild(art);
  m.appendChild(body);
  m.onclick = () => openDetail(g);
  return m;
}

/* ---------- Izgara çizimi ---------- */

function fillEmpty(host, spec) {
  if (!host) return;
  host.innerHTML = "";
  host.hidden = false;

  const art = document.createElement("div");
  art.className = "empty-art" + (spec.brand ? " brand" : "");
  if (spec.brand) {
    const img = document.createElement("img");
    img.src = "assets/logo.png";
    img.alt = "EMIRIX GAME HUB";
    art.appendChild(img);
  } else {
    art.innerHTML = ICON[spec.icon] || ICON.alert;
  }
  host.appendChild(art);

  const h = document.createElement("h2");
  h.textContent = spec.title;
  host.appendChild(h);

  if (spec.text) {
    const p = document.createElement("p");
    p.innerHTML = spec.text;
    host.appendChild(p);
  }

  if (spec.action) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn btn-primary";
    b.textContent = spec.action.label;
    b.onclick = spec.action.fn;
    host.appendChild(b);
  }
}

function renderCards(host, list, emptyHost, emptySpec) {
  if (!host) return;
  host.innerHTML = "";

  if (!list.length) {
    host.hidden = true;
    fillEmpty(emptyHost, emptySpec);
    return;
  }

  host.hidden = false;
  if (emptyHost) { emptyHost.hidden = true; emptyHost.innerHTML = ""; }

  list.forEach((g, i) => {
    const c = card(g);
    if (motionOK() && i < 12) {
      c.classList.add("card-anim");
      c.style.animationDelay = (i * 28) + "ms";
    }
    host.appendChild(c);
  });
}

/* ---------- HERO (öne çıkanlar) ---------- */

function heroGames() {
  const feat = state.all.filter(g => g.featured);
  const rest = state.all.filter(g => !g.featured);
  return feat.concat(rest).slice(0, 5);
}

function showSlide(i) {
  const slides = els.heroStage.children;
  const n = slides.length;
  if (!n) return;
  state.heroIndex = ((i % n) + n) % n;
  for (let k = 0; k < n; k++) slides[k].classList.toggle("is-active", k === state.heroIndex);
  Array.prototype.forEach.call(els.heroDots.children, (d, k) => {
    d.classList.toggle("is-active", k === state.heroIndex);
  });
}

function startHeroAuto(n) {
  clearInterval(state.heroTimer);
  if (n < 2 || !motionOK()) return;
  state.heroTimer = setInterval(() => {
    if (state.view === "discover" && !document.hidden) showSlide(state.heroIndex + 1);
  }, 9000);
}

function renderHero() {
  if (!els.heroStage) return;
  const games = heroGames();
  els.heroStage.innerHTML = "";
  els.heroDots.innerHTML = "";

  if (!games.length) {
    const slide = document.createElement("div");
    slide.className = "hero-slide is-active";
    const shade = document.createElement("div");
    shade.className = "hero-shade";
    const content = document.createElement("div");
    content.className = "hero-content";
    content.innerHTML =
      "<span class='hero-kicker'><i></i>EMIRIX GAME HUB</span>" +
      "<h1 class='hero-title'>Kütüphanen henüz boş.</h1>" +
      "<p class='hero-desc'>Oyun eklemek için <code>games/</code> klasörüne bir oyun koy ve <code>npm run build</code> çalıştır.</p>";
    slide.appendChild(shade);
    slide.appendChild(content);
    els.heroStage.appendChild(slide);
    els.heroPrev.hidden = true;
    els.heroNext.hidden = true;
    els.heroDots.hidden = true;
    return;
  }

  if (state.heroIndex >= games.length) state.heroIndex = 0;

  games.forEach((g, i) => {
    const slide = document.createElement("article");
    slide.className = "hero-slide" + (i === state.heroIndex ? " is-active" : "");

    if (g.thumbnail) {
      const img = document.createElement("img");
      img.className = "hero-art";
      img.src = g.thumbnail;
      img.alt = g.name + " görseli";
      img.onerror = () => img.remove();
      slide.appendChild(img);
    }

    const shade = document.createElement("div");
    shade.className = "hero-shade";
    slide.appendChild(shade);

    const content = document.createElement("div");
    content.className = "hero-content";

    const kicker = document.createElement("span");
    kicker.className = "hero-kicker";
    const line = document.createElement("i");
    kicker.appendChild(line);
    kicker.appendChild(document.createTextNode(
      (g.featured ? "Öne Çıkan" : "Kütüphaneden") + ((g.tags && g.tags.length) ? " · " + g.tags.join(" / ") : "")
    ));
    content.appendChild(kicker);

    const title = document.createElement("h1");
    title.className = "hero-title";
    title.textContent = g.name;
    content.appendChild(title);

    if (g.description) {
      const d = document.createElement("p");
      d.className = "hero-desc";
      d.textContent = g.description;
      content.appendChild(d);
    }

    const actions = document.createElement("div");
    actions.className = "hero-actions";

    const play = document.createElement("button");
    play.type = "button";
    play.className = "btn btn-primary";
    play.innerHTML = ICON.play + "<span>Oyna</span>";
    play.onclick = () => openGame(g);
    actions.appendChild(play);

    const more = document.createElement("button");
    more.type = "button";
    more.className = "btn btn-ghost";
    more.textContent = "Detaylar";
    more.onclick = () => openDetail(g);
    actions.appendChild(more);

    content.appendChild(actions);
    slide.appendChild(content);
    els.heroStage.appendChild(slide);

    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "hero-dot" + (i === state.heroIndex ? " is-active" : "");
    dot.setAttribute("aria-label", g.name);
    dot.onclick = () => showSlide(i);
    els.heroDots.appendChild(dot);
  });

  els.heroDots.hidden = false;
  const many = games.length > 1;
  els.heroPrev.hidden = !many;
  els.heroNext.hidden = !many;
  startHeroAuto(games.length);
}

/* ---------- Günün oyunu ---------- */

function dailyGame() {
  if (!state.all.length) return null;

  const date = todayKey();
  if (state.daily.date === date && state.daily.gameId) {
    const g = gameById(state.daily.gameId);
    if (g) return g;
  }

  /* Tarihe göre deterministik seçim */
  const ids = state.all.map(g => g.id).slice().sort();
  let hash = 0;
  for (let i = 0; i < date.length; i++) hash = ((hash * 31) + date.charCodeAt(i)) >>> 0;
  const pick = ids[hash % ids.length];
  const g = gameById(pick) || state.all[0];

  const changed = !!state.daily.date && state.daily.date !== date;
  state.daily = { date: date, gameId: g.id };
  lsSet(LS.daily, state.daily);

  if (changed) pushNotification("daily", "Günün oyunu değişti", g.name + " bugünün öne çıkan oyunu.");

  return g;
}

function renderDaily() {
  if (!els.dailyCard) return;
  const g = dailyGame();
  if (!g) { els.dailySection.hidden = true; return; }

  els.dailySection.hidden = false;
  els.dailyCard.innerHTML = "";

  els.dailyCard.appendChild(artBox(g, "daily-art"));

  const body = document.createElement("div");
  body.className = "daily-body";

  const kicker = document.createElement("span");
  kicker.className = "daily-kicker";
  kicker.textContent = "Günün Oyunu · " + fmtDate(Date.now());
  body.appendChild(kicker);

  const title = document.createElement("h3");
  title.className = "daily-title";
  title.textContent = g.name;
  body.appendChild(title);

  if (g.description) {
    const d = document.createElement("p");
    d.className = "daily-desc";
    d.textContent = g.description;
    body.appendChild(d);
  }

  if (g.tags && g.tags.length) {
    const tags = document.createElement("div");
    tags.className = "daily-tags";
    g.tags.slice(0, 4).forEach(t => {
      const s = document.createElement("span");
      s.className = "tag";
      s.textContent = t;
      tags.appendChild(s);
    });
    body.appendChild(tags);
  }

  const actions = document.createElement("div");
  actions.className = "daily-actions";

  const play = document.createElement("button");
  play.type = "button";
  play.className = "btn btn-primary";
  play.innerHTML = ICON.play + "<span>Oyna</span>";
  play.onclick = () => openGame(g);
  actions.appendChild(play);

  const more = document.createElement("button");
  more.type = "button";
  more.className = "btn btn-ghost";
  more.textContent = "Detaylar";
  more.onclick = () => openDetail(g);
  actions.appendChild(more);

  body.appendChild(actions);
  els.dailyCard.appendChild(body);
}

/* ---------- Devam et ---------- */

function renderContinue() {
  if (!els.continueRow) return;
  const list = recentGames().slice(0, 10);
  if (!list.length) { els.continueSection.hidden = true; return; }

  els.continueSection.hidden = false;
  els.continueRow.innerHTML = "";

  list.forEach(g => {
    const rec = state.recent.find(r => r.id === g.id);
    const sec = playSeconds(g.id);
    const bits = [];
    if (rec) bits.push(timeAgo(rec.at));
    if (sec > 0) bits.push(fmtTime(sec));
    els.continueRow.appendChild(miniCard(g, bits.length ? bits.join(" · ") : "Devam et"));
  });
}

/* ---------- Tüm Oyunlar koleksiyonu ---------- */

function sortGames(list, sort) {
  const arr = list.slice();
  if (sort === "az") arr.sort((a, b) => a.name.localeCompare(b.name, "tr"));
  else if (sort === "za") arr.sort((a, b) => b.name.localeCompare(a.name, "tr"));
  else if (sort === "newest") arr.sort((a, b) => new Date(b.addedAt || 0) - new Date(a.addedAt || 0));
  else if (sort === "played") arr.sort((a, b) => playSeconds(b.id) - playSeconds(a.id));
  else arr.sort((a, b) => ((a.order || 0) - (b.order || 0)) || a.name.localeCompare(b.name, "tr"));
  return arr;
}

function collectionList() {
  let list = state.all.slice();
  if (state.tag !== "all") list = list.filter(g => (g.tags || []).indexOf(state.tag) >= 0);
  return sortGames(list, state.sort);
}

function renderCategories() {
  const set = new Set();
  state.all.forEach(g => (g.tags || []).forEach(t => set.add(t)));
  if (state.tag !== "all" && !set.has(state.tag)) state.tag = "all";

  els.categoryTabs.innerHTML = "";

  if (!set.size) { els.categoryTabs.hidden = true; return; }
  els.categoryTabs.hidden = false;

  const tabs = ["all"].concat(Array.from(set).sort((a, b) => a.localeCompare(b, "tr")));
  tabs.forEach(t => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "cat" + (t === state.tag ? " is-active" : "");
    b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", String(t === state.tag));
    b.textContent = t === "all" ? "Tümü" : t;
    b.onclick = () => { state.tag = t; renderCollection(); };
    els.categoryTabs.appendChild(b);
  });
}

function collectionEmpty() {
  if (!state.all.length) {
    return {
      brand: true,
      title: "Henüz oyun yok",
      text: "Oyun eklemek için <code>games/</code> klasörüne bir oyun (<code>index.html</code>) koy ve <code>npm run build</code> çalıştır."
    };
  }
  return {
    icon: "grid",
    title: "Bu kategoride oyun yok",
    text: "Seçtiğin kategoride bir oyun bulunmuyor. Başka bir kategori dene.",
    action: { label: "Tüm kategoriler", fn: () => { state.tag = "all"; renderCollection(); } }
  };
}

function renderCollection() {
  if (!els.collection) return;

  els.collectionTitle.textContent = "Tüm Oyunlar";
  els.collectionSub.textContent = state.all.length
    ? state.all.length + " oyun · " + state.favorites.size + " favori · " + state.wishlist.size + " istek listesinde"
    : "Henüz oyun eklenmedi.";

  const list = collectionList();
  els.collectionCount.textContent = "(" + list.length + ")";
  if (els.sortSelect) els.sortSelect.value = state.sort;

  renderCategories();
  renderCards(els.grid, list, els.empty, collectionEmpty());
}

/* ---------- Basit görünümler ---------- */

function renderFavoritesView() {
  const list = sortGames(favoriteGames(), state.sort);
  if (els.favCount) els.favCount.textContent = "(" + list.length + ")";
  if (els.favSub) {
    els.favSub.textContent = list.length
      ? list.length + " oyun favorilerinde."
      : "Kalp ile işaretlediğin oyunlar burada listelenir.";
  }
  renderCards(els.gridFavorites, list, els.emptyFavorites, {
    icon: "heart",
    title: "Favorin yok",
    text: "Oyun kartlarındaki kalbe tıklayarak favorilerine ekleyebilirsin.",
    action: { label: "Oyunları keşfet", fn: () => setView("discover") }
  });
}

function renderRecentView() {
  const list = recentGames();
  if (els.recentCount) els.recentCount.textContent = "(" + list.length + ")";
  if (els.recentSub) {
    els.recentSub.textContent = list.length
      ? list.length + " oyun — en yeni başta."
      : "Oynadığın oyunlar burada listelenir.";
  }
  renderCards(els.gridRecent, list, els.emptyRecent, {
    icon: "clock",
    title: "Henüz oyun oynamadın",
    text: "Bir oyunu başlattığında en son oynadıkların burada listelenir.",
    action: { label: "Oyunları keşfet", fn: () => setView("discover") }
  });
}

function renderWishlistView() {
  const list = sortGames(wishlistGames(), state.sort);
  if (els.wishCount) els.wishCount.textContent = "(" + list.length + ")";
  if (els.wishSub) {
    els.wishSub.textContent = list.length
      ? list.length + " oyun istek listesinde."
      : "İstek listesi favorilerden ayrı tutulur.";
  }
  renderCards(els.gridWishlist, list, els.emptyWishlist, {
    icon: "bookmark",
    title: "İstek listen boş",
    text: "Kartlardaki yer imi simgesiyle oyunları istek listesine ekleyebilirsin.",
    action: { label: "Oyunları keşfet", fn: () => setView("discover") }
  });
}

function searchResults() {
  const q = state.query.trim().toLowerCase();
  if (!q) return [];
  return state.all.filter(g => hay(g).includes(q));
}

function renderSearchView() {
  const q = state.query.trim();
  const list = q ? searchResults() : [];

  if (els.searchTitle) els.searchTitle.textContent = q ? "Arama sonuçları" : "Arama";
  if (els.searchCount) els.searchCount.textContent = "(" + list.length + ")";
  if (els.searchSub) {
    els.searchSub.textContent = q
      ? "“" + q + "” için " + list.length + " sonuç."
      : "Oyun adı, açıklama ve etiketlere göre arama yap.";
  }

  renderCards(els.gridSearch, list, els.emptySearch, q
    ? {
      icon: "search",
      title: "Sonuç bulunamadı",
      text: "“" + esc(q) + "” aramasına uygun oyun yok. Farklı bir kelime dene.",
      action: { label: "Aramayı temizle", fn: clearSearch }
    }
    : {
      icon: "search",
      title: "Aramaya başla",
      text: "Üstteki arama alanına oyun adı, açıklama ya da etiket yaz."
    });
}

/* ---------- Görünüm dağıtıcısı ---------- */

function renderView() {
  const v = state.view;
  if (v === "discover") {
    renderHero();
    renderDaily();
    renderContinue();
    renderCollection();
  } else if (v === "library") {
    renderCollection();
  } else if (v === "favorites") {
    renderFavoritesView();
  } else if (v === "recent") {
    renderRecentView();
  } else if (v === "wishlist") {
    renderWishlistView();
  } else if (v === "search") {
    renderSearchView();
  } else if (v === "profile") {
    renderProfile();
  } else if (v === "achievements") {
    renderAchievements();
  } else if (v === "stats") {
    renderStats();
  } else if (v === "settings") {
    syncSettingsUI();
  }
}

function refreshData() {
  checkAchievements();
  renderChrome();

  const v = state.view;
  if (v === "discover") { renderContinue(); renderCollection(); }
  else if (v === "library") renderCollection();
  else if (v === "favorites") renderFavoritesView();
  else if (v === "recent") renderRecentView();
  else if (v === "wishlist") renderWishlistView();
  else if (v === "search") renderSearchView();
  else if (v === "profile") renderProfile();
  else if (v === "achievements") renderAchievements();
  else if (v === "stats") renderStats();

  if (state.detailId) fillDetail();
  syncPlayerButtons();
}

/* ---------- Favori / istek listesi ---------- */

function toggleFav(g) {
  const on = state.favorites.has(g.id);
  if (on) {
    state.favorites.delete(g.id);
    toast("Favorilerden çıkarıldı", g.name, "", "heart");
  } else {
    state.favorites.add(g.id);
    toast("Favorilere eklendi", g.name, "", "heart");
    pushNotification("favorite", "Favorilere eklendi", g.name + " favorilerine eklendi.");
  }
  saveFavorites();
  refreshData();
}

function toggleWish(g) {
  const on = state.wishlist.has(g.id);
  if (on) {
    state.wishlist.delete(g.id);
    toast("İstek listesinden çıkarıldı", g.name, "", "bookmark");
  } else {
    state.wishlist.add(g.id);
    toast("İstek listesine eklendi", g.name, "", "bookmark");
    pushNotification("wishlist", "İstek listesine eklendi", g.name + " istek listene eklendi.");
  }
  saveWishlist();
  refreshData();
}

/* ---------- Oyun detay ---------- */

function metaRow(label, value) {
  const row = document.createElement("div");
  const dt = document.createElement("dt");
  dt.textContent = label;
  const dd = document.createElement("dd");
  dd.textContent = value;
  row.appendChild(dt);
  row.appendChild(dd);
  return row;
}

function openDetail(g) {
  state.detailId = g.id;
  fillDetail();
  els.detailModal.hidden = false;
  document.body.classList.add("is-locked");
}

function closeDetail() {
  state.detailId = null;
  els.detailModal.hidden = true;
  if (els.player.hidden) document.body.classList.remove("is-locked");
}

function fillDetail() {
  const g = gameById(state.detailId);
  if (!g) { closeDetail(); return; }

  els.detailArt.className = "detail-art";
  els.detailArt.innerHTML = "";

  if (g.thumbnail) {
    const img = document.createElement("img");
    img.src = g.thumbnail;
    img.alt = g.name + " görseli";
    img.onerror = () => {
      img.remove();
      els.detailArt.classList.add("is-ph");
      const s = document.createElement("span");
      s.textContent = initials(g.name);
      els.detailArt.appendChild(s);
    };
    els.detailArt.appendChild(img);
  } else {
    els.detailArt.classList.add("is-ph");
    const s = document.createElement("span");
    s.textContent = initials(g.name);
    els.detailArt.appendChild(s);
  }

  els.detailKicker.textContent = (g.tags && g.tags.length) ? g.tags.join(" · ") : "Oyun";
  els.detailTitle.textContent = g.name;
  els.detailDesc.textContent = g.description || "Bu oyun için açıklama eklenmedi.";

  els.detailTags.innerHTML = "";
  if (g.tags && g.tags.length) {
    g.tags.forEach(t => {
      const s = document.createElement("span");
      s.className = "tag";
      s.textContent = t;
      els.detailTags.appendChild(s);
    });
  } else {
    els.detailTags.hidden = true;
  }
  if (g.tags && g.tags.length) els.detailTags.hidden = false;

  const isFav = state.favorites.has(g.id);
  els.detailFav.textContent = isFav ? "Favorilerde" : "Favorilere ekle";
  els.detailFav.classList.toggle("is-on", isFav);

  const isWish = state.wishlist.has(g.id);
  els.detailWish.textContent = isWish ? "İstek listesinde" : "İstek listesine ekle";
  els.detailWish.classList.toggle("is-on", isWish);

  const pt = state.playtime[g.id] || null;
  els.detailMeta.innerHTML = "";
  els.detailMeta.appendChild(metaRow("Kategori", (g.tags && g.tags.length) ? g.tags[0] : "Oyun"));
  els.detailMeta.appendChild(metaRow("Kayıtlı süre", pt ? fmtTime(pt.seconds) : "0 dk"));
  els.detailMeta.appendChild(metaRow("Başlatma", String(state.plays[g.id] || 0)));
  els.detailMeta.appendChild(metaRow("İlk oynanma", pt && pt.first ? fmtDate(pt.first) : "—"));
  els.detailMeta.appendChild(metaRow("Son oynanma", pt && pt.last ? timeAgo(pt.last) : "—"));
}

/* ---------- Onay kutusu ---------- */

let confirmResolve = null;

function askConfirm(spec) {
  return new Promise(resolve => {
    confirmResolve = resolve;
    els.confirmTitle.textContent = spec.title;
    els.confirmText.textContent = spec.text;
    els.confirmOk.textContent = spec.ok || "Onayla";
    els.confirmModal.hidden = false;
  });
}

function closeConfirm(result) {
  els.confirmModal.hidden = true;
  if (confirmResolve) {
    const fn = confirmResolve;
    confirmResolve = null;
    fn(result);
  }
}

/* ---------- Oyun oynatıcı ---------- */

function startPlayClock(id) {
  stopPlayClock();
  state.playFrom = Date.now();
  state.playClock = setInterval(() => {
    if (document.hidden) { state.playFrom = Date.now(); return; }
    flushPlayTime(id);
  }, 15000);
}

function flushPlayTime(id) {
  if (!id || !state.playFrom) return;
  const now = Date.now();
  const delta = Math.round((now - state.playFrom) / 1000);
  state.playFrom = now;
  if (delta <= 0) return;

  const pt = state.playtime[id] || { seconds: 0, first: now, last: now, launches: 1 };
  pt.seconds = (pt.seconds || 0) + delta;
  pt.last = now;
  if (!pt.first) pt.first = now;
  state.playtime[id] = pt;
  savePlaytime();
}

function stopPlayClock() {
  clearInterval(state.playClock);
  state.playClock = null;
  state.playFrom = 0;
}

function syncPlayerButtons() {
  const favOn = !!(state.openId && state.favorites.has(state.openId));
  const wishOn = !!(state.openId && state.wishlist.has(state.openId));

  els.pFav.classList.toggle("on", favOn);
  els.pFav.title = favOn ? "Favorilerden çıkar" : "Favorilere ekle";
  els.pFav.setAttribute("aria-label", els.pFav.title);

  els.pWish.classList.toggle("on", wishOn);
  els.pWish.title = wishOn ? "İstek listesinden çıkar" : "İstek listesine ekle";
  els.pWish.setAttribute("aria-label", els.pWish.title);
}

function openGame(g, opts) {
  opts = opts || {};
  state.openId = g.id;

  if (!opts.silent) {
    const now = Date.now();

    state.recent = [{ id: g.id, at: now }].concat(state.recent.filter(r => r.id !== g.id)).slice(0, 40);
    state.plays[g.id] = (state.plays[g.id] || 0) + 1;
    saveRecent();
    savePlays();

    const pt = state.playtime[g.id] || { seconds: 0, first: now, last: now, launches: 0 };
    if (!pt.first) pt.first = now;
    pt.last = now;
    pt.launches = (pt.launches || 0) + 1;
    state.playtime[g.id] = pt;
    savePlaytime();
  }

  els.pTitle.textContent = g.name;
  els.pMeta.textContent = ((g.tags && g.tags.length) ? g.tags.join(" · ") + "  ·  " : "") + "EMIRIX GAME HUB";
  els.pOpen.href = g.url;

  els.loading.classList.remove("hidden");
  els.frame.src = g.url;
  els.player.hidden = false;
  document.body.classList.add("is-locked");
  closeDetail();
  closeMenus();
  syncPlayerButtons();

  startPlayClock(g.id);
  checkAchievements();
  renderChrome();

  if (!opts.silent && location.hash !== "#" + g.id) {
    history.pushState({ game: g.id }, "", "#" + g.id);
  }
}

function closeGame(opts) {
  opts = opts || {};

  if (state.openId) flushPlayTime(state.openId);
  stopPlayClock();

  if (document.fullscreenElement) {
    const p = document.exitFullscreen();
    if (p && p.catch) p.catch(() => {});
  }

  els.player.hidden = true;
  els.frame.src = "about:blank";
  els.loading.classList.remove("hidden");
  state.openId = null;

  if (els.detailModal.hidden) document.body.classList.remove("is-locked");

  if (!opts.keepHash && location.hash) {
    history.replaceState(null, "", location.pathname + location.search);
  }

  refreshData();
}

function reloadGame() {
  if (!state.openId) return;
  const g = gameById(state.openId);
  els.loading.classList.remove("hidden");
  try {
    els.frame.contentWindow.location.reload();
  } catch (e) {
    if (g) els.frame.src = g.url;
  }
}

function syncFullscreenUI() {
  const on = !!document.fullscreenElement;
  els.pFull.classList.toggle("on", on);
  els.pFull.title = on ? "Tam ekrandan çık (F)" : "Tam ekran (F)";
  els.pFull.setAttribute("aria-label", els.pFull.title);
}

function toggleFullscreen() {
  if (document.fullscreenElement) {
    const p = document.exitFullscreen();
    if (p && p.catch) p.catch(() => {});
    return;
  }
  const req = els.player.requestFullscreen || els.player.webkitRequestFullscreen;
  if (!req) return;
  try {
    const p = req.call(els.player);
    if (p && p.catch) p.catch(() => {});
  } catch (e) {}
}

/* ---------- Başarım / seviye kontrolü ---------- */

function checkAchievements() {
  let changed = false;

  ACHIEVEMENTS.forEach(a => {
    if (state.achievements[a.id]) return;
    const goal = a.goal();
    if (!goal || goal <= 0) return;
    if (a.progress() >= goal) {
      state.achievements[a.id] = Date.now();
      changed = true;
      toast("Başarım kazanıldı", a.title + " · +" + a.xp + " XP", "achievement", "trophy");
      pushNotification("achievement", "Başarım: " + a.title, a.desc + " (+" + a.xp + " XP)");
    }
  });

  if (changed) saveAchievements();
  checkLevelUp();
  return changed;
}

function checkLevelUp() {
  const info = levelInfo();
  const stored = Number(state.profile.level) || 1;

  if (info.level > stored) {
    state.profile.level = info.level;
    saveProfile();
    toast("Seviye atladın", "Seviye " + info.level, "levelup", "star");
    pushNotification("level", "Seviye atladın", "Artık " + info.level + ". seviyedesin.");
  } else if (info.level !== stored) {
    state.profile.level = info.level;
    saveProfile();
  }
}

/* ---------- Profil ---------- */

function ensureProfileStats() {
  let node = document.getElementById("profileStats");
  if (!node) {
    node = document.createElement("div");
    node.id = "profileStats";
    node.className = "profile-stats";
    if (els.profileHero.parentNode) {
      els.profileHero.parentNode.insertBefore(node, els.profileHero.nextSibling);
    }
  }
  return node;
}

function pstat(value, label) {
  const d = document.createElement("div");
  d.className = "pstat";
  const b = document.createElement("b");
  b.textContent = value;
  const s = document.createElement("span");
  s.textContent = label;
  d.appendChild(b);
  d.appendChild(s);
  return d;
}

function renderProfile() {
  if (!els.profileHero) return;
  const info = levelInfo();

  els.profileHero.innerHTML = "";

  const av = document.createElement("div");
  av.className = "profile-avatar";
  av.innerHTML = avatarSVG(state.profile.avatar);
  els.profileHero.appendChild(av);

  const right = document.createElement("div");

  const name = document.createElement("div");
  name.className = "profile-name";
  name.textContent = state.profile.name;
  right.appendChild(name);

  const since = document.createElement("div");
  since.className = "profile-since";
  since.textContent = "Seviye " + info.level + " · " + fmtDate(state.profile.since) + " tarihinden beri";
  right.appendChild(since);

  const xpRow = document.createElement("div");
  xpRow.className = "xp-row";

  const xpLabel = document.createElement("span");
  xpLabel.className = "xp-label";
  xpLabel.textContent = "Seviye " + info.level;

  const bar = document.createElement("div");
  bar.className = "xp-bar";
  const fill = document.createElement("i");
  fill.className = "xp-fill";
  fill.style.width = info.pct + "%";
  bar.appendChild(fill);

  const val = document.createElement("span");
  val.className = "xp-value";
  val.textContent = info.into + " / " + info.span + " XP";

  xpRow.appendChild(xpLabel);
  xpRow.appendChild(bar);
  xpRow.appendChild(val);
  right.appendChild(xpRow);

  els.profileHero.appendChild(right);

  const fav = favoriteGames()[0];
  const host = ensureProfileStats();
  host.innerHTML = "";
  host.appendChild(pstat(String(uniquePlayed()), "Oyun oynandı"));
  host.appendChild(pstat(fmtTime(totalPlaySeconds()), "Toplam süre"));
  host.appendChild(pstat(fav ? fav.name : "—", "Favori oyun"));
  host.appendChild(pstat(unlockedList().length + " / " + ACHIEVEMENTS.length, "Başarım"));

  if (els.profileName && document.activeElement !== els.profileName) {
    els.profileName.value = state.profile.name;
  }

  if (els.avatarPicker) {
    els.avatarPicker.innerHTML = "";
    AVATARS.forEach(a => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "avatar-opt" + (a.id === state.profile.avatar ? " is-active" : "");
      b.title = a.name;
      b.setAttribute("aria-label", a.name + " avatarı");
      b.innerHTML = avatarSVG(a.id);
      b.onclick = () => {
        state.profile.avatar = a.id;
        saveProfile();
        renderChrome();
        renderProfile();
        toast("Avatar güncellendi", a.name, "", "check");
      };
      els.avatarPicker.appendChild(b);
    });
  }
}

/* ---------- Başarımlar görünümü ---------- */

function renderAchievements() {
  if (!els.achList) return;
  const unlocked = unlockedList();
  const total = ACHIEVEMENTS.length;

  if (els.achSub) {
    els.achSub.textContent = unlocked.length + " / " + total + " başarım açıldı · " +
      unlocked.reduce((s, a) => s + a.xp, 0) + " XP kazanıldı";
  }

  els.achProgress.innerHTML = "";
  const strong = document.createElement("strong");
  strong.textContent = "Tamamlanma";
  const bar = document.createElement("div");
  bar.className = "xp-bar";
  const fill = document.createElement("i");
  fill.className = "xp-fill";
  fill.style.width = (total ? Math.round((unlocked.length / total) * 100) : 0) + "%";
  bar.appendChild(fill);
  const val = document.createElement("span");
  val.className = "xp-value";
  val.textContent = (total ? Math.round((unlocked.length / total) * 100) : 0) + "%";
  els.achProgress.appendChild(strong);
  els.achProgress.appendChild(bar);
  els.achProgress.appendChild(val);

  els.achList.innerHTML = "";

  ACHIEVEMENTS.forEach(a => {
    const isOn = !!state.achievements[a.id];
    const goal = a.goal();
    const prog = goal > 0 ? Math.min(goal, a.progress()) : 0;
    const pct = goal > 0 ? Math.round((prog / goal) * 100) : 0;
    const label = a.seconds ? fmtTime(prog) + " / " + fmtTime(goal) : prog + " / " + goal;

    const row = document.createElement("article");
    row.className = "ach " + (isOn ? "is-unlocked" : "is-locked");

    const ic = document.createElement("div");
    ic.className = "ach-icon";
    ic.innerHTML = ICON[a.icon] || ICON.trophy;

    const body = document.createElement("div");
    body.className = "ach-body";

    const strong2 = document.createElement("strong");
    strong2.textContent = a.title;
    body.appendChild(strong2);

    const p = document.createElement("p");
    p.textContent = a.desc + (isOn ? "" : " · " + label);
    body.appendChild(p);

    const barWrap = document.createElement("div");
    barWrap.className = "ach-bar";
    const barFill = document.createElement("i");
    barFill.style.width = (isOn ? 100 : pct) + "%";
    barWrap.appendChild(barFill);
    body.appendChild(barWrap);

    const xp = document.createElement("span");
    xp.className = "ach-xp";
    xp.textContent = "+" + a.xp + " XP";

    row.appendChild(ic);
    row.appendChild(body);
    row.appendChild(xp);
    els.achList.appendChild(row);
  });
}

/* ---------- İstatistikler ---------- */

function scard(label, value, sub) {
  const d = document.createElement("div");
  d.className = "scard";
  const s = document.createElement("span");
  s.textContent = label;
  const b = document.createElement("b");
  b.textContent = value;
  d.appendChild(s);
  d.appendChild(b);
  if (sub) {
    const small = document.createElement("small");
    small.textContent = sub;
    d.appendChild(small);
  }
  return d;
}

function renderStats() {
  if (!els.statCards) return;

  const total = state.all.length;
  const played = uniquePlayed();
  const sec = totalPlaySeconds();
  const sorted = state.all.slice().sort((a, b) => playSeconds(b.id) - playSeconds(a.id));
  const most = sorted[0];
  const fav = favoriteGames()[0];
  const unlocked = unlockedList().length;
  const pct = ACHIEVEMENTS.length ? Math.round((unlocked / ACHIEVEMENTS.length) * 100) : 0;

  els.statCards.innerHTML = "";
  els.statCards.appendChild(scard("Toplam oyun", String(total), "kütüphanede bulunan oyun"));
  els.statCards.appendChild(scard("Oynanan oyun", played + " / " + total, "en az bir kez açıldı"));
  els.statCards.appendChild(scard("Toplam süre", fmtTime(sec), "kayıtlı oyun süresi"));
  els.statCards.appendChild(scard(
    "En çok oynanan",
    (most && playSeconds(most.id) > 0) ? most.name : "—",
    (most && playSeconds(most.id) > 0) ? fmtTime(playSeconds(most.id)) : "henüz süre kaydı yok"
  ));
  els.statCards.appendChild(scard(
    "Favori oyun",
    fav ? fav.name : "—",
    fav ? ((fav.tags && fav.tags.length) ? fav.tags[0] : "favori") : "favori seçilmedi"
  ));
  els.statCards.appendChild(scard("Başarım", pct + "%", unlocked + " / " + ACHIEVEMENTS.length + " açıldı"));

  /* Süre dağılımı grafiği */
  const rows = state.all
    .map(g => ({ g: g, sec: playSeconds(g.id) }))
    .filter(x => x.sec > 0)
    .sort((a, b) => b.sec - a.sec);

  els.playChart.innerHTML = "";
  if (!rows.length) {
    const p = document.createElement("p");
    p.className = "section-sub";
    p.textContent = "Henüz kayıtlı oyun süresi yok. Bir oyunu başlattığında süre burada birikir.";
    els.playChart.appendChild(p);
  } else {
    const max = rows[0].sec || 1;
    rows.forEach(x => {
      const row = document.createElement("div");
      row.className = "chart-row";

      const name = document.createElement("div");
      name.className = "chart-name";
      name.textContent = x.g.name;

      const track = document.createElement("div");
      track.className = "chart-track";
      const fill = document.createElement("i");
      fill.style.width = Math.max(3, Math.round((x.sec / max) * 100)) + "%";
      track.appendChild(fill);

      const val = document.createElement("div");
      val.className = "chart-val";
      val.textContent = fmtTimeShort(x.sec);

      row.appendChild(name);
      row.appendChild(track);
      row.appendChild(val);
      els.playChart.appendChild(row);
    });
  }

  /* Son oynananlar */
  els.statsRecent.innerHTML = "";
  const recent = recentGames().slice(0, 10);
  if (!recent.length) {
    const p = document.createElement("p");
    p.className = "section-sub";
    p.textContent = "Henüz oyun oynamadın.";
    els.statsRecent.appendChild(p);
  } else {
    recent.forEach(g => {
      const rec = state.recent.find(r => r.id === g.id);
      els.statsRecent.appendChild(miniCard(g, rec ? timeAgo(rec.at) : ""));
    });
  }
}

/* ---------- Ayarlar eylemleri ---------- */

function setSetting(key, value) {
  state.settings[key] = value;
  saveSettings();
  applySettings();
  syncSettingsUI();
  if (key === "reduceMotion" && !value) startHeroAuto(heroGames().length);
  if (key === "reduceMotion" && value) clearInterval(state.heroTimer);
}

async function resetProfile() {
  const ok = await askConfirm({
    title: "Profil sıfırlansın mı?",
    text: "Profil adı, avatar seçimi ve seviye kaydı başlangıç durumuna döner. Oyun kayıtların korunur.",
    ok: "Sıfırla"
  });
  if (!ok) return;

  state.profile = { name: "Oyuncu", avatar: AVATARS[0].id, since: Date.now(), level: levelInfo().level };
  saveProfile();
  renderChrome();
  renderView();
  toast("Profil sıfırlandı", "", "", "check");
}

async function clearLocalData() {
  const ok = await askConfirm({
    title: "Tüm yerel veriler silinsin mi?",
    text: "Favoriler, istek listesi, son oynananlar, oyun süreleri, başarımlar, bildirimler ve ayarlar bu tarayıcıdan kalıcı olarak silinir.",
    ok: "Sil"
  });
  if (!ok) return;

  Object.keys(LS).forEach(k => lsDel(LS[k]));

  state.favorites = new Set();
  state.wishlist = new Set();
  state.recent = [];
  state.plays = {};
  state.playtime = {};
  state.achievements = {};
  state.notifications = [];
  state.daily = { date: "", gameId: "" };
  state.profile = { name: "Oyuncu", avatar: AVATARS[0].id, since: Date.now(), level: 1 };
  state.settings = { theme: "dark", accent: "pink", density: "comfortable", reduceMotion: false, layout: "grid" };
  state.tag = "all";
  state.query = "";
  if (els.search) els.search.value = "";
  syncSearchUI();

  applySettings();
  syncSettingsUI();
  renderNotifications();
  renderChrome();
  renderView();
  toast("Yerel veriler temizlendi", "", "", "check");
}

/* ---------- Menüler ---------- */

function closeMenus() {
  if (els.notifPanel) els.notifPanel.hidden = true;
  if (els.profileMenu) els.profileMenu.hidden = true;
  if (els.sidebar) els.sidebar.classList.remove("is-open");
  if (els.sideBackdrop) els.sideBackdrop.hidden = true;
  if (els.bell) els.bell.setAttribute("aria-expanded", "false");
  if (els.profileBtn) els.profileBtn.setAttribute("aria-expanded", "false");
  if (els.burger) els.burger.setAttribute("aria-expanded", "false");
}

function toggleSidebar() {
  if (!els.sidebar) return;
  const open = !els.sidebar.classList.contains("is-open");
  closeMenus();
  if (open) {
    els.sidebar.classList.add("is-open");
    if (els.sideBackdrop) els.sideBackdrop.hidden = false;
    if (els.burger) els.burger.setAttribute("aria-expanded", "true");
  }
}

function togglePanel(panel, btn) {
  if (!panel) return;
  const willOpen = panel.hidden;
  closeMenus();
  if (willOpen) {
    panel.hidden = false;
    if (btn) btn.setAttribute("aria-expanded", "true");
  }
}

/* ---------- Arama ---------- */

function syncSearchUI() {
  if (els.searchClear) els.searchClear.hidden = !state.query;
}

function clearSearch() {
  state.query = "";
  if (els.search) els.search.value = "";
  syncSearchUI();

  if (state.view === "search") setView("discover");
  else renderSearchView();

  if (els.search) els.search.focus();
}

/* ---------- Adres (hash) ---------- */

function handleHash() {
  const id = decodeURIComponent(location.hash.replace(/^#/, ""));
  const g = id && gameById(id);
  if (g) openGame(g, { silent: true });
}

/* ---------- Klavye ---------- */

function onKeydown(e) {
  const playerOpen = !els.player.hidden;

  if (e.key === "Escape") {
    if (!els.detailModal.hidden) { closeDetail(); return; }
    if (!els.confirmModal.hidden) { closeConfirm(false); return; }
    if (playerOpen) { closeGame(); return; }
    if (els.sidebar && els.sidebar.classList.contains("is-open")) { closeMenus(); return; }
    if (document.activeElement === els.search) {
      if (state.query) clearSearch();
      els.search.blur();
    }
    return;
  }

  if (playerOpen) {
    if ((e.key === "f" || e.key === "F") && !e.ctrlKey && !e.metaKey && !e.altKey) toggleFullscreen();
    return;
  }

  if (e.key === "/" && document.activeElement !== els.search && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    els.search.focus();
    els.search.select();
  }
}

/* ---------- Yükleme ---------- */

function buildIndex() {
  state.byId = new Map(state.all.map(g => [g.id, g]));

  const favs = Array.from(state.favorites).filter(id => state.byId.has(id));
  if (favs.length !== state.favorites.size) { state.favorites = new Set(favs); saveFavorites(); }

  const wish = Array.from(state.wishlist).filter(id => state.byId.has(id));
  if (wish.length !== state.wishlist.size) { state.wishlist = new Set(wish); saveWishlist(); }

  const rec = state.recent.filter(r => state.byId.has(r.id));
  if (rec.length !== state.recent.length) { state.recent = rec; saveRecent(); }

  /* Seviyeyi sessizce eşitle (açılışta bildirim üretmez) */
  const info = levelInfo();
  if (Number(state.profile.level) !== info.level) {
    state.profile.level = info.level;
    saveProfile();
  }
}

function finishBoot() {
  if (!els.boot) return;
  els.boot.classList.add("is-done");
  const node = els.boot;
  setTimeout(() => { if (node && node.parentNode) node.parentNode.removeChild(node); }, 700);
  els.boot = null;
}

async function load() {
  try {
    const res = await fetch("data/games.json?v=" + Date.now(), { cache: "no-store" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    state.all = Array.isArray(data.games) ? data.games : [];
  } catch (err) {
    console.error(err);
    state.all = [];
    buildIndex();
    applyView();
    finishBoot();
    toast("Oyun listesi yüklenemedi", "data/games.json okunamadı", "", "alert");
    return;
  }

  buildIndex();
  checkAchievements();
  applyView();
  handleHash();
  finishBoot();
}

/* ---------- Başlat ---------- */

function init() {
  if (els.year) els.year.textContent = String(new Date().getFullYear());

  loadStores();
  applySettings();
  syncSettingsUI();
  syncSearchUI();
  renderNotifications();

  /* Görünüm düğmeleri: üst bar, panel, mobil menü, alt bilgi */
  document.querySelectorAll("button[data-view]").forEach(btn => {
    btn.addEventListener("click", () => setView(btn.dataset.view));
  });

  if (els.brand) {
    els.brand.addEventListener("click", (e) => { e.preventDefault(); setView("discover"); });
  }

  /* Arama */
  if (els.searchForm) els.searchForm.addEventListener("submit", (e) => e.preventDefault());

  els.search.addEventListener("input", (e) => {
    state.query = e.target.value;
    syncSearchUI();
    if (state.query.trim()) {
      if (state.view !== "search") setView("search", { keepScroll: true });
      else renderSearchView();
    } else if (state.view === "search") {
      renderSearchView();
    }
  });

  if (els.searchClear) els.searchClear.onclick = clearSearch;

  /* Paneller */
  if (els.bell) els.bell.onclick = (e) => { e.stopPropagation(); togglePanel(els.notifPanel, els.bell); };
  if (els.profileBtn) els.profileBtn.onclick = (e) => { e.stopPropagation(); togglePanel(els.profileMenu, els.profileBtn); };
  if (els.burger) els.burger.onclick = (e) => { e.stopPropagation(); toggleSidebar(); };
  if (els.sideBackdrop) els.sideBackdrop.onclick = () => closeMenus();

  if (els.notifMarkAll) {
    els.notifMarkAll.onclick = () => {
      state.notifications.forEach(n => { n.read = true; });
      saveNotifications();
      renderNotifications();
      renderChrome();
    };
  }

  document.addEventListener("click", (e) => {
    const inside =
      (els.notifPanel && els.notifPanel.contains(e.target)) ||
      (els.profileMenu && els.profileMenu.contains(e.target)) ||
      (els.sidebar && els.sidebar.contains(e.target));
    const onButton =
      (els.bell && els.bell.contains(e.target)) ||
      (els.profileBtn && els.profileBtn.contains(e.target)) ||
      (els.burger && els.burger.contains(e.target));
    if (!inside && !onButton) closeMenus();
  });

  /* Sıralama */
  if (els.sortSelect) {
    els.sortSelect.onchange = (e) => {
      state.sort = e.target.value;
      lsSet(LS.sort, state.sort);
      renderCollection();
    };
  }

  /* Izgara / liste görünümü */
  if (els.viewToggle) {
    els.viewToggle.querySelectorAll("button").forEach(b => {
      b.onclick = () => {
        const layout = b.dataset.layout === "list" ? "list" : "grid";
        if (layout === state.settings.layout) return;
        state.settings.layout = layout;
        saveSettings();
        applySettings();
        syncSettingsUI();
      };
    });
  }

  /* Hero kontrolleri */
  if (els.heroPrev) els.heroPrev.onclick = () => showSlide(state.heroIndex - 1);
  if (els.heroNext) els.heroNext.onclick = () => showSlide(state.heroIndex + 1);

  /* Detay penceresi */
  if (els.detailClose) els.detailClose.onclick = closeDetail;
  document.querySelectorAll('[data-close="detail"]').forEach(n => { n.onclick = closeDetail; });
  document.querySelectorAll('[data-close="confirm"]').forEach(n => { n.onclick = () => closeConfirm(false); });

  if (els.detailPlay) els.detailPlay.onclick = () => { const g = gameById(state.detailId); if (g) openGame(g); };
  if (els.detailFav) els.detailFav.onclick = () => { const g = gameById(state.detailId); if (g) toggleFav(g); };
  if (els.detailWish) els.detailWish.onclick = () => { const g = gameById(state.detailId); if (g) toggleWish(g); };

  if (els.confirmOk) els.confirmOk.onclick = () => closeConfirm(true);
  if (els.confirmCancel) els.confirmCancel.onclick = () => closeConfirm(false);

  /* Oynatıcı */
  els.pBack.onclick = () => closeGame();
  els.pFav.onclick = () => { const g = gameById(state.openId); if (g) toggleFav(g); };
  els.pWish.onclick = () => { const g = gameById(state.openId); if (g) toggleWish(g); };
  els.pReload.onclick = reloadGame;
  els.pFull.onclick = toggleFullscreen;

  document.addEventListener("fullscreenchange", syncFullscreenUI);
  els.frame.addEventListener("load", () => {
    if (state.openId) els.loading.classList.add("hidden");
  });

  /* Profil */
  if (els.profileSave) {
    els.profileSave.onclick = () => {
      const v = String(els.profileName.value || "").trim().slice(0, 24) || "Oyuncu";
      state.profile.name = v;
      saveProfile();
      renderChrome();
      renderProfile();
      toast("Profil güncellendi", v, "", "check");
    };
  }
  if (els.profileName) {
    els.profileName.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); if (els.profileSave) els.profileSave.click(); }
    });
  }

  /* Ayarlar */
  if (els.themeSeg) {
    els.themeSeg.querySelectorAll("button").forEach(b => {
      b.onclick = () => setSetting("theme", b.dataset.themeOpt);
    });
  }
  if (els.accentSeg) {
    els.accentSeg.querySelectorAll("button").forEach(b => {
      b.onclick = () => setSetting("accent", b.dataset.accentOpt);
    });
  }
  if (els.densitySeg) {
    els.densitySeg.querySelectorAll("button").forEach(b => {
      b.onclick = () => setSetting("density", b.dataset.densityOpt);
    });
  }
  if (els.motionSwitch) {
    els.motionSwitch.onclick = () => setSetting("reduceMotion", !state.settings.reduceMotion);
  }
  if (els.resetProfile) els.resetProfile.onclick = resetProfile;
  if (els.clearData) els.clearData.onclick = clearLocalData;

  /* Klavye + kaydırma + geçmiş */
  window.addEventListener("keydown", onKeydown);

  let tick = false;
  window.addEventListener("scroll", () => {
    if (tick) return;
    tick = true;
    requestAnimationFrame(() => { updateNavSurface(); tick = false; });
  }, { passive: true });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 1080) closeMenus();
  });

  window.addEventListener("popstate", () => {
    const id = decodeURIComponent(location.hash.replace(/^#/, ""));
    const g = id && gameById(id);
    if (g) openGame(g, { silent: true });
    else if (state.openId) closeGame({ keepHash: true });
  });

  /* Güvenlik: açılış ekranı takılı kalmasın */
  setTimeout(finishBoot, 3000);

  load();
}

init();















