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
  profile: "emirix.v2.profile",
  achievements: "emirix.v2.achievements",
  playtime: "emirix.v2.playtime",
  settings: "emirix.v2.settings",
  notifications: "emirix.v2.notifications",
  daily: "emirix.v2.daily",
  sort: "emirix.v2.sort"
};

const VIEWS = ["discover", "library", "favorites", "recent", "search", "profile", "achievements", "stats", "settings"];
const OLD_TABS = { home: "discover", all: "library", recent: "recent", favorites: "favorites" };

const state = {
  all: [],
  byId: new Map(),
  view: "discover",
  query: "",
  sort: "default",
  favorites: new Set(),
  recent: [],
  plays: {},
  playtime: {},
  profile: { name: "Oyuncu", avatar: "nova", since: Date.now(), level: 1, photo: "", banner: "" },
  achievements: {},
  settings: { theme: "dark", accent: "pink", density: "comfortable", reduceMotion: false, layout: "grid", sidebar: "full" },
  notifications: [],
  daily: { date: "", gameId: "" },
  openId: null,
  detailId: null,
  heroIndex: 0,
  heroTimer: null,
  playClock: null,
  playFrom: 0,
  barTimer: null,
  barPinned: false,
  videoSound: false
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

/* Yüklenen fotoğraf varsa onu, yoksa yerleşik avatarı gösterir */
function avatarHTML() {
  if (state.profile.photo) {
    return "<img class='avatar-photo' src='" + esc(state.profile.photo) + "' alt='Profil fotoğrafı' />";
  }
  return avatarSVG(state.profile.avatar);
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

  const rec = lsGet(LS.recent, []);
  state.recent = Array.isArray(rec) ? rec.filter(r => r && r.id) : [];

  const plays = lsGet(LS.plays, {});
  state.plays = (plays && typeof plays === "object") ? plays : {};

  const pt = lsGet(LS.playtime, {});
  state.playtime = (pt && typeof pt === "object") ? pt : {};

  const prof = lsGet(LS.profile, null);
  state.profile = Object.assign({ name: "Oyuncu", avatar: "nova", since: Date.now(), level: 1, photo: "", banner: "" }, prof || {});
  if (!AVATARS.some(a => a.id === state.profile.avatar)) state.profile.avatar = AVATARS[0].id;
  if (typeof state.profile.photo !== "string" || state.profile.photo.indexOf("data:image/") !== 0) state.profile.photo = "";
  if (typeof state.profile.banner !== "string" || state.profile.banner.indexOf("data:image/") !== 0) state.profile.banner = "";

  const ach = lsGet(LS.achievements, {});
  state.achievements = (ach && typeof ach === "object") ? ach : {};

  const st = lsGet(LS.settings, null);
  state.settings = Object.assign({ theme: "dark", accent: "pink", density: "comfortable", reduceMotion: false, layout: "grid", sidebar: "full" }, st || {});
  if (state.settings.layout !== "list") state.settings.layout = "grid";
  if (state.settings.sidebar !== "rail") state.settings.sidebar = "full";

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
function saveRecent() { lsSet(LS.recent, state.recent); }
function savePlays() { lsSet(LS.plays, state.plays); }
function savePlaytime() { lsSet(LS.playtime, state.playtime); }
function saveProfile() {
  /* fotoğraf / arka plan veri adresi içerdiği için kota hatası olabilir */
  try {
    localStorage.setItem(LS.profile, JSON.stringify(state.profile));
    return true;
  } catch (e) { return false; }
}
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
  check: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M5 12.6l4.6 4.4L19 7.4'/></svg>",
  camera: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M4.4 8.6h2.2l1.3-2.1h8.2l1.3 2.1h2.2a1.4 1.4 0 0 1 1.4 1.4v8.6a1.4 1.4 0 0 1-1.4 1.4H4.4A1.4 1.4 0 0 1 3 18.6V10a1.4 1.4 0 0 1 1.4-1.4z'/><circle cx='12' cy='13.6' r='3.4'/></svg>",
  image: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><rect x='3.2' y='4.6' width='17.6' height='14.8' rx='2.2'/><circle cx='8.6' cy='9.8' r='1.6'/><path d='M4.4 17.4l4.6-4.4 3.4 3.2 3-2.6 4.2 3.8'/></svg>",
  volumeOn: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M4 9.6h3.2L12 5.4v13.2L7.2 14.4H4z'/><path d='M15.4 9.4a3.8 3.8 0 0 1 0 5.2'/><path d='M18 6.9a7.2 7.2 0 0 1 0 10.2'/></svg>",
  volumeOff: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M4 9.6h3.2L12 5.4v13.2L7.2 14.4H4z'/><path d='M15.8 9.8l4.6 4.4M20.4 9.8l-4.6 4.4'/></svg>"
};

/* ---------- DOM ---------- */

const $ = s => document.querySelector(s);

const els = {
  navbar: $("#navbar"), brand: $("#brandHome"), navMain: $("#navMain"), burger: $("#navBurger"),
  sideToggle: $("#sideToggle"),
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
  collectionCount: $("#collectionCount"), sortSelect: $("#sortSelect"),
  collectionMore: $("#collectionMore"), collectionMoreText: $("#collectionMoreText"), collectionMoreBtn: $("#collectionMoreBtn"),
  grid: $("#grid"), empty: $("#empty"),

  favSub: $("#favSub"), favCount: $("#favCount"), gridFavorites: $("#gridFavorites"), emptyFavorites: $("#emptyFavorites"),
  recentSub: $("#recentSub"), recentCount: $("#recentCount"), gridRecent: $("#gridRecent"), emptyRecent: $("#emptyRecent"),
  searchTitle: $("#searchTitle"), searchCount: $("#searchCount"), searchSub: $("#searchSub"),
  gridSearch: $("#gridSearch"), emptySearch: $("#emptySearch"),

  profileHero: $("#profileHero"), profileName: $("#profileName"), profileSave: $("#profileSave"), avatarPicker: $("#avatarPicker"),
  photoPreview: $("#photoPreview"), photoPick: $("#photoPick"), photoRemove: $("#photoRemove"), photoFile: $("#photoFile"),
  bannerPreview: $("#bannerPreview"), bannerPick: $("#bannerPick"), bannerRemove: $("#bannerRemove"), bannerFile: $("#bannerFile"),
  achSub: $("#achSub"), achProgress: $("#achProgress"), achList: $("#achList"),
  statCards: $("#statCards"), playChart: $("#playChart"), statsRecent: $("#statsRecent"),

  themeSeg: $("#themeSeg"), accentSeg: $("#accentSeg"), densitySeg: $("#densitySeg"), motionSwitch: $("#motionSwitch"),
  resetProfile: $("#resetProfile"), clearData: $("#clearData"),

  detailModal: $("#detailModal"), detailArt: $("#detailArt"), detailCard: $(".detail-card"), detailKicker: $("#detailKicker"),
  detailTitle: $("#detailTitle"), detailDesc: $("#detailDesc"),
  detailPlay: $("#detailPlay"), detailFav: $("#detailFav"),
  detailMeta: $("#detailMeta"), detailClose: $("#detailClose"),

  confirmModal: $("#confirmModal"), confirmTitle: $("#confirmTitle"), confirmText: $("#confirmText"),
  confirmOk: $("#confirmOk"), confirmCancel: $("#confirmCancel"),

  player: $("#player"), frame: $("#pFrame"), loading: $("#pLoading"),
  pBar: $("#pBar"), pHot: $("#pHot"),
  pTitle: $("#pTitle"), pMeta: $("#pMeta"), pBack: $("#pBack"), pFav: $("#pFav"),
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
  root.dataset.side = state.settings.sidebar === "rail" ? "rail" : "full";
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

  if (els.sideToggle) {
    const rail = state.settings.sidebar === "rail";
    const label = rail ? "Kenar menüyü genişlet" : "Kenar menüyü daralt";
    els.sideToggle.setAttribute("aria-expanded", String(!rail));
    els.sideToggle.setAttribute("aria-label", label);
    els.sideToggle.title = label;
  }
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

  /* hero videosu yalnızca keşfet görünümünde oynar */
  if (v === "discover") resumeHeroVideo();
  else pauseHeroVideo();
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
  if (els.navAvatar) els.navAvatar.innerHTML = avatarHTML();
  if (els.menuAvatar) els.menuAvatar.innerHTML = avatarHTML();
  if (els.navLevel) els.navLevel.textContent = String(info.level);
  if (els.menuName) els.menuName.textContent = state.profile.name;
  if (els.menuLevel) els.menuLevel.textContent = "Seviye " + info.level + " · " + info.xp + " XP";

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
    if (g.thumbnail || g.folder) {
      const img = document.createElement("img");
      img.alt = "";
      img.loading = "lazy";
      if (setThumb(img, g, () => { img.remove(); art.textContent = initials(g.name); })) art.appendChild(img);
      else art.textContent = initials(g.name);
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

/* ---------- Kapak renginden kart tonu ---------- */

/* Kapak görselinin baskın rengini bulup koyu bir tona çevirir; böylece
   kartın rengi oyunun kapağıyla aynı renk ailesinden gelir. */
const tintCache = new Map();

function rgbToHsl(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
}

function sampleCoverTint(img) {
  try {
    const size = 20;
    const cv = document.createElement("canvas");
    cv.width = size;
    cv.height = size;
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, size, size);
    const px = ctx.getImageData(0, 0, size, size).data;

    let r = 0, g = 0, b = 0, w = 0;
    for (let i = 0; i < px.length; i += 4) {
      const R = px[i] / 255, G = px[i + 1] / 255, B = px[i + 2] / 255;
      const max = Math.max(R, G, B), min = Math.min(R, G, B);
      const sat = max === 0 ? 0 : (max - min) / max;
      const weight = 0.1 + sat * 1.8;      // canlı renkler öne çıksın
      r += R * weight;
      g += G * weight;
      b += B * weight;
      w += weight;
    }
    if (!w) return null;

    const hsl = rgbToHsl(r / w, g / w, b / w);
    const h = Math.round(hsl[0] * 360);
    const s = Math.round(Math.min(0.6, Math.max(0.18, hsl[1])) * 100);
    return ["hsl(" + h + " " + s + "% 17%)", "hsl(" + h + " " + s + "% 9%)"];
  } catch (e) {
    return null;
  }
}

function requestCoverTint(g, cb) {
  const list = thumbList(g);
  if (!list.length) return;
  const key = list[0];
  if (tintCache.has(key)) {
    const cached = tintCache.get(key);
    if (cached) cb(cached);
    return;
  }

  let i = 0;
  const tryNext = () => {
    if (i >= list.length) { tintCache.set(key, null); return; }
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      const t = sampleCoverTint(img);
      tintCache.set(key, t);
      if (t) cb(t);
    };
    img.onerror = tryNext;
    img.src = list[i++];
  };
  tryNext();
}

/* Kapak görseli yükleme: manifest'te thumbnail boş kalmış olsa bile
   games/<klasör>/cover.* dosyaları sırayla denenir. */
const THUMB_CANDIDATES = ["cover.png", "cover.jpg", "cover.jpeg", "cover.webp"];

function thumbList(g) {
  const list = [];
  if (g.thumbnail) list.push(g.thumbnail);
  if (g.folder) {
    const dir = "games/" + encodeURIComponent(g.folder) + "/";
    THUMB_CANDIDATES.forEach(n => {
      const u = dir + n;
      if (list.indexOf(u) < 0) list.push(u);
    });
  }
  return list;
}

function setThumb(img, g, onFail) {
  const list = thumbList(g);
  if (!list.length) {
    if (onFail) onFail();
    return false;
  }
  let i = 0;
  img.onerror = () => {
    i += 1;
    if (i < list.length) { img.src = list[i]; return; }
    img.onerror = null;
    img.remove();
    if (onFail) onFail();
  };
  img.src = list[0];
  return true;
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

  if (g.thumbnail || g.folder) {
    const img = document.createElement("img");
    img.alt = g.name + " kapak görseli";
    img.loading = "lazy";
    img.decoding = "async";
    if (setThumb(img, g, fallback)) box.appendChild(img);
    else fallback();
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
  const tint = tintFor(g);

  const c = document.createElement("article");
  c.className = "gcard";
  c.dataset.id = g.id;
  c.tabIndex = 0;
  c.setAttribute("role", "button");
  c.setAttribute("aria-label", g.name + " detaylarını aç");
  c.style.setProperty("--tint", tint[0]);
  c.style.setProperty("--tint-2", tint[1]);

  /* Kapak yüklenince kartın tonu kapağın rengine döner */
  requestCoverTint(g, (t) => {
    c.style.setProperty("--tint", t[0]);
    c.style.setProperty("--tint-2", t[1]);
  });

  const art = artBox(g, "gcard-art");

  const info = document.createElement("div");
  info.className = "gcard-info";

  /* sağ üst: favori */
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

  info.appendChild(tools);

  const h3 = document.createElement("h3");
  h3.className = "gcard-title";
  h3.textContent = g.name;
  info.appendChild(h3);

  if (g.featured) {
    const badge = document.createElement("div");
    badge.className = "gcard-tags";
    const b = document.createElement("span");
    b.className = "is-featured";
    b.textContent = "Öne çıkan";
    badge.appendChild(b);
    info.appendChild(badge);
  }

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
  s.textContent = sub || "Oyun";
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
    if (motionOK() && i < 24) {
      c.classList.add("card-anim");
      c.style.animationDelay = (Math.min(i, 14) * 28) + "ms";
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

  for (let k = 0; k < n; k++) {
    const s = slides[k];
    const active = k === state.heroIndex;
    const v = s.querySelector("video.hero-video");
    if (v && !active) {
      try { v.pause(); v.currentTime = 0; } catch (e) {}
    }
    s.classList.toggle("is-active", active);
    if (!active) { s.classList.remove("is-video-ended"); s.classList.remove("is-cinema"); }
  }

  Array.prototype.forEach.call(els.heroDots.children, (d, k) => {
    d.classList.toggle("is-active", k === state.heroIndex);
  });

  activateHeroSlide();
}

/* ---------- Hero videosu ---------- */

const HERO_AUTO_DELAY = 9000;         // videosuz slaytın ekranda kalma süresi
const HERO_AFTER_VIDEO_DELAY = 5000;  // video bittikten sonra fotoğrafın kalma süresi

function clearHeroTimer() {
  if (!state.heroTimer) return;
  clearTimeout(state.heroTimer);
  clearInterval(state.heroTimer);
  state.heroTimer = null;
}

function scheduleHeroNext(delay) {
  clearHeroTimer();
  if (els.heroStage.children.length < 2 || !motionOK()) return;
  state.heroTimer = setTimeout(() => {
    state.heroTimer = null;
    if (state.view !== "discover" || document.hidden) return;
    if (document.body.classList.contains("is-locked")) return;
    showSlide(state.heroIndex + 1);
  }, delay);
}

/* Aktif slaytın videosunu başlatır; video yoksa otomatik geçişi planlar */
function activateHeroSlide() {
  clearHeroTimer();
  const slide = els.heroStage.children[state.heroIndex];
  if (!slide) return;

  const video = slide.querySelector("video.hero-video");
  if (!video) {
    scheduleHeroNext(HERO_AUTO_DELAY);
    return;
  }

  slide.classList.remove("is-video-ended");
  slide.classList.remove("is-cinema");
  try { video.currentTime = 0; } catch (e) {}
  playVideoSafe(video, () => {
    /* video oynatılamadıysa fotoğrafa dön ve normal süreyle devam et */
    if (!slide.classList.contains("is-active")) return;
    slide.classList.add("is-video-ended");
    scheduleHeroNext(HERO_AUTO_DELAY);
  });
}

function startHeroAuto() {
  clearHeroTimer();
  if (!motionOK()) return;
  const slide = els.heroStage.children[state.heroIndex];
  if (!slide) return;

  const video = slide.querySelector("video.hero-video");
  if (video) {
    if (!video.paused && !video.ended) return;            // zaten oynuyor
    if (slide.classList.contains("is-video-ended")) { scheduleHeroNext(HERO_AFTER_VIDEO_DELAY); return; }
    activateHeroSlide();
    return;
  }
  scheduleHeroNext(HERO_AUTO_DELAY);
}

function pauseHeroVideo() {
  if (!els.heroStage) return;
  Array.prototype.forEach.call(els.heroStage.querySelectorAll("video.hero-video"), (v) => {
    if (!v.paused) { try { v.pause(); } catch (e) {} }
  });
}

function resumeHeroVideo() {
  if (!els.heroStage || state.view !== "discover" || document.hidden) return;
  if (document.body.classList.contains("is-locked")) return;
  const slide = els.heroStage.children[state.heroIndex];
  if (!slide) return;
  const v = slide.querySelector("video.hero-video");
  if (!v || v.ended || slide.classList.contains("is-video-ended")) return;
  if (v.paused) { const p = v.play(); if (p && p.catch) p.catch(() => {}); }
}

/* ---------- Video sesi (hero + detay) ---------- */

function playVideoSafe(video, onFail) {
  video.muted = !state.videoSound;
  let p;
  try { p = video.play(); } catch (e) { if (onFail) onFail(); return; }
  if (!p || !p.catch) return;

  p.catch(() => {
    /* sesli otomatik oynatma engellendiyse sessize dönüp bir daha dene */
    if (!video.muted) {
      state.videoSound = false;
      syncVideoSoundButtons();
      video.muted = true;
      const p2 = video.play();
      if (p2 && p2.catch) p2.catch(() => { if (onFail) onFail(); });
      return;
    }
    if (onFail) onFail();
  });
}

function syncVideoSoundButtons() {
  const on = !!state.videoSound;
  const label = on ? "Sesi kapat" : "Sesi aç";
  document.querySelectorAll(".video-sound").forEach((b) => {
    b.classList.toggle("is-on", on);
    b.title = label;
    b.setAttribute("aria-label", label);
  });
}

function setVideoSound(on) {
  state.videoSound = !!on;

  const list = [];
  if (els.heroStage) {
    Array.prototype.forEach.call(els.heroStage.querySelectorAll("video.hero-video"), v => list.push(v));
  }
  if (els.detailArt) {
    const dv = els.detailArt.querySelector("video.detail-video");
    if (dv) list.push(dv);
  }

  list.forEach((v) => {
    v.muted = !state.videoSound;
    if (state.videoSound && v.paused && !v.ended) {
      const p = v.play();
      if (p && p.catch) p.catch(() => {});
    }
  });

  syncVideoSoundButtons();
}

function toggleVideoSound() { setVideoSound(!state.videoSound); }

function makeSoundButton(extraClass) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "video-sound " + extraClass + (state.videoSound ? " is-on" : "");
  b.title = state.videoSound ? "Sesi kapat" : "Sesi aç";
  b.setAttribute("aria-label", b.title);
  b.innerHTML = ICON.volumeOff + ICON.volumeOn;
  b.addEventListener("click", (e) => { e.stopPropagation(); toggleVideoSound(); });
  return b;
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

    if (g.thumbnail || g.folder) {
      const img = document.createElement("img");
      img.className = "hero-art";
      img.alt = g.name + " görseli";
      if (setThumb(img, g, null)) slide.appendChild(img);
    }

    /* Tanıtım videosu: sessiz başlar, bitene kadar slayt değişmez */
    if (g.video) {
      const vid = document.createElement("video");
      vid.className = "hero-video";
      vid.muted = true;
      vid.defaultMuted = true;
      vid.playsInline = true;
      vid.setAttribute("playsinline", "");
      vid.setAttribute("webkit-playsinline", "");
      vid.setAttribute("disablepictureinpicture", "");
      vid.preload = "metadata";
      vid.src = g.video;

      vid.addEventListener("ended", () => {
        if (!slide.classList.contains("is-active")) return;
        slide.classList.remove("is-cinema");       /* yazılar/butonlar geri gelir */
        slide.classList.add("is-video-ended");     /* alttaki kapak fotoğrafı görünür */
        scheduleHeroNext(HERO_AFTER_VIDEO_DELAY);  /* 5 sn sonra sonraki slayt */
      });

      vid.addEventListener("error", () => {
        slide.classList.add("is-video-ended");
        if (slide.classList.contains("is-active")) scheduleHeroNext(HERO_AUTO_DELAY);
      });

      slide.appendChild(vid);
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
    kicker.appendChild(document.createTextNode(g.featured ? "Öne Çıkan" : "Kütüphaneden"));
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

    /* video varsa: ses aç/kapat düğmesi + slayt üzerine tıklayınca sinema modu */
    if (g.video) {
      slide.appendChild(makeSoundButton("hero-sound"));
      slide.addEventListener("click", (e) => {
        if (e.target && e.target.closest && e.target.closest("button, a")) return;
        slide.classList.add("is-cinema");
        toggleVideoSound();
      });
    }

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
  activateHeroSlide();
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

  list.forEach((g, i) => {
    const rec = state.recent.find(r => r.id === g.id);
    const sec = playSeconds(g.id);
    const bits = [];
    if (rec) bits.push(timeAgo(rec.at));
    if (sec > 0) bits.push(fmtTime(sec));
    const m = miniCard(g, bits.length ? bits.join(" · ") : "Devam et");
    if (motionOK() && i < 10) m.style.animationDelay = (i * 45) + "ms";
    els.continueRow.appendChild(m);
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
  return sortGames(state.all.slice(), state.sort);
}

function collectionEmpty() {
  return {
    brand: true,
    title: "Henüz oyun yok",
    text: "Oyun eklemek için <code>games/</code> klasörüne bir oyun (<code>index.html</code>) koy ve <code>npm run build</code> çalıştır."
  };
}

/* Ana sayfada (Keşfet) en fazla bu kadar oyun gösterilir; kalanı Kütüphane'de */
const HOME_GAME_LIMIT = 6;

function renderCollection() {
  if (!els.collection) return;

  const all = collectionList();
  const inHome = state.view === "discover";
  const list = (inHome && all.length > HOME_GAME_LIMIT) ? all.slice(0, HOME_GAME_LIMIT) : all;

  els.collectionTitle.textContent = "Tüm Oyunlar";
  els.collectionSub.textContent = state.all.length
    ? state.all.length + " oyun · " + state.favorites.size + " favori"
    : "Henüz oyun eklenmedi.";

  els.collectionCount.textContent = list.length === all.length
    ? "(" + list.length + ")"
    : "(" + list.length + " / " + all.length + ")";
  if (els.sortSelect) els.sortSelect.value = state.sort;

  renderCards(els.grid, list, els.empty, collectionEmpty());

  /* Ana sayfada kırpılan oyunlar için kütüphaneye yönlendirme */
  const hasMore = inHome && all.length > list.length;
  if (els.collectionMore) {
    els.collectionMore.hidden = !hasMore;
    if (hasMore && els.collectionMoreText) {
      els.collectionMoreText.textContent = all.length + " oyundan " + list.length +
        " tanesi gösteriliyor. Kalan " + (all.length - list.length) + " oyun kütüphanede.";
    }
  }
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
  else if (v === "search") renderSearchView();
  else if (v === "profile") renderProfile();
  else if (v === "achievements") renderAchievements();
  else if (v === "stats") renderStats();

  if (state.detailId) fillDetail();
  syncPlayerButtons();
}

/* ---------- Favoriler ---------- */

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
  pauseHeroVideo();
}

/* Detay ekranındaki videoyu durdurur ve medya alanını temizler */
function stopDetailVideo() {
  const art = els.detailArt;
  if (!art) return;
  const v = art.querySelector("video.detail-video");
  if (v) { try { v.pause(); } catch (e) {} }
  art.innerHTML = "";
  art.className = "detail-art";
  art.dataset.gid = "";
  const sb = els.detailCard ? els.detailCard.querySelector(".detail-sound") : null;
  if (sb) sb.remove();
  if (els.detailCard) els.detailCard.classList.remove("is-cinema");
}

function closeDetail() {
  state.detailId = null;
  els.detailModal.hidden = true;
  stopDetailVideo();
  if (els.player.hidden) document.body.classList.remove("is-locked");
  resumeHeroVideo();
}

/* Detay ekranı medyası: kapak fotoğrafı + varsa tanıtım videosu.
   Aynı oyun için tekrar çağrıldığında video baştan başlamaz. */
function renderDetailMedia(g) {
  const art = els.detailArt;
  art.dataset.gid = g.id;
  art.className = "detail-art";
  art.innerHTML = "";
  if (els.detailCard) els.detailCard.classList.remove("is-cinema");

  const oldSound = els.detailCard ? els.detailCard.querySelector(".detail-sound") : null;
  if (oldSound) oldSound.remove();

  const placeholder = () => {
    art.classList.add("is-ph");
    const s = document.createElement("span");
    s.textContent = initials(g.name);
    art.appendChild(s);
  };

  if (g.thumbnail || g.folder) {
    const img = document.createElement("img");
    img.alt = g.name + " görseli";
    if (setThumb(img, g, placeholder)) art.appendChild(img);
    else placeholder();
  } else {
    placeholder();
  }

  if (!g.video) return;

  const v = document.createElement("video");
  v.className = "detail-video";
  v.playsInline = true;
  v.setAttribute("playsinline", "");
  v.setAttribute("webkit-playsinline", "");
  v.setAttribute("disablepictureinpicture", "");
  v.preload = "metadata";
  v.src = g.video;
  v.addEventListener("ended", () => {
    art.classList.add("is-video-ended");
    if (els.detailCard) els.detailCard.classList.remove("is-cinema");
  });
  art.appendChild(v);

  if (els.detailCard) els.detailCard.appendChild(makeSoundButton("detail-sound"));

  playVideoSafe(v, () => art.classList.add("is-video-ended"));
}

function fillDetail() {
  const g = gameById(state.detailId);
  if (!g) { closeDetail(); return; }

  if (els.detailArt.dataset.gid !== g.id) renderDetailMedia(g);

  els.detailKicker.textContent = "Oyun";
  els.detailTitle.textContent = g.name;
  els.detailDesc.textContent = g.description || "Bu oyun için açıklama eklenmedi.";

  const isFav = state.favorites.has(g.id);
  els.detailFav.textContent = isFav ? "Favorilerde" : "Favorilere ekle";
  els.detailFav.classList.toggle("is-on", isFav);

  const pt = state.playtime[g.id] || null;
  els.detailMeta.innerHTML = "";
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
    pauseHeroVideo();
  });
}

function closeConfirm(result) {
  els.confirmModal.hidden = true;
  if (confirmResolve) {
    const fn = confirmResolve;
    confirmResolve = null;
    fn(result);
  }
  resumeHeroVideo();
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

  els.pFav.classList.toggle("on", favOn);
  els.pFav.title = favOn ? "Favorilerden çıkar" : "Favorilere ekle";
  els.pFav.setAttribute("aria-label", els.pFav.title);
}

/* ---------- Oynatıcı üst barı: otomatik gizlenme ---------- */

const PLAYER_BAR_DELAY = 3000;
const PLAYER_BAR_ZONE = 72;

function clearPlayerBarTimer() {
  if (state.barTimer) { clearTimeout(state.barTimer); state.barTimer = null; }
}

function showPlayerBar(pin) {
  if (els.pBar) els.pBar.classList.remove("is-hidden");
  if (pin) {
    state.barPinned = true;
    clearPlayerBarTimer();
  }
}

function schedulePlayerBarHide() {
  clearPlayerBarTimer();
  if (state.barPinned) return;
  state.barTimer = setTimeout(() => {
    state.barTimer = null;
    if (state.barPinned) return;
    if (els.pBar) els.pBar.classList.add("is-hidden");
  }, PLAYER_BAR_DELAY);
}

function releasePlayerBar() {
  state.barPinned = false;
  schedulePlayerBarHide();
}

function resetPlayerBar() {
  clearPlayerBarTimer();
  state.barPinned = false;
  if (els.pBar) els.pBar.classList.remove("is-hidden");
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
  els.pMeta.textContent = "EMIRIX GAME HUB";
  els.pOpen.href = g.url;

  els.loading.classList.remove("hidden");
  els.frame.src = g.url;
  els.player.hidden = false;
  document.body.classList.add("is-locked");
  pauseHeroVideo();
  closeDetail();
  closeMenus();
  syncPlayerButtons();

  resetPlayerBar();
  schedulePlayerBarHide();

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
  resetPlayerBar();

  if (els.detailModal.hidden) document.body.classList.remove("is-locked");
  resumeHeroVideo();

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
  els.profileHero.classList.toggle("has-cover", !!state.profile.banner);

  if (state.profile.banner) {
    const cover = document.createElement("div");
    cover.className = "profile-cover";
    cover.style.backgroundImage = "url(\"" + state.profile.banner + "\")";
    els.profileHero.appendChild(cover);

    const shade = document.createElement("div");
    shade.className = "profile-cover-shade";
    els.profileHero.appendChild(shade);
  }

  const coverBtn = document.createElement("button");
  coverBtn.type = "button";
  coverBtn.className = "profile-cover-btn";
  coverBtn.innerHTML = ICON.image + "<span>" + (state.profile.banner ? "Arka planı değiştir" : "Arka plan ekle") + "</span>";
  coverBtn.onclick = () => pickImage("banner");
  els.profileHero.appendChild(coverBtn);

  const av = document.createElement("div");
  av.className = "profile-avatar";
  av.innerHTML = avatarHTML();

  const avEdit = document.createElement("button");
  avEdit.type = "button";
  avEdit.className = "profile-avatar-edit";
  avEdit.title = "Profil fotoğrafı yükle";
  avEdit.setAttribute("aria-label", "Profil fotoğrafı yükle");
  avEdit.innerHTML = ICON.camera;
  avEdit.onclick = () => pickImage("photo");
  av.appendChild(avEdit);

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
        state.profile.photo = "";
        saveProfile();
        renderChrome();
        renderProfile();
        toast("Avatar güncellendi", a.name, "", "check");
      };
      els.avatarPicker.appendChild(b);
    });
  }

  renderProfileMedia();
}

/* ---------- Profil fotoğrafı / arka plan ---------- */

/* Sıkıştırma hedefleri: tarayıcı depolamasını doldurmamak için hem çözünürlük
   hem de dosya ağırlığı sınırlı tutulur. Görsel hedef boyuta ulaşana kadar
   önce kalite, sonra çözünürlük kademeli olarak düşürülür. */
const IMAGE_SPECS = {
  photo: { maxW: 192, maxH: 192, square: true, quality: 0.72, minQuality: 0.4, maxBytes: 24 * 1024 },
  banner: { maxW: 1024, maxH: 512, square: false, quality: 0.68, minQuality: 0.38, maxBytes: 90 * 1024 }
};

function renderProfileMedia() {
  if (els.photoPreview) {
    els.photoPreview.innerHTML = state.profile.photo
      ? "<img src='" + esc(state.profile.photo) + "' alt='Profil fotoğrafı önizleme' />"
      : avatarSVG(state.profile.avatar);
  }
  if (els.photoRemove) els.photoRemove.hidden = !state.profile.photo;

  if (els.bannerPreview) {
    els.bannerPreview.classList.toggle("is-empty", !state.profile.banner);
    els.bannerPreview.innerHTML = state.profile.banner
      ? "<img src='" + esc(state.profile.banner) + "' alt='Arka plan önizleme' />"
      : "<span>Arka plan yok</span>";
  }
  if (els.bannerRemove) els.bannerRemove.hidden = !state.profile.banner;
}

function pickImage(kind) {
  const input = kind === "photo" ? els.photoFile : els.bannerFile;
  if (!input) return;
  input.value = "";
  input.click();
}

/* Görseli ortadan kare kırpar (fotoğraf) veya oranını korur (arka plan),
   yeniden boyutlandırır ve hedef boyuta kadar sıkıştırır. */
let webpSupport = null;

function supportsWebp() {
  if (webpSupport !== null) return webpSupport;
  try {
    const c = document.createElement("canvas");
    c.width = 1;
    c.height = 1;
    webpSupport = c.toDataURL("image/webp").indexOf("data:image/webp") === 0;
  } catch (e) { webpSupport = false; }
  return webpSupport;
}

function dataUrlBytes(dataUrl) {
  const comma = String(dataUrl).indexOf(",");
  if (comma < 0) return String(dataUrl).length;
  return Math.round(((String(dataUrl).length - comma - 1) * 3) / 4);
}

function encodeCanvas(canvas, quality) {
  if (supportsWebp()) {
    const webp = canvas.toDataURL("image/webp", quality);
    if (webp.indexOf("data:image/webp") === 0) return webp;
  }
  return canvas.toDataURL("image/jpeg", quality);
}

function imageToDataURL(img, spec) {
  const nw = img.naturalWidth || img.width;
  const nh = img.naturalHeight || img.height;
  if (!nw || !nh) throw new Error("Görsel boyutu okunamadı");

  let sx = 0, sy = 0, sw = nw, sh = nh;
  if (spec.square) {
    const side = Math.min(nw, nh);
    sx = (nw - side) / 2;
    sy = (nh - side) / 2;
    sw = side;
    sh = side;
  }

  const fit = Math.min(1, spec.maxW / sw, spec.maxH / sh);
  const baseW = Math.max(1, Math.round(sw * fit));
  const baseH = Math.max(1, Math.round(sh * fit));

  let scale = 1;
  let quality = spec.quality;
  let last = "";

  for (let step = 0; step < 12; step++) {
    const w = Math.max(24, Math.round(baseW * scale));
    const h = Math.max(24, Math.round(baseH * scale));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas kullanılamıyor");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);

    last = encodeCanvas(canvas, quality);
    if (last.indexOf("data:image/") !== 0) throw new Error("Görsel kodlanamadı");

    if (dataUrlBytes(last) <= spec.maxBytes) return last;

    /* önce kaliteyi, o bitince çözünürlüğü düşür */
    if (quality > spec.minQuality) {
      quality = Math.max(spec.minQuality, quality - 0.1);
    } else if (scale > 0.3) {
      scale *= 0.78;
    } else {
      break;
    }
  }

  return last;
}

function handleImageFile(kind, file) {
  if (!file) return;

  if (!/^image\//i.test(file.type || "")) {
    toast("Resim seçilmedi", "JPG, PNG veya WebP bir dosya seç.", "", "alert");
    return;
  }
  if (file.size > 12 * 1024 * 1024) {
    toast("Dosya çok büyük", "12 MB altındaki bir görsel seç.", "", "alert");
    return;
  }

  const spec = IMAGE_SPECS[kind];
  const url = URL.createObjectURL(file);
  const img = new Image();

  img.onload = () => {
    URL.revokeObjectURL(url);
    let data = "";
    try {
      data = imageToDataURL(img, spec);
    } catch (e) {
      toast("Görsel işlenemedi", "Bu dosya kullanılamadı.", "", "alert");
      return;
    }

    const previous = state.profile[kind];
    state.profile[kind] = data;
    if (!saveProfile()) {
      state.profile[kind] = previous;
      toast("Kaydedilemedi", "Tarayıcı depolaması dolu olabilir. Daha küçük bir görsel dene.", "", "alert");
      return;
    }

    renderChrome();
    renderProfile();
    toast(
      kind === "photo" ? "Profil fotoğrafı güncellendi" : "Arka plan resmi güncellendi",
      "Otomatik sıkıştırıldı · " + Math.max(1, Math.round(dataUrlBytes(data) / 1024)) + " KB",
      "", "check"
    );
  };

  img.onerror = () => {
    URL.revokeObjectURL(url);
    toast("Görsel okunamadı", "Dosya bozuk olabilir.", "", "alert");
  };

  img.src = url;
}

function clearProfileImage(kind) {
  if (!state.profile[kind]) return;
  state.profile[kind] = "";
  saveProfile();
  renderChrome();
  renderProfile();
  toast(kind === "photo" ? "Profil fotoğrafı kaldırıldı" : "Arka plan resmi kaldırıldı", "", "", "check");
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
    fav ? "favori" : "favori seçilmedi"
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
  if (key === "reduceMotion" && !value) startHeroAuto();
  if (key === "reduceMotion" && value) clearHeroTimer();
}

function toggleSideRail() {
  setSetting("sidebar", state.settings.sidebar === "rail" ? "full" : "rail");
}

async function resetProfile() {
  const ok = await askConfirm({
    title: "Profil sıfırlansın mı?",
    text: "Profil adı, avatar seçimi ve seviye kaydı başlangıç durumuna döner. Oyun kayıtların korunur.",
    ok: "Sıfırla"
  });
  if (!ok) return;

  state.profile = { name: "Oyuncu", avatar: AVATARS[0].id, since: Date.now(), level: levelInfo().level, photo: "", banner: "" };
  saveProfile();
  renderChrome();
  renderView();
  toast("Profil sıfırlandı", "", "", "check");
}

async function clearLocalData() {
  const ok = await askConfirm({
    title: "Tüm yerel veriler silinsin mi?",
    text: "Favoriler, son oynananlar, oyun süreleri, başarımlar, bildirimler ve ayarlar bu tarayıcıdan kalıcı olarak silinir.",
    ok: "Sil"
  });
  if (!ok) return;

  Object.keys(LS).forEach(k => lsDel(LS[k]));

  state.favorites = new Set();
  state.recent = [];
  state.plays = {};
  state.playtime = {};
  state.achievements = {};
  state.notifications = [];
  state.daily = { date: "", gameId: "" };
  state.profile = { name: "Oyuncu", avatar: AVATARS[0].id, since: Date.now(), level: 1, photo: "", banner: "" };
  state.settings = { theme: "dark", accent: "pink", density: "comfortable", reduceMotion: false, layout: "grid", sidebar: "full" };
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
  /* Daraltılmış menüde ipucu için başlıklar */
  document.querySelectorAll(".side-item").forEach(btn => {
    const label = btn.querySelector("span");
    if (label && !btn.title) btn.title = label.textContent.trim();
  });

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
  if (els.sideToggle) els.sideToggle.onclick = () => toggleSideRail();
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

  /* Ana sayfada kalan oyunlar: kütüphaneye geç */
  if (els.collectionMoreBtn) {
    els.collectionMoreBtn.onclick = () => setView("library");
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

  if (els.confirmOk) els.confirmOk.onclick = () => closeConfirm(true);
  if (els.confirmCancel) els.confirmCancel.onclick = () => closeConfirm(false);

  /* Oynatıcı */
  els.pBack.onclick = () => closeGame();
  els.pFav.onclick = () => { const g = gameById(state.openId); if (g) toggleFav(g); };
  els.pReload.onclick = reloadGame;
  els.pFull.onclick = toggleFullscreen;

  document.addEventListener("fullscreenchange", syncFullscreenUI);
  els.frame.addEventListener("load", () => {
    if (state.openId) els.loading.classList.add("hidden");
  });

  /* Detay ekranındaki video: karta tıklayınca sinema modu + ses aç/kapat */
  if (els.detailCard) {
    els.detailCard.addEventListener("click", (e) => {
      if (!els.detailArt.querySelector("video.detail-video")) return;
      if (e.target && e.target.closest && e.target.closest("button, a")) return;
      els.detailCard.classList.add("is-cinema");
      toggleVideoSound();
    });
  }

  /* Sekme arka plana geçince hero videosunu duraklat */
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pauseHeroVideo();
    else resumeHeroVideo();
  });

  /* Oynatıcı üst barı: 3 sn sonra yukarı kayar, imleç üste gelince geri iner */
  if (els.player) {
    const pinBar = () => showPlayerBar(true);

    if (els.pHot) {
      els.pHot.addEventListener("mouseenter", pinBar);
      els.pHot.addEventListener("mousemove", pinBar);
      els.pHot.addEventListener("mouseleave", releasePlayerBar);
      els.pHot.addEventListener("pointerdown", (e) => {
        if (e.pointerType === "touch") {
          state.barPinned = false;
          showPlayerBar(false);
          schedulePlayerBarHide();
        } else {
          pinBar();
        }
      });
    }

    if (els.pBar) {
      els.pBar.addEventListener("mouseenter", pinBar);
      els.pBar.addEventListener("mouseleave", releasePlayerBar);
      els.pBar.addEventListener("focusin", pinBar);
      els.pBar.addEventListener("focusout", releasePlayerBar);
    }

    els.player.addEventListener("mousemove", (e) => {
      if (e.clientY <= PLAYER_BAR_ZONE) pinBar();
      else if (state.barPinned) releasePlayerBar();
      else schedulePlayerBarHide();
    });
  }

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

  /* Profil fotoğrafı + arka plan resmi */
  if (els.photoPick) els.photoPick.onclick = () => pickImage("photo");
  if (els.bannerPick) els.bannerPick.onclick = () => pickImage("banner");
  if (els.photoRemove) els.photoRemove.onclick = () => clearProfileImage("photo");
  if (els.bannerRemove) els.bannerRemove.onclick = () => clearProfileImage("banner");
  if (els.photoFile) {
    els.photoFile.addEventListener("change", (e) => {
      handleImageFile("photo", e.target.files && e.target.files[0]);
    });
  }
  if (els.bannerFile) {
    els.bannerFile.addEventListener("change", (e) => {
      handleImageFile("banner", e.target.files && e.target.files[0]);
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















