(() => {
  if (window.__YTAFPanel) return;
  window.__YTAFPanel = true;
  const TAG = "__YTAF__";
  const post = (type, extra) => window.postMessage(Object.assign({ [TAG]: 1, type }, extra || {}), location.origin);
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let data = null, isOpen = false, root = null, toastTimer = 0, closeTimer = 0;
  let q = "", kindFilter = "all", sortBy = "quality", popOpen = false, lastSig = "";
  const sel = {}, waiters = new Map();
  const fkey = f => f.itag + "|" + (f.trackId || "");

  // ---------- util ----------
  const FRIENDLY = c => !c ? "?" : c.indexOf("avc1") === 0 ? "H.264" : (c.indexOf("vp9") === 0 || c.indexOf("vp09") === 0) ? "VP9"
    : c.indexOf("av01") === 0 ? "AV1" : c.indexOf("mp4a") === 0 ? "AAC" : c === "opus" ? "Opus"
    : c.indexOf("ac-3") === 0 ? "AC-3" : c.indexOf("ec-3") === 0 ? "E-AC-3" : c;
  const size = b => !b ? "—" : b >= 1073741824 ? (b / 1073741824).toFixed(2) + " GB" : (b / 1048576).toFixed(1) + " MB";
  const br = b => !b ? "—" : Math.round(b / 1000) + "k";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const sanitize = s => (s || "video").replace(/[/:*?"<>|]/g, "_").replace(/\s+/g, " ").trim().slice(0, 140);
  const codecText = f => [f.vcodec && FRIENDLY(f.vcodec), f.acodec && FRIENDLY(f.acodec)].filter(Boolean).join(" + ") || "?";
  const extOf = f => f.container === "mp4" && f.kind === "audio" ? "m4a" : (f.container || "mp4");
  const urlTag = () => " [" + (data.videoId || "") + "]";
  const hex = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
  const rgba = (h, a) => { const c = hex(h); return `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${a})`; };
  function fileName(f) {
    const qy = f.kind === "audio" ? br(f.averageBitrate || f.bitrate) : (f.height ? f.height + "p" + (f.fps > 30 ? f.fps : "") : (f.quality || ""));
    const lang = f.trackId ? " " + f.trackId.split(".")[0] : "";
    return sanitize(data.title) + ` [${f.itag} ${qy} ${codecText(f).replace(/ \+ /g, "+")}${lang}]` + urlTag() + "." + extOf(f);
  }
  function variantOf(f) {
    const c = sel[fkey(f)];
    return f.variants.find(v => v.client === c && v.url) || f.variants.find(v => v.url && !v.cipher) || f.variants.find(v => v.url) || f.variants[0];
  }
  const appendTitle = (u, n) => u + (u.indexOf("?") < 0 ? "?" : "&") + "title=" + encodeURIComponent(n);
  function request(type, extra, ms) {
    return new Promise(res => {
      const key = type + ":" + (extra.itag || "") + ":" + (extra.track || "") + ":" + (extra.client || "");
      const t = setTimeout(() => { waiters.delete(key); res(null); }, ms || 10000);
      waiters.set(key, v => { clearTimeout(t); res(v); });
      post(type, extra);
    });
  }
  async function freshUrl(f) {
    const v = variantOf(f);
    if (!v) return null;
    if (v.client === "player" || !v.url) return v.url;
    const r = await request("resolve", { itag: f.itag, track: f.trackId || "", client: v.client }, 12000);
    return (r && r.url) || v.url;
  }
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  // ---------- tema ----------
  const THEMES = {
    dark:   { name: "Dark",   light: false, tint: "#0b0e13", acc: "#e9c87e", acc2: "#f6e3b4", txt: "#f5f2ea", sub: "#a7a294", onAcc: "#141210", spark: ["#f6e3b4", "#e9c87e", "#ffffff"] },
    light:  { name: "Light",  light: true,  tint: "#f7f3ea", acc: "#8f6128", acc2: "#b5813a", txt: "#241f18", sub: "#5f5747", onAcc: "#ffffff", spark: ["#b5813a", "#8f6128", "#ffffff"] },
    pink:   { name: "Pink",   light: false, tint: "#160d12", acc: "#ff7fb0", acc2: "#ffc2d8", txt: "#ffeef5", sub: "#c98ba4", onAcc: "#2a0f1c", spark: ["#ffc2d8", "#ff7fb0", "#fff1f7"] },
    green:  { name: "Green",  light: false, tint: "#0a120d", acc: "#3ddc97", acc2: "#a9f0cf", txt: "#eafcf2", sub: "#8fbfa8", onAcc: "#0a1f14", spark: ["#a9f0cf", "#3ddc97", "#ffffff"] },
    purple: { name: "Purple", light: false, tint: "#100c19", acc: "#b78cff", acc2: "#e0ccff", txt: "#f3edff", sub: "#a795c9", onAcc: "#1d1230", spark: ["#e0ccff", "#b78cff", "#ffffff"] },
    blue:   { name: "Blue",   light: false, tint: "#0a0f18", acc: "#5eb0ff", acc2: "#bcdcff", txt: "#ecf4ff", sub: "#8fa6c9", onAcc: "#0c1a2e", spark: ["#bcdcff", "#5eb0ff", "#ffffff"] },
    yellow: { name: "Yellow", light: false, tint: "#120e06", acc: "#ffcf4d", acc2: "#ffe9ad", txt: "#fff8e6", sub: "#c9b586", onAcc: "#241a06", spark: ["#ffe9ad", "#ffcf4d", "#ffffff"] },
    orange: { name: "Orange", light: false, tint: "#130c06", acc: "#ff9448", acc2: "#ffd0a8", txt: "#fff2e8", sub: "#c9a184", onAcc: "#2a1408", spark: ["#ffd0a8", "#ff9448", "#ffffff"] },
    teal:   { name: "Teal",   light: false, tint: "#071110", acc: "#38e0c8", acc2: "#b0f5ea", txt: "#e9fcf8", sub: "#87c2b8", onAcc: "#062421", spark: ["#b0f5ea", "#38e0c8", "#ffffff"] }
  };
  const ORDER = ["dark", "light", "pink", "green", "purple", "blue", "yellow", "orange", "teal"];
  let themeName = "dark";
  try { themeName = localStorage.getItem("yt-af-theme") || "dark"; } catch (e) {}
  if (!THEMES[themeName]) themeName = "dark";
  function applyCssVars(th) {
    const s = root.style;
    root.classList.toggle("ytaf-light", !!th.light);
    s.setProperty("--txt", th.txt); s.setProperty("--sub", th.sub);
    s.setProperty("--acc", th.acc); s.setProperty("--acc2", th.acc2); s.setProperty("--onAcc", th.onAcc);
    s.setProperty("--hair", th.light ? "rgba(70,52,28,.30)" : "rgba(255,255,255,.12)");
    s.setProperty("--hair2", th.light ? "rgba(70,52,28,.16)" : "rgba(255,255,255,.07)");
    s.setProperty("--chip", th.light ? "rgba(70,52,28,.08)" : "rgba(255,255,255,.06)");
    s.setProperty("--surfTint", rgba(th.tint, th.light ? .88 : .5));
    s.setProperty("--popTint", rgba(th.tint, th.light ? .97 : .72));
    s.setProperty("--edgeHi", th.light ? "rgba(255,255,255,.95)" : "rgba(255,255,255,.18)");
    s.setProperty("--edgeIn", th.light ? "rgba(70,52,28,.18)" : "rgba(255,255,255,.06)");
    s.setProperty("--shadow", th.light ? "0 24px 70px rgba(70,52,28,.30),0 4px 18px rgba(70,52,28,.16)" : "0 24px 70px rgba(0,0,0,.38)");
    s.setProperty("--popShadow", th.light ? "0 18px 50px rgba(70,52,28,.28)" : "0 18px 50px rgba(0,0,0,.45)");
    s.setProperty("color-scheme", th.light ? "light" : "dark");
  }

  // ---------- ukuran ----------
  const SIZES = { s: { w: 430, h: 400 }, m: { w: 644, h: 520 }, l: { w: 880, h: 760 } };
  const SIZE_ORDER = ["s", "m", "l"];
  let sizeMode = "m";
  try { sizeMode = localStorage.getItem("yt-af-size") || "m"; } catch (e) {}
  if (!SIZES[sizeMode]) sizeMode = "m";

  // ---------- ikon ----------
  const grad = id => `<defs><linearGradient id="${id}" x1="3" y1="4" x2="21" y2="21" gradientUnits="userSpaceOnUse"><stop style="stop-color:var(--acc)"/><stop offset="1" style="stop-color:var(--acc2)"/></linearGradient></defs>`;
  const I_LOGO = (() => {
    const an = s => RM ? "" : s;
    const spark = (x, y, dx, dur, beg, col, rot) => RM
      ? `<path d="M0 -1Q.08 -.08 1 0Q.08 .08 0 1Q-.08 .08 -1 0Q-.08 -.08 0 -1Z" transform="translate(${x + dx * .4} ${y - 6}) scale(1.4)" style="fill:${col}" opacity=".7"/>`
      : `<g opacity="0"><animate attributeName="opacity" values="0;1;.9;0" keyTimes="0;.15;.65;1" dur="${dur}s" begin="${beg}s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="translate" values="${x} ${y};${x + dx} ${y - 15}" dur="${dur}s" begin="${beg}s" repeatCount="indefinite"/><path d="M0 -1Q.08 -.08 1 0Q.08 .08 0 1Q-.08 .08 -1 0Q-.08 -.08 0 -1Z" style="fill:${col}"><animateTransform attributeName="transform" type="scale" values=".9;2;.66" keyTimes="0;.4;1" dur="${dur}s" begin="${beg}s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="rotate" additive="sum" values="0;${rot}" dur="${dur}s" begin="${beg}s" repeatCount="indefinite"/></path></g>`;
    return `<svg viewBox="2.5 3.5 19 19" fill="none" aria-hidden="true">${grad("ytg-logo")}<ellipse cx="12" cy="20.7" rx="2.5" ry=".45" style="fill:var(--acc)" opacity=".22">${an('<animate attributeName="rx" values="2.5;3;2.5" dur="2.667s" repeatCount="indefinite"/><animate attributeName="opacity" values=".22;.4;.22" dur="2.667s" repeatCount="indefinite"/>')}</ellipse><g transform="translate(12 13.2) scale(1.3) translate(-12 -13.2)"><g>${an('<animateTransform attributeName="transform" type="translate" values="0 0;0 .8;0 0" keyTimes="0;.5;1" calcMode="spline" keySplines=".45 0 .55 1;.45 0 .55 1" dur="2.667s" repeatCount="indefinite"/>')}<path d="M6.96 9.7Q5.8 7.6 8.04 8.47L9.76 9.13Q12 10 14.24 9.13L15.96 8.47Q18.2 7.6 17.04 9.7L13.16 16.7Q12 18.8 10.84 16.7Z" fill="url(#ytg-logo)" stroke="url(#ytg-logo)" stroke-width=".95" stroke-linejoin="round"/></g></g>${spark(4.4, 20.6, -.8, 1.24, -.806, "var(--acc2)", -50)}${spark(19.8, 21.4, .8, 1.08, -.778, "var(--acc)", 55)}</svg>`;
  })();
  const I_THEME = `<svg viewBox="0 0 24 24" fill="none">${grad("ytg-t")}<path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" stroke="url(#ytg-t)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="13.5" cy="6.5" r="1.1" style="fill:var(--acc)"/><circle cx="17.5" cy="10.5" r="1.1" style="fill:var(--acc2)"/><circle cx="8.5" cy="7.5" r="1.1" style="fill:var(--acc2)"/><circle cx="6.5" cy="12.5" r="1.1" style="fill:var(--acc)"/></svg>`;
  const I_REFRESH = `<svg viewBox="0 0 24 24" fill="none">${grad("ytg-r")}<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" stroke="url(#ytg-r)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M21 3v5h-5" stroke="url(#ytg-r)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const I_LANG = `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">${grad("ytg-lang")}<path d="M13.8 4.2H6.6a3.4 3.4 0 0 0-3.4 3.4v5.2a3.4 3.4 0 0 0 3.4 3.4h1v2.9c0 .55.64.85 1.06.5l3.94-3.4h4.8a3.4 3.4 0 0 0 3.4-3.4v-2.6" stroke="url(#ytg-lang)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M9.3 13.4 12 7.4l2.7 6M10.2 11.4h3.6" stroke="url(#ytg-lang)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M18.4 2.2 19.5 4.3 21.6 5.4 19.5 6.5 18.4 8.6 17.3 6.5 15.2 5.4 17.3 4.3Z" fill="url(#ytg-lang)"/></svg>`;
  const I_COPY = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="3"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
  const I_OPEN = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>`;
    const I_FOLDER = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>`;
  const I_CLOSE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>`;
  const I_CHECK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5.5 5.5L20 6.5"/></svg>`;
  const I_DL = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v10m0 0 4-4m-4 4-4-4"/><path d="M4 16.5v1A3.5 3.5 0 0 0 7.5 21h9a3.5 3.5 0 0 0 3.5-3.5v-1"/></svg>`;
  const I_PAUSE = `<svg viewBox="0 0 24 24" fill="currentColor"><rect x="7" y="5" width="3.6" height="14" rx="1.8"/><rect x="13.4" y="5" width="3.6" height="14" rx="1.8"/></svg>`;
  const I_PLAY = `<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M8.2 5.6v12.8L18.6 12Z"/></svg>`;
  const I_TRASH = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9.5 7V5.6A1.6 1.6 0 0 1 11.1 4h1.8a1.6 1.6 0 0 1 1.6 1.6V7"/><path d="m6.3 7 .8 11.3a2 2 0 0 0 2 1.9h5.8a2 2 0 0 0 2-1.9L17.7 7"/><path d="M10 11.2v5M14 11.2v5"/></svg>`;
  const I_GEAR = `<svg viewBox="0 0 24 24" fill="none" stroke="url(#ytg-g)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${grad("ytg-g")}<circle cx="12" cy="12" r="3.1"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`;
  const ico = s => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${s}</svg>`;
  const I_TAB_FMT = ico('<rect x="3.5" y="4.5" width="3" height="3" rx="1"/><rect x="3.5" y="10.5" width="3" height="3" rx="1"/><rect x="3.5" y="16.5" width="3" height="3" rx="1"/><path d="M10 6h10.5M10 12h7.5M10 18h9"/>');
  const I_FILTER = `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">${grad("ytg-f")}<path d="M4.5 5.5h15l-5.8 6.8v5.2l-3.4 1.9v-7.1Z" stroke="url(#ytg-f)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const I_SORT   = `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">${grad("ytg-s")}<path d="M4 6h11M4 12h8M4 18h5" stroke="url(#ytg-s)" stroke-width="1.6" stroke-linecap="round"/><path d="M18.5 8v10m0 0 3-3m-3 3-3-3" stroke="url(#ytg-s)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const I_K_ALL   = ico('<rect x="4" y="4" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2"/>');
  const I_K_VID   = ico('<rect x="3.5" y="5" width="17" height="14" rx="3.5"/><path d="M10.2 9.4v5.2l4.6-2.6Z" fill="currentColor" stroke="none"/>');
  const I_K_AUD   = ico('<path d="M9.5 17.5V6.8l9-2v10.7"/><circle cx="7" cy="17.5" r="2.5"/><circle cx="16" cy="15.5" r="2.5"/>');
  const I_K_MUX   = ico('<rect x="3" y="5" width="12.5" height="11.5" rx="3"/><path d="M7.4 8.4v4.7l4.1-2.35Z" fill="currentColor" stroke="none"/><path d="M20.6 15.6V6.4l-3.6.9"/><circle cx="18.8" cy="15.9" r="1.8"/>');
  const I_K_SUB   = ico('<rect x="3" y="5.5" width="18" height="13" rx="3.5"/><path d="M10.6 10.4c-.5-.6-1.2-.9-2-.9-1.5 0-2.6 1.1-2.6 2.5s1.1 2.5 2.6 2.5c.8 0 1.5-.3 2-.9M17.9 10.4c-.5-.6-1.2-.9-2-.9-1.5 0-2.6 1.1-2.6 2.5s1.1 2.5 2.6 2.5c.8 0 1.5-.3 2-.9"/>');
const I_K_THUMB = ico('<rect x="3.5" y="5" width="17" height="14" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="M3.5 16.5 8.5 12.5l3.5 3 3.5-4 5 5"/>');
  const I_S_QUA   = ico('<path d="M10.5 5.5 12 9.5l4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5Z"/><path d="M18 4v4M20 6h-4"/><path d="M17.5 16.5v3M19 18h-3"/>');
  const I_S_SIZ   = ico('<ellipse cx="12" cy="6" rx="7.5" ry="2.8"/><path d="M4.5 6v12c0 1.55 3.36 2.8 7.5 2.8s7.5-1.25 7.5-2.8V6"/><path d="M4.5 12c0 1.55 3.36 2.8 7.5 2.8s7.5-1.25 7.5-2.8"/>');
  const I_S_BIT   = ico('<path d="M4.5 18.5a9 9 0 1 1 15 0"/><path d="M12 14.5 15.8 9.6"/><circle cx="12" cy="14.5" r="1.5"/>');
  const I_S_TAG   = ico('<path d="M9.5 4.5 7.5 19.5M16.5 4.5l-2 15M4.5 9h15.5M3.5 15h15.5"/>');
  const sizeIco = m => {
    const r = { s: 2.5, m: 4, l: 5.5 }[m] || 4, x = 12 - r, w = r * 2;
    return `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">${grad("ytg-sz")}<rect x="3.5" y="3.5" width="17" height="17" rx="4.5" stroke="url(#ytg-sz)" stroke-width="1.6"/><rect x="${x}" y="${x}" width="${w}" height="${w}" rx="${r > 4 ? 2.5 : 1.6}" fill="url(#ytg-sz)" opacity=".92"/></svg>`;
  };

  // ---------- opsi dropdown ----------
  const KIND_OPTS = [["all", "Semua"], ["muxed", "Video + Audio"], ["video", "Video"], ["audio", "Audio"], ["subtitle", "Subtitles"], ["thumbnail", "Thumbnails"]];
  const SORT_OPTS = [["quality", "Kualitas"], ["size", "Ukuran"], ["bitrate", "Bitrate"], ["itag", "Itag"]];
  const KIND_ICO = { all: I_K_ALL, video: I_K_VID, audio: I_K_AUD, muxed: I_K_MUX, subtitle: I_K_SUB, thumbnail: I_K_THUMB };
  const SORT_ICO = { quality: I_S_QUA, size: I_S_SIZ, bitrate: I_S_BIT, itag: I_S_TAG };
  const KIND_TIP = {
    all: "Tampilkan semua jenis: video, audio, video+audio & subtitle",
    video: "Hanya video",
    audio: "Hanya audio",
    muxed: "Hanya video+audio",
    subtitle: "Hanya terjemahan",
    thumbnail: "Hanya thumbnail (gambar .jpg & .webp)"
  };
  const SORT_TIP = {
    quality: "Urutkan dari resolusi / kualitas tertinggi",
    size: "Urutkan dari ukuran file terbesar",
    bitrate: "Urutkan dari bitrate tertinggi",
    itag: "Urutkan berdasarkan nomor itag"
  };
  const SUBFMT_TIP = {
    srt: "SubRip (.srt) — format subtitle paling umum, didukung hampir semua pemutar",
    vtt: "WebVTT (.vtt) — format subtitle web / HTML5",
    txt: "Teks polos (.txt) — isi subtitle tanpa timestamp",
    xml: "XML timedtext (.xml) — format asli YouTube (srv3)"
  };
  const SRC_TIP = x => "Sumber URL: " + x.client + "\n" + (
    !x.url ? "Tidak ada URL dari sumber ini — tidak bisa dipilih"
    : x.cipher ? "🔒 URL terenkripsi — perlu dekripsi signature dulu, sedikit lebih lambat"
    : x.throttled ? "🐌 URL kena throttle YouTube — unduhan bisa sangat lambat"
    : "URL langsung");
  // ---------- muat preferensi yang tersimpan ----------
  try {
    q = localStorage.getItem("yt-af-q") || "";
    kindFilter = localStorage.getItem("yt-af-kind") || "muxed";
    sortBy = localStorage.getItem("yt-af-sort") || "quality";
  } catch (e) {}
  if (!KIND_OPTS.some(o => o[0] === kindFilter)) kindFilter = "muxed";
  if (!SORT_OPTS.some(o => o[0] === sortBy)) sortBy = "quality";
  const varMark = x => !x.url ? "no url" : x.cipher ? "🔒" : x.throttled ? "🐌" : "";

  // ---------- subtitle (asli + terjemahan otomatis) ----------
  const SUBFMT_OPTS = [["srt", "SRT"], ["vtt", "VTT"], ["txt", "TXT"], ["xml", "XML"]];
  const SUB_MIME = { srt: "application/x-subrip", vtt: "text/vtt", txt: "text/plain", xml: "text/xml" };
  let subFmt = "srt";
  try { subFmt = localStorage.getItem("yt-af-subfmt") || "srt"; } catch (e) {}
  if (!SUBFMT_OPTS.some(o => o[0] === subFmt)) subFmt = "srt";
  const subSel = {};
  const setQParam = (url, name, val) => {
    const re = new RegExp("([?&])" + name + "=[^&]*");
    const enc = encodeURIComponent(val);
    return re.test(url) ? url.replace(re, (m, p1) => p1 + name + "=" + enc)
                        : url + (url.indexOf("?") < 0 ? "?" : "&") + name + "=" + enc;
  };
  const b64u8 = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); return btoa(s); };
  function subSource() {
    const cs = (data && data.captions) || [];
    return cs.find(c => c.kind !== "asr" && c.isTranslatable !== false) || cs.find(c => c.isTranslatable !== false) || null;
  }
  function subEntries() {
    const cs = (data && data.captions) || [];
    const orig = cs.map(c => ({ key: "sub|" + (c.vssId || c.lang + "|" + c.name), c, tl: false }));
    const src = subSource();
    const tl = src ? ((data && data.subLangs) || []).map(l => ({ key: "tl|" + l.lang, l, src, tl: true })) : [];
    return { orig, tl };
  }
  function vttToSrt(vtt) {
    const fix = t => {
      const m = t.trim().match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\.(\d{3})$/);
      if (!m) return null;
      return (m[1] || "0").padStart(2, "0") + ":" + m[2].padStart(2, "0") + ":" + m[3] + "," + m[4];
    };
    const out = []; let n = 1;
    for (let b of String(vtt || "").replace(/\r/g, "").split(/\n{2,}/)) {
      b = b.trim();
      if (!b || /^(WEBVTT|NOTE|STYLE|REGION)/.test(b)) continue;
      const lines = b.split("\n");
      const ti = lines.findIndex(l => l.includes("-->"));
      if (ti < 0) continue;
      const sides = lines[ti].split("-->");
      const s = fix(sides[0]), e = fix((sides[1] || "").trim().split(/\s+/)[0]);
      if (!s || !e) continue;
      const text = lines.slice(ti + 1).join("\n").replace(/<[^>]*>/g, "")
        .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").trim();
      if (!text) continue;
      out.push(n++ + "\n" + s + " --> " + e + "\n" + text);
    }
    return out.join("\n\n") + "\n";
  }
  function vttToTxt(vtt) {
    const out = []; let prev = "";
    for (let b of String(vtt || "").replace(/\r/g, "").split(/\n{2,}/)) {
      b = b.trim();
      if (!b || /^(WEBVTT|NOTE|STYLE|REGION)/.test(b)) continue;
      const lines = b.split("\n");
      const ti = lines.findIndex(l => l.includes("-->"));
      if (ti < 0) continue;
      const text = lines.slice(ti + 1).join(" ").replace(/<[^>]*>/g, "")
        .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
      if (text && text !== prev) { out.push(text); prev = text; }
    }
    return out.join("\n") + "\n";
  }
  function subRowHtml(e, i, anim) {
    const fmt = subSel[e.key] || subFmt;
    const fmtLbl = (SUBFMT_OPTS.find(o => o[0] === fmt) || SUBFMT_OPTS[0])[1];
    const num = e.tl ? e.l.name : e.c.name;
    const badge = e.tl ? esc(e.l.lang) + " · auto" : esc(e.c.lang) + (e.c.kind === "asr" ? " · auto" : "");
    const meta = e.tl
      ? ["Terjemahan otomatis", "sumber: " + e.src.name, "tlang=" + e.l.lang].join(" · ")
      : ["Subtitle", e.c.kind === "asr" ? "auto-generated" : "manual", e.c.vssId || e.c.lang].join(" · ");
    return `<div class="ytaf-row${anim ? " ytaf-anim" : ""}"${anim ? ` style="animation-delay:${Math.min(i * 22, 360)}ms"` : ""}>` +
      `<div class="ytaf-info"><div class="ytaf-q"><span class="ytaf-num">${esc(num)}</span><span class="ytaf-badge">${badge}</span></div><div class="ytaf-meta">${esc(meta)}</div></div>` +
      `<span class="ytaf-selwrap ytaf-srcwrap"><button type="button" class="ytaf-sel ytaf-src ytaf-ddbtn" data-act="dd" data-dd="sfmt" data-key="${esc(e.key)}" title="Format subtitle" aria-haspopup="listbox" aria-expanded="false"><span class="ytaf-ddlbl">${esc(fmtLbl)}</span></button></span>` +
      `<div class="ytaf-act"><button class="ytaf-ib" data-act="dl" data-key="${esc(e.key)}" title="Unduh subtitle">${I_DL}</button>` +
      `<button class="ytaf-ib" data-act="copy" data-key="${esc(e.key)}" title="Salin URL">${I_COPY}</button>` +
      `<button class="ytaf-ib" data-act="open" data-key="${esc(e.key)}" title="Buka di tab">${I_OPEN}</button></div></div>`;
  }
  async function subAct(act, key, b) {
    const se = subEntries();
    const e = se.orig.find(x => x.key === key) || se.tl.find(x => x.key === key);
    if (!e) return;
    const fmt = subSel[key] || subFmt;
    const base = e.tl ? setQParam(e.src.baseUrl, "tlang", e.l.lang) : e.c.baseUrl;
    const lang = e.tl ? e.l.lang : e.c.lang;
    const url = setQParam(base, "fmt", fmt === "xml" ? "srv3" : (fmt === "srt" || fmt === "txt") ? "vtt" : fmt);
    if (act === "copy") {
      try { await navigator.clipboard.writeText(url); toastMsg("URL subtitle disalin ✔"); }
      catch (err) { toastMsg("Gagal menyalin", true); }
      return;
    }
    if (act === "open") { window.open(url, "_blank"); toastMsg("Link dibuka di tab baru ✔"); return; }
    if (data.isLive) return toastMsg("Live stream tidak bisa diunduh", true);
    const dkey = key + "|" + fmt;
    const dup = DL.items.find(x => x.key === dkey && x.state !== "done" && x.state !== "error");
    if (dup) { setView("dl"); flashRow(dup.id); toastMsg("Sudah ada di daftar unduhan"); return; }
    const ik = "dl:" + dkey;
    if (inflight.has(ik)) return;
    inflight.add(ik); b.classList.add("ytaf-busy"); pendStart();
    try {
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      let txt = await res.text();
      if (!txt.trim()) throw new Error("subtitle kosong — coba Refresh");
      if (fmt === "srt") txt = vttToSrt(txt);
      else if (fmt === "txt") txt = vttToTxt(txt);
      const bytes = new TextEncoder().encode(txt);
      const name = sanitize(data.title) + " [" + lang + (e.tl ? " auto" : "") + " " + fmt + "]" + urlTag() + "." + fmt;
      const wasEmpty = !DL.items.length;
      await sendCmd("add", { item: {
        key: dkey, vid: data.videoId, itag: 0, trackId: "", client: "subtitle",
        name, mime: SUB_MIME[fmt] || "text/plain",
        url: "data:application/octet-stream;base64," + b64u8(bytes),
        urlT: Date.now(), clen: bytes.length, total: bytes.length
      }});
      if (wasEmpty) setView("dl");
      pulseBadge(); pendEnd("Subtitle ditambahkan ✔");
    } catch (err) { pendEnd("Gagal: " + (err && err.message || err), true); }
    finally { inflight.delete(ik); b.classList.remove("ytaf-busy"); }
  }

  // ---------- thumbnails (gambar sampul video: .jpg + .webp dari i.ytimg.com) ----------
  const THUMB_SPECS = [
    ["maxresdefault", 1280, 720],
    ["sddefault", 640, 480],
    ["hqdefault", 480, 360],
    ["mqdefault", 320, 180],
    ["default", 120, 90]
  ];
  const THUMB_EXTS = ["jpg", "webp"]; // jpg dulu → default pilihan tetap JPG
  let thumbVid = "", thumbList = [], thumbAuto = true;
  const thumbQ = t => (t.h || 0) + "p";
  const thumbFmt = t => t.ext.toUpperCase();
  const thumbUrl = (id, name, ext) => ext === "webp"
    ? "https://i.ytimg.com/vi_webp/" + id + "/" + name + ".webp"
    : "https://i.ytimg.com/vi/" + id + "/" + name + ".jpg";
  // aturan nama output sama seperti yang lain: Judul [id kualitas FORMAT] [videoId].ext
  const thumbName = t => sanitize(data.title) + " [" + t.name + " " + thumbQ(t) + " " + thumbFmt(t) + "]" + urlTag() + "." + t.ext;
  function thumbEntries() {
    if (!data || !data.videoId) return [];
    if (thumbVid !== data.videoId) {
      thumbVid = data.videoId; thumbAuto = true;
      thumbList = [];
      for (const [name, w, h] of THUMB_SPECS)
        for (const ext of THUMB_EXTS)
          thumbList.push({ key: "thumb|" + name + "|" + ext, name, ext, w, h, ok: null, p: null, clen: null,
            url: thumbUrl(data.videoId, name, ext) });
      for (const t of thumbList) probeThumb(t);
    }
    return thumbList;
  }
  const thumbBest = () => thumbList.find(t => t.ok !== false) || thumbList[0] || null;
  function probeThumb(t) {
    if (t.p) return t.p;
    const vid = thumbVid;
    const done = ok => {
      if (thumbVid !== vid) return;
      t.ok = ok;
      if (!ok && thumbAuto && rowThumb === t.key) { const b = thumbBest(); if (b) rowThumb = b.key; }
      if (mmRows.thumb) { mmUpdateThumb(); mmUpdateMerge(); }
    };
    t.p = new Promise(res => {
      const img = new Image();
      img.onload = () => {
        if (thumbVid === vid) { t.w = img.naturalWidth || t.w; t.h = img.naturalHeight || t.h; }
        // placeholder abu-abu 120x90 = thumbnail tidak tersedia (berlaku jpg & webp)
        const ok = t.name === "default" || img.naturalWidth > 120;
        done(ok); res(ok);
      };
      img.onerror = () => { done(false); res(false); };
      img.src = t.url;
    });
    return t.p;
  }

  // ---------- CSS (semua di-scope #ytaf-root) ----------
  const CSS = `
#ytaf-root,#ytaf-root *{-webkit-user-select:none;user-select:none}
#ytaf-root input,#ytaf-root textarea,#ytaf-root [contenteditable]{-webkit-user-select:text;user-select:text}
#ytaf-root.ytaf-off>*:not(style){display:none!important}
:where(#ytaf-root,#ytaf-root *){box-sizing:border-box;margin:0;padding:0;font-family:system-ui,'Segoe UI',Roboto,sans-serif;-webkit-tap-highlight-color:transparent}
#ytaf-root{position:fixed;inset:0;z-index:2147483647;pointer-events:none;color:var(--txt);font-size:14px;line-height:1.45;-webkit-font-smoothing:antialiased}
:where(#ytaf-root) button{appearance:none;-webkit-appearance:none;border:0;background:none;color:inherit;font:inherit;cursor:pointer;touch-action:manipulation}
#ytaf-root svg{display:block;pointer-events:none;flex:none}
#ytaf-root [hidden]{display:none!important}
#ytaf-root :focus-visible{outline:1.5px solid var(--acc);outline-offset:2px}
#ytaf-root .ytaf-glass{position:absolute;pointer-events:auto;color:var(--txt);background:var(--surfTint);border:1px solid var(--hair2);
  backdrop-filter:blur(18px) saturate(1.4);-webkit-backdrop-filter:blur(18px) saturate(1.4);box-shadow:var(--shadow)}
#ytaf-root #ytaf-glass{position:absolute;inset:0;width:100%;height:100%;z-index:1002;pointer-events:none}
#ytaf-root #ytaf-tog{right:16px;bottom:16px;z-index:1000;height:50px;padding:0;border-radius:999px;font-size:14px;font-weight:600;
  visibility:hidden;transition:transform .18s cubic-bezier(.34,1.56,.64,1),border-color .25s}
#ytaf-root #ytaf-tog:hover{border-color:var(--hair)}
#ytaf-root #ytaf-tog:active{transform:scale(.94)}
#ytaf-root .ytaf-tog-in{position:relative;z-index:3;pointer-events:auto;cursor:pointer;user-select:none;-webkit-user-select:none;
  display:flex;align-items:center;gap:9px;height:100%;padding:0 20px;border-radius:inherit}
#ytaf-root .ytaf-tog-in::before{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;
  box-shadow:inset 0 1px 0 var(--edgeHi),inset 0 0 0 1px var(--edgeIn)}
#ytaf-root #ytaf-tog svg{width:26px;height:26px;overflow:visible}
#ytaf-root #ytaf-tog b{font-size:16px;font-weight:600;font-variant-numeric:tabular-nums;letter-spacing:.02em;
  background:linear-gradient(135deg,var(--acc),var(--acc2));-webkit-background-clip:text;background-clip:text;color:transparent}
#ytaf-root #ytaf-panel{right:12px;bottom:84px;z-index:1001;width:var(--pw,644px);height:var(--ph,520px);max-height:calc(100vh - 96px);
  border-radius:26px;overflow:hidden;visibility:hidden;display:flex;flex-direction:column;
  transition:width .3s cubic-bezier(.22,1,.36,1),height .3s cubic-bezier(.22,1,.36,1)}
#ytaf-root .ytaf-pin{position:relative;z-index:3;pointer-events:auto;display:flex;flex-direction:column;flex:1;min-height:0}
#ytaf-root .ytaf-pin::before{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:5;
  box-shadow:inset 0 1px 0 var(--edgeHi),inset 0 0 0 1px var(--edgeIn)}
#ytaf-root #ytaf-panel.ytaf-open .ytaf-pin{animation:ytPin .34s cubic-bezier(.22,1,.36,1) both}
@keyframes ytPin{from{opacity:0;transform:translateY(10px)}}
#ytaf-root .ytaf-head{display:flex;align-items:center;gap:8px;padding:18px 18px 10px 22px}
#ytaf-root .ytaf-ttl{flex:1;min-width:0;font-size:13px;font-weight:500;letter-spacing:.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.92;text-align:center}
#ytaf-root .ytaf-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:0 22px 14px}
#ytaf-root .ytaf-bar input{flex:1;min-width:110px;height:36px;background:var(--chip);color:var(--txt);border:1px solid var(--hair2);border-radius:999px;padding:0 16px;font-size:12.5px;letter-spacing:.01em;outline:none;transition:border-color .25s,background .25s}
#ytaf-root .ytaf-bar input:focus{border-color:var(--acc);background:transparent}
#ytaf-root .ytaf-bar input::placeholder{color:var(--sub);letter-spacing:.06em}
#ytaf-root .ytaf-selwrap{position:relative;flex:none}
#ytaf-root .ytaf-selwrap::after{content:"";position:absolute;right:12px;top:50%;width:6px;height:6px;margin-top:-4px;transform:rotate(45deg);border-right:1.4px solid var(--sub);border-bottom:1.4px solid var(--sub);pointer-events:none;transition:transform .18s,margin-top .18s,border-color .18s}
#ytaf-root .ytaf-selwrap.dd-open::after{transform:rotate(225deg);margin-top:-2px;border-color:var(--acc)}
#ytaf-root .ytaf-sel{appearance:none;-webkit-appearance:none;height:36px;max-width:140px;padding:0 28px 0 14px;border-radius:999px;border:1px solid var(--hair2);background:var(--chip);color:var(--txt);font-size:12px;font-weight:500;letter-spacing:.02em;cursor:pointer;outline:none;transition:border-color .25s,background .25s}
#ytaf-root button.ytaf-sel{display:flex;align-items:center;overflow:hidden;text-align:left}
#ytaf-root .ytaf-ddlbl{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#ytaf-root .ytaf-sel:hover,#ytaf-root .ytaf-sel:focus-visible,#ytaf-root .ytaf-selwrap.dd-open .ytaf-sel{border-color:var(--acc)}
#ytaf-root .ytaf-ib{width:36px;height:36px;flex:none;border-radius:999px;border:1px solid var(--hair2);background:transparent;color:var(--txt);display:flex;align-items:center;justify-content:center;transition:transform .18s cubic-bezier(.34,1.56,.64,1),border-color .25s,color .25s,background .25s}
#ytaf-root .ytaf-ib svg{width:17px;height:17px}
#ytaf-root .ytaf-ib:hover{border-color:var(--acc);background:var(--chip)}
#ytaf-root .ytaf-ib:active{transform:scale(.9)}
#ytaf-root .ytaf-ib.spin{animation:ytSpn .6s ease}
@keyframes ytSpn{to{transform:rotate(360deg)}}
#ytaf-root .ytaf-sizelbl{font-size:12px;font-weight:700;letter-spacing:.08em;background:linear-gradient(135deg,var(--acc),var(--acc2));-webkit-background-clip:text;background-clip:text;color:transparent}
#ytaf-root .ytaf-tbl{flex:1;min-height:0;overflow-y:auto;padding:0 14px 14px;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;scrollbar-width:thin;scrollbar-color:var(--acc) transparent}
#ytaf-root .ytaf-tbl::-webkit-scrollbar{width:6px}
#ytaf-root .ytaf-tbl::-webkit-scrollbar-track{background:transparent}
#ytaf-root .ytaf-tbl::-webkit-scrollbar-thumb{background:linear-gradient(var(--acc),var(--acc2));border-radius:3px}
#ytaf-root .ytaf-tbl::-webkit-scrollbar-thumb:hover{background:var(--acc2)}
#ytaf-root .ytaf-tbl h3{display:flex;align-items:center;gap:12px;margin:14px 8px 2px;padding:8px 0;font-size:9.5px;font-weight:600;letter-spacing:.22em;text-transform:uppercase;color:var(--sub)}
#ytaf-root .ytaf-tbl h3::after{content:"";flex:1;height:1px;background:var(--hair2)}
#ytaf-root .ytaf-tbl h3 span{opacity:.7;font-weight:500;letter-spacing:.14em}
#ytaf-root .ytaf-tbl .ytaf-sec:first-of-type h3{display:none}
#ytaf-root .ytaf-cur{flex:none;display:flex;align-items:center;gap:12px;margin:0 22px 2px;padding:8px 0 6px;font-size:9.5px;font-weight:600;letter-spacing:.22em;text-transform:uppercase;color:var(--sub)}
#ytaf-root .ytaf-cur::after{content:"";flex:1;height:1px;background:var(--hair2)}
#ytaf-root .ytaf-cur span{opacity:.7;font-weight:500;letter-spacing:.14em}
#ytaf-root .ytaf-cur.ytaf-swap{animation:ytSwap .28s cubic-bezier(.22,1,.36,1) both}
@keyframes ytSwap{from{opacity:0;transform:translateY(5px)}}
#ytaf-root .ytaf-sec + .ytaf-sec{margin-top:8px;padding-top:8px;border-top:1px solid var(--hair2)}
#ytaf-root .ytaf-row{display:grid;grid-template-columns:minmax(0,1fr) auto auto;grid-template-areas:"info src act";align-items:center;gap:10px;padding:12px 10px;min-height:64px;border-radius:16px;border-bottom:1px solid var(--hair2);transition:background .2s}
#ytaf-root .ytaf-row:last-child{border-bottom:0}
#ytaf-root .ytaf-row:hover{background:var(--chip)}
#ytaf-root .ytaf-row.ytaf-anim{animation:ytRow .5s cubic-bezier(.22,1.2,.36,1) both}
@keyframes ytRow{from{opacity:0;transform:translateY(12px)}}
#ytaf-root #ytaf-panel.ytaf-narrow .ytaf-row{grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"info act" "src act"}
#ytaf-root #ytaf-panel.ytaf-narrow .ytaf-sel{max-width:120px}
#ytaf-root .ytaf-info{grid-area:info;min-width:0}
#ytaf-root .ytaf-q{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}
#ytaf-root .ytaf-num{font-size:21px;font-weight:300;letter-spacing:.01em;font-variant-numeric:tabular-nums;line-height:1.1}
#ytaf-root .ytaf-badge{font-size:9px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;padding:3px 9px;border-radius:999px;border:1px solid var(--hair);color:var(--acc);max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#ytaf-root .ytaf-meta{font-size:9.5px;font-weight:500;letter-spacing:.14em;text-transform:uppercase;color:var(--sub);margin-top:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#ytaf-root .ytaf-srcwrap{grid-area:src}
#ytaf-root .ytaf-src{height:30px;max-width:132px;font-size:11px;padding:0 24px 0 12px;border-radius:999px}
#ytaf-root .ytaf-srcwrap::after{right:10px;width:5px;height:5px;margin-top:-3px;border-right-width:1.2px;border-bottom-width:1.2px}
#ytaf-root .ytaf-srcwrap.dd-open::after{margin-top:-1px}
#ytaf-root .ytaf-act{grid-area:act;display:flex;gap:6px}
#ytaf-root .ytaf-act .ytaf-ib{width:32px;height:32px;color:var(--acc);border-color:var(--hair2)}
#ytaf-root .ytaf-act .ytaf-ib svg{width:15px;height:15px}
#ytaf-root .ytaf-act .ytaf-ib:hover{color:var(--acc2);border-color:var(--acc)}
#ytaf-root .ytaf-empty{padding:48px 0;text-align:center;color:var(--sub);font-size:11px;letter-spacing:.18em;text-transform:uppercase}
#ytaf-root #ytaf-scrim{position:absolute;inset:0;z-index:1050;pointer-events:none}
#ytaf-root #ytaf-scrim.open{pointer-events:auto}
#ytaf-root #ytaf-dd{position:absolute;z-index:1150;min-width:132px;max-width:280px;max-height:min(300px,calc(100vh - 24px));overflow-y:auto;overscroll-behavior:contain;padding:6px;border-radius:16px;background:var(--popTint);border:1px solid var(--hair2);box-shadow:0 18px 50px rgba(0,0,0,.45),inset 0 1px 0 var(--edgeHi);backdrop-filter:blur(20px) saturate(1.4);-webkit-backdrop-filter:blur(20px) saturate(1.4);scrollbar-width:thin;scrollbar-color:var(--acc) transparent;opacity:0;visibility:hidden;transform:translateY(-4px) scale(.97);transform-origin:top left;transition:opacity .16s,transform .18s cubic-bezier(.22,1.2,.36,1),visibility .16s;pointer-events:none;outline:none}
#ytaf-root #ytaf-dd.up{transform-origin:bottom left;transform:translateY(4px) scale(.97)}
#ytaf-root #ytaf-dd.open{opacity:1;visibility:visible;transform:none;pointer-events:auto}
#ytaf-root #ytaf-dd::-webkit-scrollbar{width:5px}
#ytaf-root #ytaf-dd::-webkit-scrollbar-track{background:transparent}
#ytaf-root #ytaf-dd::-webkit-scrollbar-thumb{background:linear-gradient(var(--acc),var(--acc2));border-radius:3px}
#ytaf-root .ytaf-opt{display:flex;align-items:center;gap:8px;width:100%;padding:8px 10px;border-radius:10px;font-size:12px;font-weight:500;letter-spacing:.02em;color:var(--txt);transition:background .12s,color .12s,box-shadow .12s}
#ytaf-root .ytaf-opt .ytaf-ck2{width:14px;height:14px;flex:none;color:var(--acc);opacity:0;transition:opacity .12s}
#ytaf-root .ytaf-opt .ytaf-ck2 svg{width:12px;height:12px}
#ytaf-root .ytaf-opt[aria-selected="true"]{color:var(--acc2)}
#ytaf-root .ytaf-opt[aria-selected="true"] .ytaf-ck2{opacity:1}
#ytaf-root .ytaf-opt.act{background:var(--chip);box-shadow:inset 0 0 0 1px var(--hair)}
#ytaf-root .ytaf-opt:disabled{color:var(--sub);opacity:.55;cursor:default}
#ytaf-root .ytaf-opt:disabled.act{background:none;box-shadow:none}
#ytaf-root .ytaf-optlbl{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#ytaf-root .ytaf-mark{margin-left:auto;padding-left:10px;font-size:10px;color:var(--sub);flex:none}
#ytaf-root #ytaf-pop{position:absolute;z-index:1100;left:50%;top:50%;width:min(300px,calc(100vw - 40px));pointer-events:none;opacity:0;visibility:hidden;transform:translate(-50%,-46%) scale(.96);transition:opacity .22s,transform .25s cubic-bezier(.22,1.2,.36,1),visibility .22s}
#ytaf-root #ytaf-pop.open{opacity:1;visibility:visible;transform:translate(-50%,-50%) scale(1);pointer-events:auto}
#ytaf-root #ytaf-toast{position:absolute;left:50%;bottom:84px;transform:translateX(-50%) translateY(16px);z-index:1200;padding:10px 18px;border-radius:999px;font-size:12px;font-weight:500;letter-spacing:.03em;background:var(--popTint);border:1px solid var(--hair2);box-shadow:inset 0 1px 0 var(--edgeHi);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);opacity:0;pointer-events:none;transition:opacity .35s,transform .45s cubic-bezier(.22,1.4,.36,1);max-width:88vw;text-align:center}
#ytaf-root #ytaf-toast.show{opacity:1;transform:translateX(-50%) translateY(0)}
#ytaf-root #ytaf-toast.err{color:#ff8f8f}
#ytaf-root #ytaf-toast.load{display:flex;align-items:center;gap:9px}
#ytaf-root .ytaf-ldspin{width:14px;height:14px;flex:none;border-radius:50%;border:2px solid var(--hair);border-top-color:var(--acc);animation:ytLd .7s linear infinite}
@keyframes ytLd{to{transform:rotate(360deg)}}
#ytaf-root .ytaf-ib.ytaf-busy{opacity:.45;pointer-events:none}
#ytaf-root #ytaf-fx{position:absolute;inset:0;width:100%;height:100%;z-index:1300;pointer-events:none}
#ytaf-root.ytaf-light .ytaf-glass{backdrop-filter:blur(22px) saturate(1.15);-webkit-backdrop-filter:blur(22px) saturate(1.15)}
#ytaf-root.ytaf-light .ytaf-num{font-weight:400}
#ytaf-root.ytaf-light .ytaf-tbl h3 span,#ytaf-root.ytaf-light .ytaf-cur span{opacity:.9}
#ytaf-root.ytaf-light #ytaf-tog b{background-image:linear-gradient(135deg,var(--acc) 35%,var(--acc2))}
#ytaf-root.ytaf-light .ytaf-sizelbl{background:none;-webkit-background-clip:initial;background-clip:initial;color:inherit}
#ytaf-root.ytaf-light .ytaf-opt[aria-selected="true"]{color:var(--acc);font-weight:600}
#ytaf-root.ytaf-light .ytaf-act .ytaf-ib:hover{color:#6e4a1c}
#ytaf-root.ytaf-light #ytaf-toast.err{color:#b3261e}

/* ===== download manager & tabs ===== */
#ytaf-root .ytaf-tabs{position:relative;flex:none;display:flex;background:var(--chip);border:1px solid var(--hair2);border-radius:999px;padding:3px}
#ytaf-root .ytaf-tabpill{position:absolute;top:3px;bottom:3px;left:3px;width:calc(50% - 3px);border-radius:999px;background:linear-gradient(135deg,var(--acc),var(--acc2));box-shadow:0 2px 10px rgba(0,0,0,.28);transition:transform .34s cubic-bezier(.3,1.25,.4,1)}
#ytaf-root #ytaf-panel[data-view="dl"] .ytaf-tabpill{transform:translateX(100%)}
#ytaf-root .ytaf-tab{position:relative;z-index:1;flex:1;min-width:84px;height:30px;padding:0 12px;display:flex;align-items:center;justify-content:center;gap:6px;border-radius:999px;font-size:10.5px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--sub);transition:color .25s}
#ytaf-root .ytaf-tab.on{color:var(--onAcc)}
#ytaf-root .ytaf-tabb{font-size:9px;font-weight:700;line-height:1;padding:2.5px 6px;border-radius:999px;background:color-mix(in srgb,currentColor 16%,transparent);font-variant-numeric:tabular-nums}
#ytaf-root .ytaf-tabb.pulse{animation:ytPulse .5s cubic-bezier(.34,1.56,.64,1)}
@keyframes ytPulse{40%{transform:scale(1.35)}}
#ytaf-root .ytaf-views{position:relative;flex:1;min-height:0;overflow:hidden}
#ytaf-root .ytaf-view{position:absolute;inset:0;display:flex;flex-direction:column;min-height:0}
#ytaf-root .ytaf-vlist{transform:none;opacity:1;visibility:visible;transition:transform .42s cubic-bezier(.22,1,.36,1),opacity .3s ease,visibility 0s}
#ytaf-root .ytaf-vdl{transform:translateX(102%);opacity:0;visibility:hidden;pointer-events:none;transition:transform .42s cubic-bezier(.22,1,.36,1),opacity .3s ease,visibility 0s .42s}
#ytaf-root #ytaf-panel[data-view="dl"] .ytaf-vlist{transform:translateX(-26%);opacity:0;visibility:hidden;pointer-events:none;transition:transform .42s cubic-bezier(.22,1,.36,1),opacity .3s ease,visibility 0s .42s}
#ytaf-root #ytaf-panel[data-view="dl"] .ytaf-vdl{transform:none;opacity:1;visibility:visible;pointer-events:auto;transition:transform .42s cubic-bezier(.22,1,.36,1),opacity .3s ease,visibility 0s}
#ytaf-root #ytaf-panel.ytaf-narrow .ytaf-ttl{display:none}
#ytaf-root #ytaf-panel.ytaf-narrow .ytaf-tabs{margin-right:auto}
#ytaf-root .ytaf-dlsum{flex:1;min-width:0;font-size:10px;font-weight:600;letter-spacing:.13em;text-transform:uppercase;color:var(--sub);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#ytaf-root .ytaf-dllist{padding:0 16px 16px}
#ytaf-root .ytaf-dlrow{padding:12px 10px 13px;border-bottom:1px solid var(--hair2);border-radius:14px;transition:background .2s,opacity .24s,transform .24s}
#ytaf-root .ytaf-dlrow:hover{background:var(--chip)}
#ytaf-root .ytaf-dlrow:last-child{border-bottom:0}
#ytaf-root .ytaf-dlrow.ytaf-anim{animation:ytRow .5s cubic-bezier(.22,1.2,.36,1) both}
#ytaf-root .ytaf-dlrow.out{opacity:0;transform:translateX(26px)}
#ytaf-root .ytaf-dlrow.flash{animation:ytFlash 1.1s ease}
@keyframes ytFlash{0%,55%{background:color-mix(in srgb,var(--acc) 14%,transparent)}}
#ytaf-root .ytaf-dltop{display:flex;align-items:center;gap:10px}
#ytaf-root .ytaf-dlinfo{flex:1;min-width:0}
#ytaf-root .ytaf-dlname{font-size:12.5px;font-weight:500;letter-spacing:.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#ytaf-root .ytaf-dlmeta{font-size:9px;font-weight:500;letter-spacing:.13em;text-transform:uppercase;color:var(--sub);margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#ytaf-root .ytaf-dltrack{position:relative;height:6px;margin-top:10px;border-radius:999px;background:var(--chip);overflow:hidden}
#ytaf-root .ytaf-dlfill{position:absolute;top:0;bottom:0;left:0;width:0%;border-radius:999px;background:linear-gradient(90deg,var(--acc),var(--acc2));box-shadow:0 0 10px color-mix(in srgb,var(--acc) 55%,transparent);transition:width .35s ease}
#ytaf-root .ytaf-dlrow[data-state="downloading"] .ytaf-dlfill::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.5) 50%,transparent 70%);animation:ytShim 1.6s linear infinite}
@keyframes ytShim{from{transform:translateX(-100%)}to{transform:translateX(100%)}}
#ytaf-root .ytaf-dlrow[data-state="paused"] .ytaf-dlfill{opacity:.5;box-shadow:none}
#ytaf-root .ytaf-dlrow[data-state="error"] .ytaf-dlfill{background:#ff8f8f;box-shadow:none}
#ytaf-root .ytaf-dlfill.indet{width:100%!important;opacity:.35;animation:ytIndet 1.4s ease-in-out infinite}
@keyframes ytIndet{50%{opacity:.15}}
#ytaf-root .ytaf-dlstats{display:flex;align-items:center;gap:10px;margin-top:7px;font-size:10px;color:var(--sub);letter-spacing:.05em;font-variant-numeric:tabular-nums}
#ytaf-root .ytaf-dlpct{font-size:11px;font-weight:700;color:var(--txt);min-width:34px}
#ytaf-root .ytaf-dlstat{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#ytaf-root .ytaf-dlstate{flex:none;display:flex;align-items:center;gap:5px;font-size:9px;font-weight:600;letter-spacing:.14em;text-transform:uppercase}
#ytaf-root .ytaf-dlstate::before{content:"";width:5px;height:5px;border-radius:50%;background:currentColor}
#ytaf-root .ytaf-dlrow[data-state="downloading"] .ytaf-dlstate{color:var(--acc)}
#ytaf-root .ytaf-dlrow[data-state="downloading"] .ytaf-dlstate::before{animation:ytBlink 1s ease-in-out infinite}
@keyframes ytBlink{50%{opacity:.25}}
#ytaf-root .ytaf-dlrow[data-state="done"] .ytaf-dlstate{color:var(--acc2)}
#ytaf-root .ytaf-dlrow[data-state="error"] .ytaf-dlstate{color:#ff8f8f}
#ytaf-root .ytaf-ib.ytaf-danger:hover{border-color:#ff8f8f;color:#ff8f8f}
#ytaf-root .ytaf-dlempty{padding:52px 16px;text-align:center;color:var(--sub)}
#ytaf-root .ytaf-dlempty svg{width:38px;height:38px;margin:0 auto 12px;opacity:.5}
#ytaf-root .ytaf-dlempty div{font-size:10.5px;letter-spacing:.16em;text-transform:uppercase;font-weight:600}
#ytaf-root .ytaf-dlempty p{margin-top:6px;font-size:10px;letter-spacing:.04em;opacity:.8}
#ytaf-root.ytaf-light .ytaf-dlrow[data-state="error"] .ytaf-dlstate{color:#b3261e}
#ytaf-root.ytaf-light .ytaf-dlrow[data-state="error"] .ytaf-dlfill{background:#b3261e}
#ytaf-root.ytaf-light .ytaf-ib.ytaf-danger:hover{border-color:#b3261e;color:#b3261e}
#ytaf-root #ytaf-panel:not(.ytaf-open) .ytaf-view{visibility:hidden!important;opacity:0!important;pointer-events:none!important}
#ytaf-root .ytaf-openframe{width:32px;height:32px;flex:none;border:0;background:transparent;display:block}
@media (max-width:560px){#ytaf-root #ytaf-panel{left:16px;right:16px;width:auto;bottom:84px}#ytaf-root #ytaf-tog{right:16px;bottom:16px}}
@media (prefers-reduced-motion:reduce){#ytaf-root *{animation:none!important;transition:none!important}}

/* ===== UI ikon: tab, ukuran, judul, filter/sort, opsi ===== */
#ytaf-root .ytaf-tabs{flex:none}
#ytaf-root .ytaf-tab{flex:none;width:36px;min-width:0;height:30px;padding:0;border-radius:50%}
#ytaf-root .ytaf-tab svg{width:16px;height:16px;transition:transform .18s cubic-bezier(.34,1.56,.64,1)}
#ytaf-root .ytaf-tab:active svg{transform:scale(.85)}
#ytaf-root .ytaf-tab:not(.on):hover{color:var(--txt)}
#ytaf-root .ytaf-tabpill{top:3px;bottom:3px;left:6px;right:42px;width:auto;border-radius:999px;transform:none;transform-origin:50% 50%;
  transition:left .4s cubic-bezier(.3,1.35,.35,1) 0s,right .4s cubic-bezier(.3,1.35,.35,1) .1s;
  animation:ytJellyL .5s cubic-bezier(.34,1.2,.4,1)}
#ytaf-root #ytaf-panel[data-view="dl"] .ytaf-tabpill{left:42px;right:6px;transform:none;
  transition:right .4s cubic-bezier(.3,1.35,.35,1) 0s,left .4s cubic-bezier(.3,1.35,.35,1) .1s;
  animation:ytJellyR .5s cubic-bezier(.34,1.2,.4,1)}
@keyframes ytJellyL{0%{transform:scaleY(1)}30%{transform:scaleY(.86)}65%{transform:scaleY(1.06)}100%{transform:scaleY(1)}}
@keyframes ytJellyR{0%{transform:scaleY(1)}30%{transform:scaleY(.86)}65%{transform:scaleY(1.06)}100%{transform:scaleY(1)}}
#ytaf-root .ytaf-tabb{position:absolute;top:-4px;right:-4px;z-index:2;display:flex;align-items:center;justify-content:center;
  min-width:14px;height:14px;padding:0 4px;font-size:8.5px;line-height:1;border-radius:999px;
  background:linear-gradient(135deg,var(--acc),var(--acc2));color:var(--onAcc);box-shadow:0 2px 8px rgba(0,0,0,.35)}
#ytaf-root .ytaf-tab.on .ytaf-tabb{background:var(--onAcc);color:var(--acc2);box-shadow:none}
#ytaf-root .ytaf-sizelbl{display:flex;align-items:center;justify-content:center;background:none;-webkit-background-clip:initial;background-clip:initial;color:inherit}
#ytaf-root .ytaf-sizelbl svg{width:17px;height:17px;animation:ytSzPop .28s cubic-bezier(.34,1.56,.64,1)}
@keyframes ytSzPop{from{transform:scale(.6);opacity:.4}}
#ytaf-root #ytaf-panel.ytaf-narrow .ytaf-tabs{margin-right:0}
#ytaf-root #ytaf-panel.ytaf-narrow .ytaf-ttl,
#ytaf-root #ytaf-panel[data-size="s"] .ytaf-ttl{display:block!important;flex:1 1 auto;min-width:0;font-size:12px;opacity:.92}
#ytaf-root #ytaf-panel[data-size="s"] .ytaf-head{padding:14px 14px 8px 16px;gap:6px}
#ytaf-root #ytaf-panel[data-size="s"] .ytaf-bar{padding:0 16px 12px;gap:6px}
#ytaf-root .ytaf-srcwrap{justify-self:start;width:fit-content;max-width:100%}
#ytaf-root .ytaf-selico .ytaf-sel{width:36px;max-width:none;padding:0;justify-content:center;background:transparent;
  transition:transform .18s cubic-bezier(.34,1.56,.64,1),border-color .25s,background .25s}
#ytaf-root .ytaf-selico .ytaf-sel svg{width:17px;height:17px}
#ytaf-root .ytaf-selico::after{display:none}
#ytaf-root .ytaf-selico .ytaf-sel:hover,#ytaf-root .ytaf-selico .ytaf-sel:focus-visible{border-color:var(--acc);background:var(--chip)}
#ytaf-root .ytaf-selico .ytaf-sel:active{transform:scale(.9)}
#ytaf-root .ytaf-selico.dd-open .ytaf-sel{border-color:var(--acc);background:var(--chip)}
#ytaf-root .ytaf-optico{flex:none;width:16px;height:16px;display:flex;align-items:center;justify-content:center;color:var(--sub);transition:color .15s}
#ytaf-root .ytaf-optico svg{width:15px;height:15px}
#ytaf-root .ytaf-opt.sel,#ytaf-root .ytaf-opt.sel .ytaf-optico{color:var(--acc)}
#ytaf-root .ytaf-opt.sel .ytaf-optlbl{font-weight:600}
#ytaf-root .ytaf-opt.act .ytaf-optico{color:var(--txt)}
#ytaf-root .ytaf-opt.sel.act .ytaf-optico{color:var(--acc)}

/* ===== fullscreen: seluruh UI ekstensi disembunyikan ===== */
#ytaf-root.ytaf-fs{display:none!important}

/* ===== dock & drag ===== */
#ytaf-root #ytaf-panel{width:var(--pw,644px);max-width:calc(100vw - 32px)}
#ytaf-root #ytaf-tog{touch-action:none}
#ytaf-root .ytaf-head,#ytaf-root .ytaf-bar,#ytaf-root .ytaf-cur{touch-action:none}
#ytaf-root .ytaf-head,#ytaf-root .ytaf-cur,#ytaf-root .ytaf-ttl{cursor:grab}
#ytaf-root.ytaf-dragging{user-select:none;-webkit-user-select:none}
#ytaf-root.ytaf-dragging *{cursor:grabbing!important}
#ytaf-root #ytaf-tog.ytaf-glide{transition:left .5s cubic-bezier(.22,1,.36,1),top .5s cubic-bezier(.22,1,.36,1),transform .18s cubic-bezier(.34,1.56,.64,1),border-color .25s}
#ytaf-root #ytaf-panel.ytaf-glide{transition:left .5s cubic-bezier(.22,1,.36,1),top .5s cubic-bezier(.22,1,.36,1),width .3s cubic-bezier(.22,1,.36,1),height .3s cubic-bezier(.22,1,.36,1)}
#ytaf-root #ytaf-tog.ytaf-drag{transform:scale(1.07);border-color:var(--acc);box-shadow:var(--popShadow);z-index:1006}
#ytaf-root #ytaf-panel.ytaf-drag{border-color:var(--hair);box-shadow:var(--popShadow)}
#ytaf-root #ytaf-guides{position:absolute;inset:0;z-index:1004;pointer-events:none}
#ytaf-root .ytaf-guide{position:absolute;width:96px;height:66px;border-radius:20px;border:1.5px dashed var(--hair);background:var(--chip);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;color:var(--sub);opacity:0;transform:scale(.86);transition:opacity .22s ease,transform .28s cubic-bezier(.34,1.56,.64,1),border-color .2s,background .2s,color .2s,box-shadow .2s}
#ytaf-root .ytaf-guide svg{width:17px;height:17px}
#ytaf-root .ytaf-guide span{font-size:8px;font-weight:600;letter-spacing:.14em;text-transform:uppercase}
#ytaf-root .ytaf-guide[data-zone="tl"]{left:16px;top:16px}
#ytaf-root .ytaf-guide[data-zone="tr"]{right:16px;top:16px}
#ytaf-root .ytaf-guide[data-zone="bl"]{left:16px;bottom:16px}
#ytaf-root .ytaf-guide[data-zone="br"]{right:16px;bottom:16px}
#ytaf-root .ytaf-guide.ytaf-gc{left:50%;top:50%;width:112px;height:74px;transform:translate(-50%,-50%) scale(.86)}
#ytaf-root.ytaf-guides-on .ytaf-guide{opacity:1;transform:scale(1)}
#ytaf-root.ytaf-guides-on .ytaf-guide.ytaf-gc{transform:translate(-50%,-50%) scale(1)}
#ytaf-root.ytaf-guides-on .ytaf-guide[data-zone="tr"]{transition-delay:.03s}
#ytaf-root.ytaf-guides-on .ytaf-guide[data-zone="bl"]{transition-delay:.06s}
#ytaf-root.ytaf-guides-on .ytaf-guide[data-zone="br"]{transition-delay:.09s}
#ytaf-root.ytaf-guides-on .ytaf-guide.ytaf-gc{transition-delay:.12s}
#ytaf-root .ytaf-guide.on{border-style:solid;border-color:var(--acc);color:var(--acc);background:color-mix(in srgb,var(--acc) 12%,var(--chip));box-shadow:0 0 18px color-mix(in srgb,var(--acc) 45%,transparent),inset 0 1px 0 var(--edgeHi)}
#ytaf-root[data-dragkind="tog"] .ytaf-guide.ytaf-gc{display:none}

/* ===== seleksi teks (blok) ===== */
#ytaf-root ::selection{background:var(--acc);color:var(--onAcc);text-shadow:none}
#ytaf-root ::-moz-selection{background:var(--acc);color:var(--onAcc);text-shadow:none}
#ytaf-root input::selection,#ytaf-root textarea::selection{background:var(--acc);color:var(--onAcc)}
`;

  // ---------- DOM ----------
  let tog, panel, tbl, ttl, pop, scrim, toast, fxCv, glassCv, sizeLbl, dd, cur;
  function build() {
    if (root) return;
    root = document.createElement("div");
    root.id = "ytaf-root";
    const style = document.createElement("style");
    style.textContent = CSS;
    root.appendChild(style);
    root.insertAdjacentHTML("beforeend",
      '<canvas id="ytaf-glass"></canvas><canvas id="ytaf-fx"></canvas>' +
      '<button id="ytaf-tog" class="ytaf-glass" title="Buka panel format"></button>' +
      '<section id="ytaf-panel" class="ytaf-glass" data-view="list"><div class="ytaf-pin">' +
        '<header class="ytaf-head">' +
          '<div class="ytaf-tabs" role="tablist">' +
            '<span class="ytaf-tabpill"></span>' +
            '<button class="ytaf-tab on" data-act="view" data-view="list" role="tab" aria-selected="true" title="Daftar format" aria-label="Daftar format">' + I_TAB_FMT + '</button>' +
            '<button class="ytaf-tab" data-act="view" data-view="dl" role="tab" aria-selected="false" title="Manajer unduhan" aria-label="Manajer unduhan">' + I_DL + '<span class="ytaf-tabb" hidden>0</span></button>' +
          '</div>' +
          '<div class="ytaf-ttl"></div>' +
          '<button class="ytaf-ib" data-act="size" title="Ukuran panel"><span class="ytaf-sizelbl">' + sizeIco(sizeMode) + '</span></button>' +
          '<button class="ytaf-ib" data-act="close" title="Tutup">' + I_CLOSE + '</button></header>' +
        '<div class="ytaf-views">' +
          '<div class="ytaf-view ytaf-vlist">' +
            '<div class="ytaf-bar"><input type="search" id="ytaf-q" placeholder="Cari…">' +
              '<span class="ytaf-selwrap ytaf-selico"><button type="button" id="ytaf-fk" class="ytaf-sel ytaf-ddbtn" data-act="dd" data-dd="fk" title="Jenis format" aria-haspopup="listbox" aria-expanded="false">' + I_FILTER + '</button></span>' +
              '<span class="ytaf-selwrap ytaf-selico"><button type="button" id="ytaf-sk" class="ytaf-sel ytaf-ddbtn" data-act="dd" data-dd="sk" title="Urutkan" aria-haspopup="listbox" aria-expanded="false">' + I_SORT + '</button></span>' +
              '<button class="ytaf-ib" data-act="refresh" title="Refresh">' + I_REFRESH + '</button>' +
              '<button class="ytaf-ib" data-act="theme" title="Tema">' + I_THEME + '</button>' +
              '<button class="ytaf-ib" data-act="lang" title="Bahasa" aria-haspopup="dialog" aria-expanded="false">' + I_LANG + '</button>' +
'<button class="ytaf-ib" data-act="settings" title="Pengaturan unduhan" aria-haspopup="dialog" aria-expanded="false">' + I_GEAR + '</button></div>' +
            '<h3 class="ytaf-cur" id="ytaf-cur" hidden></h3><div class="ytaf-tbl"></div>' +
          '</div>' +
          '<div class="ytaf-view ytaf-vdl">' +
            '<div class="ytaf-bar ytaf-dlbar"><div class="ytaf-dlsum">Tidak ada unduhan</div>' +
              '<button class="ytaf-ib" data-act="dlclear" title="Bersihkan yang selesai/gagal">' + I_TRASH + '</button>' +
              '<button class="ytaf-ib" data-act="settings" title="Pengaturan unduhan">' + I_GEAR + '</button></div>' +
            '<div class="ytaf-tbl ytaf-dllist"></div>' +
          '</div>' +
        '</div>' +
      '</div></section>' +
      '<div id="ytaf-scrim"></div><div id="ytaf-pop" class="ytaf-picker"></div><div id="ytaf-dd" role="listbox" tabindex="-1" aria-label="Pilihan"></div><div id="ytaf-toast"></div>');
    document.documentElement.appendChild(root);
    tog = root.querySelector("#ytaf-tog"); panel = root.querySelector("#ytaf-panel");
    tbl = root.querySelector(".ytaf-vlist .ytaf-tbl"); ttl = root.querySelector(".ytaf-ttl");
    cur = root.querySelector("#ytaf-cur");
    dllist = root.querySelector(".ytaf-dllist"); dlsum = root.querySelector(".ytaf-dlsum");
    tabb = root.querySelector(".ytaf-tabb");
    pop = root.querySelector("#ytaf-pop"); scrim = root.querySelector("#ytaf-scrim");
    toast = root.querySelector("#ytaf-toast"); fxCv = root.querySelector("#ytaf-fx");
    glassCv = root.querySelector("#ytaf-glass"); dd = root.querySelector("#ytaf-dd");
    sizeLbl = root.querySelector(".ytaf-sizelbl");
    const syncSize = () => {
      const t = (sizeLbl.textContent || "").trim().toLowerCase();
      const m = /^[sml]$/.test(t) ? t : sizeMode;
      if (!sizeLbl.querySelector("svg")) sizeLbl.innerHTML = sizeIco(m);
      panel.dataset.size = m;
      const sb = root.querySelector('[data-act="size"]');
      if (sb) sb.title = "Ukuran panel: " + m.toUpperCase();
    };
    syncSize();
    new MutationObserver(syncSize).observe(sizeLbl, { childList: true, characterData: true, subtree: true });
    root.querySelector("#ytaf-q").value = q;
    setDDLbl(root.querySelector("#ytaf-fk"), KIND_OPTS.find(o => o[0] === kindFilter)[1]);
    setDDLbl(root.querySelector("#ytaf-sk"), SORT_OPTS.find(o => o[0] === sortBy)[1]);
    applyCssVars(THEMES[themeName]);
    applySize(); renderPop(); initGlass();
    tog.addEventListener("click", () => isOpen ? closePanel() : openPanel());
    scrim.addEventListener("click", closePop);
    root.addEventListener("click", onClick);
    root.addEventListener("input", ev => {
      if (ev.target.id === "ytaf-q") {
        q = ev.target.value;
        try { localStorage.setItem("yt-af-q", q); } catch (e) {}
        renderList(true);
      }
    });
    tbl.addEventListener("scroll", onTblScroll, { passive: true });
    root.addEventListener("keydown", onRootKey);
    dd.addEventListener("keydown", onDDKey);
    dd.addEventListener("pointermove", onDDHover);
    window.addEventListener("keydown", e => { if (e.key === "Escape") { if (DD.open) closeDD(); else if (popOpen) closePop(); else if (isOpen) closePanel(); } });
    window.addEventListener("pointermove", onMove, { capture: true, passive: true });
    window.addEventListener("pointerdown", onDown, { capture: true, passive: true });
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    const rs = debounce(onResize, 120);
    window.addEventListener("resize", rs, { passive: true });
    if (window.visualViewport) visualViewport.addEventListener("resize", rs, { passive: true });
    document.addEventListener("fullscreenchange", onFullscreen);
    window.addEventListener("yt-navigate-finish", () => { closeDD(false); lastSig = ""; });
    initDLBridge();
    new ResizeObserver(() => { panel.classList.toggle("ytaf-narrow", panel.clientWidth < 540); if (popOpen) placePop(); }).observe(panel);
  }

  function toastMsg(msg, err) {
    toast.textContent = msg;
    toast.className = (err ? "err " : "") + "show";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 3200);
  }
  // ---------- toast loading (jumlah link yang masih diproses) ----------
  let pending = 0;
  const inflight = new Set();
  function pendRender() {
    clearTimeout(toastTimer);
    toast.className = "show load";
    toast.innerHTML = '<span class="ytaf-ldspin"></span><span>Memproses ' + pending + ' link…</span>';
  }
  function pendStart() { pending++; pendRender(); }
  function pendEnd(msg, err) {
    pending = Math.max(0, pending - 1);
    if (pending > 0) pendRender(); else toastMsg(msg, err);
  }
  // ---------- edge gloss engine (WebGL di atas blur CSS) ----------
  const G = { ok: false, gl: null, uni: {}, rects: [], mouse: [0, 0], press: 0 };
  const VS = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";
  const FS = `
precision highp float;
uniform vec2 uRes;uniform float uDpr,uTime,uPress;uniform vec2 uMouse;
uniform vec3 uAcc,uAcc2;uniform int uN;uniform vec4 uRect[3];uniform vec4 uPr[3];
float sdBox(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,vec2(0.)))+min(max(q.x,q.y),0.)-r;}
void main(){
 vec2 p=gl_FragCoord.xy/uDpr;p.y=uRes.y-p.y;
 vec4 acc=vec4(0.);
 for(int i=0;i<3;i++){
  if(i>=uN)break;
  vec4 r=uRect[i];vec4 pr=uPr[i];
  vec2 c=r.xy+r.zw*.5;vec2 hs=r.zw*.5;vec2 lp=p-c;
  float d=sdBox(lp,hs,pr.x);
  if(d>2.)continue;
  float inside=1.-smoothstep(-1.,1.,d);
  float band=pr.y*(1.+uPress*.6);
  float edge=(1.-smoothstep(0.,band,-d))*inside;
  vec2 e=vec2(1.5,0.);
  vec2 n=vec2(sdBox(lp+e.xy,hs,pr.x)-sdBox(lp-e.xy,hs,pr.x),sdBox(lp+e.yx,hs,pr.x)-sdBox(lp-e.yx,hs,pr.x));
  n=length(n)>1e-4?normalize(n):vec2(0.,-1.);
  vec2 L=normalize(vec2(cos(uTime*.25),sin(uTime*.25)));
  vec2 Lm=normalize(uMouse-p+vec2(.001));
  float spec=pow(max(dot(n,L),0.),6.)*.5+pow(max(dot(n,Lm),0.),10.)*.35;
  spec*=1.+uPress*1.2;
  float rim=edge*edge;
  float wob=.75+.25*sin(p.x*.02+uTime*.6)*cos(p.y*.017-uTime*.4);
  vec3 gloss=mix(uAcc,uAcc2,.35+.35*sin(uTime*.2));
  vec3 col=gloss*spec*rim*1.15+gloss*rim*.12*wob+vec3(1.)*rim*.07;
  float top=inside*smoothstep(2.,0.,abs(lp.y+hs.y-1.5))*.12;
  col+=vec3(1.)*top;
  float a=clamp(rim*(.16+.84*spec)*wob+top,0.,1.)*pr.z;
  acc=vec4(col*a,a)+acc*(1.-a);
 }
 gl_FragColor=acc;
}`;
  function initGlass() {
    try {
      const gl = glassCv.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false }) || glassCv.getContext("experimental-webgl", { alpha: true, premultipliedAlpha: true });
      if (!gl) return;
      const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
      const pr = gl.createProgram();
      gl.attachShader(pr, mk(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
      gl.useProgram(pr);
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(pr, "a"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      ["uRes", "uDpr", "uTime", "uPress", "uMouse", "uAcc", "uAcc2", "uN", "uRect", "uPr"].forEach(n => G.uni[n] = gl.getUniformLocation(pr, n));
      G.gl = gl; G.ok = true;
    } catch (e) { G.ok = false; }
  }
  function drawGlass(t) {
    if (!G.ok) return;
    const gl = G.gl, dpr = Math.min(1.75, devicePixelRatio || 1);
    const vr = glassCv.getBoundingClientRect();
    const vw = vr.width || 1, vh = vr.height || 1;
    const W = Math.max(2, Math.round(vw * dpr)), H = Math.max(2, Math.round(vh * dpr));
    if (glassCv.width !== W || glassCv.height !== H) { glassCv.width = W; glassCv.height = H; }
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    G.rects.length = 0;
    if (tog.style.visibility === "visible") { const r = tog.getBoundingClientRect(); G.rects.push([r.left - vr.left, r.top - vr.top, r.width, r.height, 25, 12, 1]); }
    if (panel.style.visibility === "visible") { const r = panel.getBoundingClientRect(); G.rects.push([r.left - vr.left, r.top - vr.top, r.width, r.height, 26, Math.min(r.width, r.height) * .16, 1]); }
    if (DD.open) { const r = dd.getBoundingClientRect(); G.rects.push([r.left - vr.left, r.top - vr.top, r.width, r.height, 16, 10, 1]); }
    if (!G.rects.length) return;
    const th = THEMES[themeName];
    const rect = new Float32Array(12), pr = new Float32Array(12);
    G.rects.forEach((r, i) => { rect.set(r.slice(0, 4), i * 4); pr.set([r[4], r[5], r[6], 0], i * 4); });
    gl.uniform2f(G.uni.uRes, vw, vh);
    gl.uniform1f(G.uni.uDpr, dpr); gl.uniform1f(G.uni.uTime, RM ? 0 : t); gl.uniform1f(G.uni.uPress, G.press);
    gl.uniform2f(G.uni.uMouse, G.mouse[0] - vr.left, G.mouse[1] - vr.top);
    const ac = hex(th.acc), ac2 = hex(th.acc2);
    gl.uniform3f(G.uni.uAcc, ac[0], ac[1], ac[2]);
    gl.uniform3f(G.uni.uAcc2, ac2[0], ac2[1], ac2[2]);
    gl.uniform1i(G.uni.uN, G.rects.length);
    gl.uniform4fv(G.uni.uRect, rect); gl.uniform4fv(G.uni.uPr, pr);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // ---------- dropdown custom ----------
  const DD = { open: false, btn: null, kind: "", key: "", items: [], act: -1, raf: 0 };
  function setDDLbl(btn, text) {
    if (!btn) return;
    const l = btn.querySelector(".ytaf-ddlbl");
    if (l) { l.textContent = text; return; }
    btn.title = (btn.dataset.dd === "fk" ? "Jenis format: " : btn.dataset.dd === "sk" ? "Urutkan: " : "") + text;
  }
  function ddSetAct(i, scroll) {
    DD.act = i;
    for (let k = 0; k < dd.children.length; k++) dd.children[k].classList.toggle("act", k === i);
    dd.setAttribute("aria-activedescendant", "ytaf-opt-" + i);
    if (scroll) { const el = dd.children[i]; if (el) el.scrollIntoView({ block: "nearest" }); }
  }
  function placeDD() {
    if (!DD.btn) return;
    const r = DD.btn.getBoundingClientRect();
    const vr = root.getBoundingClientRect();
    dd.style.minWidth = Math.max(132, r.width) + "px";
    dd.style.maxWidth = Math.min(280, vr.width - 16) + "px";
    const w = dd.offsetWidth, h = dd.offsetHeight;
    const left = Math.min(Math.max(r.left, vr.left + 8), vr.right - w - 8);
    const below = vr.bottom - r.bottom - 14, above = r.top - vr.top - 14;
    let up = false, top;
    if (h <= below) top = r.bottom + 6;
    else if (h <= above || above > below) { top = r.top - h - 6; up = true; }
    else top = vr.bottom - h - 8;
    top = Math.min(Math.max(top, vr.top + 8), vr.bottom - h - 8);
    dd.classList.toggle("up", up);
    dd.style.left = (left - vr.left) + "px";
    dd.style.top = (top - vr.top) + "px";
  }
  function openDD(btn) {
    closePop();
    const kind = btn.dataset.dd, key = btn.dataset.key || "";
    let items = [];
    if (kind === "fk") items = KIND_OPTS.map(([value, label]) => ({ value, label, sel: value === kindFilter, icon: KIND_ICO[value], tip: KIND_TIP[value] }));
    else if (kind === "sk") items = SORT_OPTS.map(([value, label]) => ({ value, label, sel: value === sortBy, icon: SORT_ICO[value], tip: SORT_TIP[value] }));
    else if (kind === "sfmt") items = SUBFMT_OPTS.map(([value, label]) => ({ value, label, sel: value === (subSel[key] || subFmt), tip: SUBFMT_TIP[value] }));
    else {
      const f = data && data.formats.find(x => fkey(x) === key);
      if (!f) return;
      const v = variantOf(f);
      items = f.variants.map(x => ({ value: x.client, label: x.client, mark: varMark(x), disabled: !x.url, sel: !!v && x.client === v.client, tip: SRC_TIP(x) }));
    }
    if (!items.length) return;
    DD.open = true; DD.btn = btn; DD.kind = kind; DD.key = key; DD.items = items;
    DD.act = Math.max(0, items.findIndex(i => i.sel));
    dd.innerHTML = items.map((it, i) =>
      `<button type="button" role="option" id="ytaf-opt-${i}" class="ytaf-opt${i === DD.act ? " act" : ""}${it.sel ? " sel" : ""}" data-act="ddopt" data-i="${i}" aria-selected="${it.sel ? "true" : "false"}"${it.disabled ? " disabled" : ""}${it.tip ? ` title="${esc(it.tip)}"` : ""}>` +
      (it.icon ? `<span class="ytaf-optico">${it.icon}</span>` : `<span class="ytaf-ck2">${I_CHECK}</span>`) +
      `<span class="ytaf-optlbl">${esc(it.label)}</span>` +
      (it.mark ? `<span class="ytaf-mark">${esc(it.mark)}</span>` : "") + `</button>`).join("");
    dd.setAttribute("aria-activedescendant", "ytaf-opt-" + DD.act);
    btn.setAttribute("aria-expanded", "true");
    const wrap = btn.closest(".ytaf-selwrap"); if (wrap) wrap.classList.add("dd-open");
    placeDD();
    dd.classList.add("open");
    dd.focus({ preventScroll: true });
    const act = dd.children[DD.act]; if (act) act.scrollIntoView({ block: "nearest" });
  }
  function closeDD(refocus = true) {
    if (!DD.open) return;
    DD.open = false;
    dd.classList.remove("open");
    if (DD.btn) {
      DD.btn.setAttribute("aria-expanded", "false");
      const w = DD.btn.closest(".ytaf-selwrap"); if (w) w.classList.remove("dd-open");
      if (refocus && DD.btn.isConnected) DD.btn.focus({ preventScroll: true });
    }
    DD.btn = null; DD.items = [];
    if (DD.raf) { cancelAnimationFrame(DD.raf); DD.raf = 0; }
  }
  function ddChoose(i) {
    const it = DD.items[i];
    if (!it || it.disabled) return;
    const btn = DD.btn, kind = DD.kind, key = DD.key;
    if (kind === "fk") { kindFilter = it.value; try { localStorage.setItem("yt-af-kind", it.value); } catch (e) {} setDDLbl(btn, it.label); closeDD(); renderList(true); }
    else if (kind === "sk") { sortBy = it.value; try { localStorage.setItem("yt-af-sort", it.value); } catch (e) {} setDDLbl(btn, it.label); closeDD(); renderList(true); }
    else if (kind === "sfmt") { subSel[key] = it.value; subFmt = it.value; try { localStorage.setItem("yt-af-subfmt", it.value); } catch (e) {} setDDLbl(btn, it.label); closeDD(); }
    else { sel[key] = it.value; setDDLbl(btn, it.label + (it.mark ? " " + it.mark : "")); closeDD(); }
  }
  function onRootKey(e) {
    const b = e.target.closest && e.target.closest(".ytaf-ddbtn");
    if (!b) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (!DD.open || DD.btn !== b) openDD(b); }
  }
  function onDDKey(e) {
    const n = DD.items.length;
    if (!n) return;
    const step = d => { let i = DD.act; for (let k = 0; k < n; k++) { i = (i + d + n) % n; if (!DD.items[i].disabled) break; } ddSetAct(i, true); };
    if (e.key === "ArrowDown") { e.preventDefault(); step(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); step(-1); }
    else if (e.key === "Home") { e.preventDefault(); for (let i = 0; i < n; i++) if (!DD.items[i].disabled) { ddSetAct(i, true); break; } }
    else if (e.key === "End") { e.preventDefault(); for (let i = n - 1; i >= 0; i--) if (!DD.items[i].disabled) { ddSetAct(i, true); break; } }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ddChoose(DD.act); }
    else if (e.key === "Tab") { e.preventDefault(); closeDD(); }
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const c = e.key.toLowerCase();
      for (let k = 1; k <= n; k++) { const i = (DD.act + k) % n, it = DD.items[i];
        if (!it.disabled && it.label.toLowerCase().indexOf(c) === 0) { ddSetAct(i, true); break; } }
    }
  }
  function onDDHover(e) {
    const b = e.target.closest(".ytaf-opt");
    if (!b || b.disabled) return;
    const i = +b.dataset.i;
    if (i !== DD.act) ddSetAct(i, false);
  }
  function onScroll() {
    if (!DD.open || DD.raf) return;
    DD.raf = requestAnimationFrame(() => {
      DD.raf = 0;
      if (!DD.open) return;
      if (!DD.btn || !DD.btn.isConnected) return closeDD(false);
      const r = DD.btn.getBoundingClientRect();
      const vr = root.getBoundingClientRect();
      if (r.bottom < vr.top || r.top > vr.bottom || r.right < vr.left || r.left > vr.right) return closeDD(false);
      if (DD.kind === "src") {
        const pr = panel.getBoundingClientRect();
        const cy = r.top + r.height / 2;
        if (cy < pr.top || cy > pr.bottom) return closeDD(false);
      }
      placeDD();
    });
  }

  // ---------- buka/tutup ----------
  function openPanel() {
    if (!data || !data.formats.length) return;
    clearTimeout(closeTimer);
    isOpen = true;
    panel.style.display = ""; 
    panel.style.visibility = "visible";
    panel.classList.remove("ytaf-open"); void panel.offsetWidth; panel.classList.add("ytaf-open");
    applySize();
  }
  function closePanel() {
    isOpen = false; closePop(); closeDD(false);
    panel.style.transition = "transform .19s ease, opacity .19s ease";
    panel.style.transform = "translateY(14px)"; panel.style.opacity = "0";
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => {
      panel.style.visibility = "hidden";
      panel.style.display = "none";
      panel.style.transition = ""; panel.style.transform = ""; panel.style.opacity = "";
      panel.classList.remove("ytaf-open");
    }, 200);
  }
  function showTog() { tog.style.visibility = "visible"; }
  function hideTog() { tog.style.visibility = "hidden"; }

  // ---------- ukuran & resize ----------
  function applySize() {
    const s = SIZES[sizeMode];
    const w = Math.min(s.w, innerWidth - 24);
    const h = Math.max(240, Math.min(s.h, innerHeight - 108));
    panel.style.setProperty("--pw", w + "px");
    panel.style.setProperty("--ph", h + "px");
    sizeLbl.textContent = sizeMode.toUpperCase();
  }
  function cycleSize() {
    closeDD(false);
    sizeMode = SIZE_ORDER[(SIZE_ORDER.indexOf(sizeMode) + 1) % 3];
    try { localStorage.setItem("yt-af-size", sizeMode); } catch (e) {}
    applySize(); if (popOpen) placePop();
    toastMsg("Ukuran panel: " + sizeMode.toUpperCase());
  }
  function onResize() { closeDD(false); applySize(); if (popOpen) placePop(); }
  function onFullscreen() {
    closeDD(false);
    const fs = document.fullscreenElement;
    if (fs) fs.appendChild(root); else document.documentElement.appendChild(root);
  }

  // ---------- header grup aktif (di luar area scroll) ----------
  let curRaf = 0;
  function updateCur() {
    const secs = tbl.querySelectorAll(".ytaf-sec");
    if (!secs.length) { cur.hidden = true; cur.dataset.key = ""; return; }
    cur.hidden = false;
    const top = tbl.getBoundingClientRect().top;
    let active = secs[0];
    for (const s of secs) {
      const h = s.querySelector("h3");
      const edge = (h && h.offsetHeight ? h : s).getBoundingClientRect().bottom;
      if (edge <= top + 1) active = s; else break;
    }
    const key = active.dataset.label + "|" + active.dataset.count;
    if (cur.dataset.key === key) return;
    cur.dataset.key = key;
    cur.innerHTML = esc(active.dataset.label) + " <span>" + active.dataset.count + "</span>";
    cur.classList.remove("ytaf-swap"); void cur.offsetWidth; cur.classList.add("ytaf-swap");
  }
  function onTblScroll() {
    if (curRaf) return;
    curRaf = requestAnimationFrame(() => { curRaf = 0; updateCur(); });
  }

  // ---------- render list ----------
  function visibleFormats() {
    if (!data) return [];
    let list = data.formats.slice();
    if (kindFilter !== "all") list = list.filter(f => f.kind === kindFilter);
    if (q) { const t = q.toLowerCase(); list = list.filter(f => String(f.itag).includes(t) || codecText(f).toLowerCase().includes(t) || (f.codecs || "").toLowerCase().includes(t) || (f.container || "").includes(t) || (f.quality || "").toLowerCase().includes(t)); }
    const key = { quality: f => (f.height || 0) * 100 + (f.fps || 0), size: f => f.clen || 0, bitrate: f => f.bitrate || 0, itag: f => -f.itag }[sortBy];
    return list.sort((a, b) => key(b) - key(a));
  }
  function rowHtml(f, i, anim) {
    const v = variantOf(f);
    const qy = f.kind === "audio" ? br(f.averageBitrate || f.bitrate) : (f.height ? f.height + "p" + (f.fps > 30 ? f.fps : "") : (f.quality || "?"));
    const track = f.track ? `<span class="ytaf-badge">${esc(f.track)}${f.isDefault ? " ★" : ""}</span>` : "";
    const meta = [codecText(f), (f.container || "?"), "#" + f.itag, size(f.clen)].join(" · ");
    const lbl = v ? esc(v.client) + (varMark(v) ? " " + varMark(v) : "") : "?";
    return `<div class="ytaf-row${anim ? " ytaf-anim" : ""}"${anim ? ` style="animation-delay:${Math.min(i * 22, 360)}ms"` : ""}>` +
      `<div class="ytaf-info"><div class="ytaf-q"><span class="ytaf-num">${esc(qy)}</span>${track}</div><div class="ytaf-meta">${esc(meta)}</div></div>` +
      `<span class="ytaf-selwrap ytaf-srcwrap"><button type="button" class="ytaf-sel ytaf-src ytaf-ddbtn" data-act="dd" data-dd="src" data-key="${esc(fkey(f))}" title="Sumber URL" aria-haspopup="listbox" aria-expanded="false"><span class="ytaf-ddlbl">${lbl}</span></button></span>` +
      `<div class="ytaf-act"><button class="ytaf-ib" data-act="dl" data-key="${esc(fkey(f))}" title="Unduh">${I_DL}</button>` +
      `<button class="ytaf-ib" data-act="copy" data-key="${esc(fkey(f))}" title="Salin URL">${I_COPY}</button>` +
      `<button class="ytaf-ib" data-act="open" data-key="${esc(fkey(f))}" title="Buka di tab">${I_OPEN}</button></div></div>`;
  }
  function renderList(anim) {
    if (!data || !data.formats || !data.formats.length) return;
    const sig = [data.ts, q, kindFilter, sortBy, data.formats.length, (data.captions || []).length, (data.subLangs || []).length].join("|");
    if (sig === lastSig) return;
    lastSig = sig;
    closeDD(false);
    ttl.textContent = data.title || data.videoId;
    const scroll = tbl.scrollTop;
    const list = visibleFormats();
    let html = "", shown = 0, idx = 0;
    for (const g of [["muxed", "Video + Audio"], ["video", "Video"], ["audio", "Audio"]]) {
      const rows = list.filter(f => f.kind === g[0]);
      if (!rows.length) continue;
      shown += rows.length;
      html += `<section class="ytaf-sec" data-label="${esc(g[1])}" data-count="${rows.length}">` +
              `<h3>${g[1]} <span>${rows.length}</span></h3>`;
      for (const f of rows) html += rowHtml(f, idx++, anim && !RM);
      html += `</section>`;
    }
    if (kindFilter === "all" || kindFilter === "subtitle") {
      const se = subEntries();
      const t = q.trim().toLowerCase();
      const match = s => !t || String(s || "").toLowerCase().includes(t);
      for (const g of [["Subtitles", se.orig], ["Auto-translate", se.tl]]) {
        const rows = g[1].filter(e => e.tl ? match(e.l.name) || match(e.l.lang)
                                           : match(e.c.name) || match(e.c.lang) || match(e.c.vssId));
        if (!rows.length) continue;
        shown += rows.length;
        html += `<section class="ytaf-sec" data-label="${esc(g[0])}" data-count="${rows.length}">` +
                `<h3>${g[0]} <span>${rows.length}</span></h3>`;
        for (const e of rows) html += subRowHtml(e, idx++, anim && !RM);
        html += `</section>`;
      }
    }
    if (!shown) html = '<div class="ytaf-empty">' + (kindFilter === "subtitle" ? "Tidak ada subtitle yang cocok" : "Tidak ada format yang cocok") + '</div>';
    tbl.innerHTML = html;
    tbl.scrollTop = scroll;
    updateCur();
  }
  function render() {
    build();
    ensureDock();
    const has = data && data.formats && data.formats.length;
    if (!has) { hideTog(); if (isOpen) closePanel(); lastSig = ""; return; }
    tog.innerHTML = '<span class="ytaf-tog-in">' + I_LOGO + "<b>" + data.formats.length + "</b></span>";
    showTog();
    renderList(false);
    renderDL();
    if (isOpen && panel.style.visibility !== "visible") openPanel();
  }

  // ---------- popover tema ----------
  function renderPop() {
    if (!pop || !window.YTAF_PICKER) return;
    pop.innerHTML = YTAF_PICKER.render(popKind, {
      theme: themeName, themes: THEMES, order: ORDER,
      maxConn, maxPar, check: I_CHECK, close: I_CLOSE,
      i18n: window.YTAF_I18N || null
    });
    if (popOpen) placePop();
  }
  function placePop() {
    const r = panel.getBoundingClientRect();
    pop.style.width = Math.min(300, Math.max(230, r.width - 24)) + "px";
    pop.style.maxHeight = Math.max(180, r.height - 20) + "px";
    pop.style.left = (r.left + r.width / 2) + "px";
    pop.style.top = (r.top + r.height / 2) + "px";
  }
  function openPop(kind) { popKind = kind || "theme"; renderPop(); closeDD(false); popOpen = true; placePop(); pop.classList.add("open"); scrim.classList.add("open"); }
  function closePop() { popOpen = false; pop.classList.remove("open"); scrim.classList.remove("open"); }
  function setTheme(name) {
    themeName = name;
    try { localStorage.setItem("yt-af-theme", name); } catch (e) {}
    chrome.storage.local.get("ytafSettings").then(o => chrome.storage.local.set({ ytafSettings: Object.assign({}, o.ytafSettings, { theme: name }) }));
    applyCssVars(THEMES[name]);
    sprites.clear();
    renderPop();
    toastMsg("Tema " + THEMES[name].name);
  }

  // ---------- download manager (bridge ke service worker yt-af-bg.js) ----------
  const TAGDL = "__YTAF_DL__";
  let view = "list", popKind = "theme", dlLastT = 0, lastStructSig = "";
  let dllist, dlsum, tabb;
  const DL = { items: [] };
  const DLREF = new Map();
  let maxConn = 8, maxPar = 3;
  const STATE_LBL = { queued: "Antre", downloading: "Mengunduh", paused: "Dijeda", waiting: "Menunggu", saving: "Menyimpan", done: "Selesai", error: "Gagal" };
  const sp = b => !b || b < 1 ? "0 B/s"
    : b >= 1073741824 ? (b / 1073741824).toFixed(2) + " GB/s"
    : b >= 1048576    ? (b / 1048576).toFixed(1) + " MB/s"
    : b >= 1024       ? (b / 1024).toFixed(1) + " KB/s"
    : Math.round(b) + " B/s";
  const pad2 = n => (n < 10 ? "0" : "") + n;
  function eta(s) { if (!isFinite(s) || s < 0) return "—"; s = Math.round(s);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), d = s % 60;
    return h ? h + ":" + pad2(m) + ":" + pad2(d) : m + ":" + pad2(d); }
  const dlById = id => DL.items.find(x => String(x.id) === String(id));
  function sendCmd(cmd, extra) { return chrome.runtime.sendMessage(Object.assign({ [TAGDL]: "cmd", cmd }, extra || {})).catch(() => null); }

  function setView(v) {
    if (view === v) return;
    view = v; closeDD(false); panel.dataset.view = v;
    root.querySelectorAll(".ytaf-tab").forEach(t => { const on = t.dataset.view === v;
      t.classList.toggle("on", on); t.setAttribute("aria-selected", on ? "true" : "false"); });
    if (v === "dl") renderDL();
  }
  function pulseBadge() { if (!tabb) return; tabb.classList.remove("pulse"); void tabb.offsetWidth; tabb.classList.add("pulse"); }
  function flashRow(id) { const el = dllist && dllist.querySelector('.ytaf-dlrow[data-id="' + id + '"]');
    if (el) { el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash"); } }
  function updateBadge() { if (!tabb) return;
    const n = DL.items.filter(x => x.state === "downloading" || x.state === "queued" || x.state === "paused" || x.state === "waiting" || x.state === "saving").length;
    tabb.textContent = n; tabb.hidden = n === 0; }
  function dlMeta(it) { if (it.kind === "merge") return it.meta || "Video + Audio → MP4"; if (it.kind === "thumb") return it.meta || "Thumbnail JPG"; return [it.client || "?", "#" + it.itag, it.segCount ? it.segDone + "/" + it.segCount + " bagian" : ""].filter(Boolean).join(" · "); }
  function dlStat(it) {
    if (it.state === "downloading") { const t = it.total ? " / " + size(it.total) : "";
      const e = it.total && it.speed > 1024 ? " · " + eta((it.total - it.got) / it.speed) : "";
      return size(it.got) + t + " · " + sp(it.speed) + e; }
    if (it.state === "queued") return "Menunggu giliran…";
    if (it.state === "waiting") return it.err || "Menunggu link baru…";
    if (it.state === "paused") return size(it.got) + (it.total ? " / " + size(it.total) : "") + " · dijeda";
    if (it.state === "saving") return it.kind === "merge" ? (it.mergeMsg || "Menggabungkan…") : "Menyimpan ke folder unduhan…";
    if (it.state === "done") return size(it.total || it.got) + " · tersimpan di folder unduhan";
    return it.err || "Gagal mengunduh";
  }
  function dlBtns(it) {
    const b = (act, icon, title, danger) => `<button class="ytaf-ib${danger ? " ytaf-danger" : ""}" data-act="${act}" data-id="${it.id}" title="${title}">${icon}</button>`;
    if (it.state === "done") {
      const th = THEMES[themeName] || THEMES.dark;
      const hair2 = th.light ? "rgba(70,52,28,.16)" : "rgba(255,255,255,.07)";
      const chip  = th.light ? "rgba(70,52,28,.08)" : "rgba(255,255,255,.06)";
      const src = chrome.runtime.getURL("yt-af-open.html") + "?id=" + it.downloadId
        + "&acc="  + encodeURIComponent(th.acc)
        + "&acc2=" + encodeURIComponent(th.acc2)
        + "&hair2=" + encodeURIComponent(hair2)
        + "&chip="  + encodeURIComponent(chip)
        + "&light=" + (th.light ? 1 : 0);
      const open = it.downloadId != null
        ? `<iframe class="ytaf-openframe" allowtransparency="true" title="Buka file" src="${src}"></iframe>`
        : b("dlopen", I_OPEN, "Buka file");
      return open + b("dlshow", I_FOLDER, "Tampilkan di folder") + b("dlremove", I_TRASH, "Hapus dari daftar");
    }
    const first = (it.state === "downloading" || it.state === "queued" || it.state === "saving")
      ? b("dlpause", I_PAUSE, "Jeda") : b("dlstart", I_PLAY, it.state === "error" ? "Coba lagi" : "Lanjut");
    return first + b("dlcancel", I_CLOSE, "Batalkan", true);
  }
  function dlRowHtml(it, anim) {
    const pct = it.total ? Math.min(100, it.got / it.total * 100) : (it.segCount ? it.segDone / it.segCount * 100 : 0);
    const indet = it.state === "downloading" && !it.total;
    return `<div class="ytaf-dlrow${anim ? " ytaf-anim" : ""}" data-id="${it.id}" data-state="${it.state}">` +
      `<div class="ytaf-dltop"><div class="ytaf-dlinfo"><div class="ytaf-dlname" title="${esc(it.name)}">${esc(it.name)}</div>` +
      `<div class="ytaf-dlmeta">${esc(dlMeta(it))}</div></div><div class="ytaf-act">${dlBtns(it)}</div></div>` +
      `<div class="ytaf-dltrack"><div class="ytaf-dlfill${indet ? " indet" : ""}" style="width:${pct}%"></div></div>` +
      `<div class="ytaf-dlstats"><span class="ytaf-dlpct">${it.total || it.segCount ? Math.floor(pct) + "%" : "—"}</span>` +
      `<span class="ytaf-dlstat">${esc(dlStat(it))}</span><span class="ytaf-dlstate">${STATE_LBL[it.state] || it.state}</span></div></div>`;
  }
  function renderDL(animId) {
    if (!dllist) return;
    updateBadge(); DLREF.clear();
    if (!DL.items.length) {
      dllist.innerHTML = `<div class="ytaf-dlempty">${I_DL}<div>Belum ada unduhan</div><p>Klik ikon unduh pada daftar format untuk mulai. Unduhan tetap lanjut walau tab ditutup.</p></div>`;
    } else {
      dllist.innerHTML = DL.items.map(it => dlRowHtml(it, !RM && it.id === animId)).join("");
      for (const it of DL.items) {
        const el = dllist.querySelector('.ytaf-dlrow[data-id="' + it.id + '"]');
        if (el) DLREF.set(it.id, { el, fill: el.querySelector(".ytaf-dlfill"), pct: el.querySelector(".ytaf-dlpct"),
          stat: el.querySelector(".ytaf-dlstat"), meta: el.querySelector(".ytaf-dlmeta") });
      }
    }
    tickDL(performance.now() / 1000, true);
  }
  function tickDL(t, force) {
    if (dlsum) { const act = DL.items.filter(x => x.state === "downloading").length,
      que = DL.items.filter(x => x.state === "queued" || x.state === "waiting").length,
      done = DL.items.filter(x => x.state === "done").length,
      agg = DL.items.reduce((a, x) => a + (x.state === "downloading" ? x.speed || 0 : 0), 0);
      dlsum.textContent = DL.items.length ? act + " aktif · " + que + " antre · " + done + " selesai" + (agg > 0 ? " · " + sp(agg) : "") : "Tidak ada unduhan"; }
    if (!force && (!isOpen || view !== "dl" || !panel || panel.style.visibility !== "visible")) return;
    for (const it of DL.items) {
      const r = DLREF.get(it.id); if (!r) continue;
      const pct = it.total ? Math.min(100, it.got / it.total * 100) : (it.segCount ? it.segDone / it.segCount * 100 : 0);
      r.fill.style.width = pct + "%";
      r.fill.classList.toggle("indet", it.state === "downloading" && !it.total);
      r.pct.textContent = it.total || it.segCount ? Math.floor(pct) + "%" : "—";
      r.stat.textContent = dlStat(it); r.meta.textContent = dlMeta(it);
    }
  }
  function applySnapshot(list, settings) {
    if (settings) { maxConn = settings.maxConn; maxPar = settings.maxPar; if (popOpen && popKind === "settings") renderPop(); }
    DL.items = list || [];
    const sig = DL.items.map(x => x.id + ":" + x.state).join("|");
    if (sig !== lastStructSig) { lastStructSig = sig; renderDL(); }
    else tickDL(performance.now() / 1000, true);
    updateBadge();
  }

  function pauseItem(it) { sendCmd("pause", { id: it.id }); }
  function resumeItem(it) { sendCmd("resume", { id: it.id }); }
  function removeItem(it) { sendCmd("remove", { id: it.id }); }
  function clearFinished() {
    if (!DL.items.some(x => x.state === "done" || x.state === "error")) return toastMsg("Tidak ada unduhan selesai/gagal");
    sendCmd("clear");
  }
  function setMaxConn(n) { maxConn = Math.min(8, Math.max(1, n));
    chrome.storage.local.get("ytafSettings").then(o => chrome.storage.local.set({ ytafSettings: Object.assign({}, o.ytafSettings, { maxConn }) }));
    renderPop(); toastMsg("Koneksi per item: " + maxConn); }
  function setMaxPar(n) { maxPar = Math.min(8, Math.max(1, n));
    chrome.storage.local.get("ytafSettings").then(o => chrome.storage.local.set({ ytafSettings: Object.assign({}, o.ytafSettings, { maxPar }) }));
    renderPop(); toastMsg("Unduhan paralel: " + maxPar); }

  function resolveForSW(m) {
    const reqId = "r" + Math.random().toString(36).slice(2);
    let done = false;
    const finish = url => { if (done) return; done = true; window.removeEventListener("message", onMsg);
      chrome.runtime.sendMessage({ [TAGDL]: "cmd", cmd: "url", id: m.id, url: url || null }).catch(() => {}); };
    const onMsg = ev => {
      if (ev.origin !== location.origin || !ev.data || ev.data[TAG] !== 1 || ev.data.type !== "resolvedVid") return;
      let p = null; try { p = JSON.parse(ev.data.data); } catch (e) {}
      if (p && p.reqId === reqId) finish(p.url);
    };
    window.addEventListener("message", onMsg);
    window.postMessage({ [TAG]: 1, type: "resolveVid", vid: m.vid, itag: m.itag, track: m.track, client: m.client, reqId }, location.origin);
    setTimeout(() => finish(null), 11000);
  }
  chrome.runtime.onMessage.addListener(m => {
    if (!m) return;
    if (m[TAGDL] === "state") applySnapshot(m.items, m.settings);
    else if (m[TAGDL] === "need-url") resolveForSW(m);
  });
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== "local" || !ch.ytafSettings) return;
    const s = ch.ytafSettings.newValue || {};
    if (s.maxConn) maxConn = s.maxConn;
    if (s.maxPar) maxPar = s.maxPar;
    if (s.theme && THEMES[s.theme] && s.theme !== themeName) { themeName = s.theme; applyCssVars(THEMES[themeName]); sprites.clear(); renderPop(); }
    if (popOpen && popKind === "settings") renderPop();
  });
  function initDLBridge() {
    sendCmd("list").then(r => { if (r) applySnapshot(r.items, r.settings); });
    chrome.storage.local.get("ytafSettings").then(o => {
      const s = o.ytafSettings || {};
      if (s.theme && THEMES[s.theme] && s.theme !== themeName) { themeName = s.theme; applyCssVars(THEMES[themeName]); sprites.clear(); renderPop(); }
      if (s.maxConn) maxConn = s.maxConn;
      if (s.maxPar) maxPar = s.maxPar;
      if (!s.maxConn && !s.maxPar) {
        let lc = 8, lp = 3; try { lc = parseInt(localStorage.getItem("yt-af-maxconn"), 10) || 8; lp = parseInt(localStorage.getItem("yt-af-maxpar"), 10) || 3; } catch (e) {}
        chrome.storage.local.set({ ytafSettings: Object.assign({}, s, { maxConn: lc, maxPar: lp, theme: themeName }) });
      }
    });
  }

  // ---------- aksi ----------
  async function onClick(ev) {
    const b = ev.target.closest("button");
    if (!b) return;
    if (b.dataset.theme) { setTheme(b.dataset.theme); return; }
    if (b.dataset.setconn) { setMaxConn(+b.dataset.setconn); return; }
    if (b.dataset.setpar) { setMaxPar(+b.dataset.setpar); return; }
    const act = b.dataset.act;
    if (!act) return;
    if (act === "dd") { if (DD.open && DD.btn === b) closeDD(); else openDD(b); return; }
    if (act === "ddopt") { ddChoose(+b.dataset.i); return; }
    if (act === "close") return closePanel();
    if (act === "closepop") return closePop();
    if (act === "theme") return popOpen && popKind === "theme" ? closePop() : openPop("theme");
    if (act === "lang" && window.YTAF_I18N) return popOpen && popKind === "lang" ? closePop() : openPop("lang");
    if (act === "settings") return popOpen && popKind === "settings" ? closePop() : openPop("settings");
    if (act === "view") return setView(b.dataset.view);
    if (act === "size") return cycleSize();
    if (act === "refresh") { post("refresh"); b.classList.add("spin"); setTimeout(() => b.classList.remove("spin"), 650); toastMsg("Refresh…"); return; }
    if (act === "dlclear") return clearFinished();
    if (act === "dlpause" || act === "dlstart" || act === "dlcancel" || act === "dlremove" || act === "dlopen" || act === "dlshow") {
      const it = dlById(b.dataset.id);
      if (!it) return;
      if (act === "dlpause") pauseItem(it);
      else if (act === "dlstart") resumeItem(it);
      else if (act === "dlopen") {
        const r = await sendCmd("open", { id: it.id });
        if (!r || !r.ok) { await sendCmd("show", { id: it.id }); toastMsg("Buka file perlu gesture browser — ditampilkan di folder"); }
      }
      else if (act === "dlshow") sendCmd("show", { id: it.id });
      else removeItem(it);
      return;
    }
    const sk = b.dataset.key || "";
    if ((act === "dl" || act === "copy" || act === "open") && (sk.indexOf("sub|") === 0 || sk.indexOf("tl|") === 0)) return subAct(act, sk, b);
    const f = data && data.formats.find(x => fkey(x) === b.dataset.key);
    if (!f) return;
    if (act === "dl") {
      if (data.isLive) return toastMsg("Live stream tidak bisa diunduh", true);
      const key = "dl:" + fkey(f);
      if (inflight.has(key)) return;
      const dup = DL.items.find(x => x.key === fkey(f) && x.state !== "done" && x.state !== "error");
      if (dup) { setView("dl"); flashRow(dup.id); toastMsg("Sudah ada di daftar unduhan"); return; }
      inflight.add(key); b.classList.add("ytaf-busy"); pendStart();
      try {
        const u = await freshUrl(f);
        if (!u) return pendEnd("URL tidak tersedia 🔒", true);
        const wasEmpty = !DL.items.length;
        await sendCmd("add", { item: {
          key: fkey(f), vid: data.videoId, itag: f.itag, trackId: f.trackId || "",
          client: (variantOf(f) || {}).client || "?", name: fileName(f),
          mime: (f.kind === "audio" ? "audio/" : "video/") + (f.container || "mp4"),
          url: u, urlT: Date.now(), clen: f.clen || null, total: f.clen || null
        }});
        if (wasEmpty) setView("dl");
        pulseBadge(); pendEnd("Ditambahkan ke unduhan ✔");
      } catch (e) { pendEnd("Gagal menyiapkan unduhan", true); }
      finally { inflight.delete(key); b.classList.remove("ytaf-busy"); }
      return;
    }
    if (act === "copy" || act === "open") {
      const key = act + ":" + fkey(f);
      if (inflight.has(key)) return;
      inflight.add(key);
      b.classList.add("ytaf-busy");
      pendStart();
      try {
        const u = await freshUrl(f);
        if (!u) return pendEnd("URL tidak tersedia 🔒", true);
        if (act === "copy") {
          try { await navigator.clipboard.writeText(u); pendEnd("URL disalin ✔"); }
          catch (e) { pendEnd("Gagal menyalin", true); }
        } else {
          window.open(appendTitle(u, fileName(f)), "_blank");
          pendEnd("Link dibuka di tab baru ✔");
        }
      } catch (e) { pendEnd("Gagal memproses link", true); }
      finally { inflight.delete(key); b.classList.remove("ytaf-busy"); }
    }
  }

  // ---------- sparkle halus ----------
  const MAXP = 260, parts = [], ripples = [], sprites = new Map();
  let lastMove = null, lastSpawn = null, uiRects = [], fxCtx = null, fxDirty = false;
  const rnd = (a, b) => a + Math.random() * (b - a);
  function sprite(color) {
    if (sprites.has(color)) return sprites.get(color);
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const x = c.getContext("2d");
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 30);
    g.addColorStop(0, "rgba(255,255,255,.7)"); g.addColorStop(.3, rgba(color, .38)); g.addColorStop(1, rgba(color, 0));
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    x.globalCompositeOperation = "lighter";
    x.fillStyle = rgba(color, .45);
    x.beginPath(); x.moveTo(32, 4); x.quadraticCurveTo(34, 30, 60, 32); x.quadraticCurveTo(34, 34, 32, 60);
    x.quadraticCurveTo(30, 34, 4, 32); x.quadraticCurveTo(30, 30, 32, 4); x.fill();
    sprites.set(color, c); return c;
  }
  function spawn(x, y, vx, vy, big) {
    if (parts.length >= MAXP) return;
    const pal = THEMES[themeName].spark;
    parts.push({ x, y, vx, vy, age: 0, life: big ? rnd(.7, 1.05) : rnd(.4, .75),
      size: big ? rnd(6, 9.5) : rnd(2.2, 4.6), rot: rnd(0, 6.28), spin: rnd(-2.4, 2.4),
      seed: Math.random(), col: pal[(Math.random() * pal.length) | 0], inten: big ? .7 : .5 });
  }
  function burst(x, y) {
    for (let i = 0; i < 14; i++) { const a = rnd(0, 6.283), sp = rnd(40, 190); spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp, false); }
    for (let i = 0; i < 3; i++) { const a = rnd(0, 6.283), sp = rnd(16, 70); spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp, true); }
  }
  const inUI = (x, y) => uiRects.some(r => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom);
  function onMove(e) {
    const now = performance.now(), x = e.clientX, y = e.clientY;
    let vx = 0, vy = 0;
    if (lastMove) { const dt = Math.max(8, now - lastMove.t) / 1000; vx = (x - lastMove.x) / dt; vy = (y - lastMove.y) / dt; }
    lastMove = { x, y, t: now };
    G.mouse = [x, y];
    if (RM || !inUI(x, y)) return;
    const d = lastSpawn ? Math.hypot(x - lastSpawn.x, y - lastSpawn.y) : 99;
    if (d >= 7) {
      lastSpawn = { x, y };
      const n = Math.hypot(vx, vy) > 1600 ? 2 : 1;
      for (let i = 0; i < n; i++) spawn(x + rnd(-2, 2), y + rnd(-2, 2), vx * .08 + rnd(-18, 18), vy * .08 + rnd(-18, 18), false);
    }
  }
  function onDown(e) {
    G.mouse = [e.clientX, e.clientY]; G.press = 1;
    if (DD.open && !e.composedPath().includes(dd) && !e.composedPath().includes(DD.btn)) closeDD(false);
    if (!RM && inUI(e.clientX, e.clientY)) { burst(e.clientX, e.clientY); ripples.push({ x: e.clientX, y: e.clientY, t0: performance.now() / 1000 }); }
    if (popOpen && !e.composedPath().includes(pop) && !e.composedPath().some(n => n.dataset && (n.dataset.act === "theme" || n.dataset.act === "settings" || n.dataset.act === "lang"))) closePop();
  }
  function updateRects() {
    uiRects.length = 0;
    if (tog.style.visibility === "visible") uiRects.push(tog.getBoundingClientRect());
    if (panel.style.visibility === "visible") uiRects.push(panel.getBoundingClientRect());
    if (popOpen) uiRects.push(pop.getBoundingClientRect());
    if (DD.open) uiRects.push(dd.getBoundingClientRect());
  }
  function drawFx(t, dt) {
    const dpr = Math.min(2, devicePixelRatio || 1);
    const W = Math.round(fxCv.clientWidth * dpr), H = Math.round(fxCv.clientHeight * dpr);
    if (!W || !H) return;
    if (fxCv.width !== W || fxCv.height !== H) { fxCv.width = W; fxCv.height = H; fxDirty = true; }
    if (!fxCtx) fxCtx = fxCv.getContext("2d");
    const damp = Math.exp(-3.1 * dt);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.age += dt;
      if (p.age >= p.life) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
      p.vx *= damp; p.vy *= damp; p.vy -= 22 * dt; p.vx += Math.sin(t * 3 + p.seed * 20) * 8 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.spin * dt;
    }
    while (ripples.length && t - ripples[0].t0 > 1.2) ripples.shift();
    if (!parts.length && !ripples.length) { if (fxDirty) { fxCtx.setTransform(1, 0, 0, 1, 0, 0); fxCtx.clearRect(0, 0, W, H); fxDirty = false; } return; }
    fxDirty = true;
    fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fxCtx.clearRect(0, 0, fxCv.clientWidth, fxCv.clientHeight);
    fxCtx.globalCompositeOperation = "lighter";
    const acc = THEMES[themeName].acc;
    for (const r of ripples) {
      const age = t - r.t0, k = 1 - age / 1.2;
      fxCtx.globalAlpha = k * .3; fxCtx.lineWidth = 1.2 * k + .4; fxCtx.strokeStyle = acc;
      fxCtx.beginPath(); fxCtx.arc(r.x, r.y, age * 220, 0, 6.283); fxCtx.stroke();
    }
    for (const p of parts) {
      const a01 = p.age / p.life;
      const env = Math.min(1, a01 / .12) * (1 - Math.max(0, (a01 - .55) / .45) ** 2);
      const grow = .5 + .5 * Math.min(1, a01 / .16);
      const tw = .75 + .25 * Math.sin(t * (6 + p.seed * 6) + p.seed * 40);
      const s = p.size * grow;
      fxCtx.globalAlpha = Math.min(1, env * tw * p.inten * .85);
      fxCtx.save(); fxCtx.translate(p.x, p.y); fxCtx.rotate(p.rot);
      fxCtx.drawImage(sprite(p.col), -s, -s, s * 2, s * 2); fxCtx.restore();
    }
    fxCtx.globalAlpha = 1; fxCtx.globalCompositeOperation = "source-over";
  }

  // ---------- fullscreen: sembunyikan panel & toggle saat video fullscreen ----------
  let fsLastT = 0, fsOn = false;
  function fsActive() {
    if (document.fullscreenElement || document.webkitFullscreenElement) return true;
    const p = document.querySelector(".html5-video-player");
    if (p && p.classList.contains("ytp-fullscreen")) return true;
    const w = document.querySelector("ytd-watch-flexy");
    return !!(w && w.hasAttribute("fullscreen"));
  }
  function syncFs() {
    if (!root) return;
    const on = fsActive();
    if (on === fsOn) return;
    fsOn = on;
    root.classList.toggle("ytaf-fs", on);
    if (on) { closeDD(false); if (popOpen) closePop(); }
    else lastW = 0;
  }
  document.addEventListener("fullscreenchange", syncFs);
  document.addEventListener("webkitfullscreenchange", syncFs);

  // ---------- dock & drag ----------
  const DOCKS = ["tl", "tr", "bl", "br"];
  const ZLBL = { tl: "Kiri atas", tr: "Kanan atas", bl: "Kiri bawah", br: "Kanan bawah", c: "Tengah" };
  const M_TOG = 16, GAP = 18;
  let dock = "br", centered = false, drag = null, guidesEl = null, dockInited = false;
  try { dock = localStorage.getItem("yt-af-dock") || "br"; centered = localStorage.getItem("yt-af-center") === "1"; } catch (e) {}
  if (DOCKS.indexOf(dock) < 0) dock = "br";
  const glideT = new Map();
  function glide(el, on) {
    clearTimeout(glideT.get(el));
    el.classList.toggle("ytaf-glide", !!on && !RM);
    if (on && !RM) glideT.set(el, setTimeout(() => { el.classList.remove("ytaf-glide"); place(false); }, 560));
  }
  function dockGeom() {
    const vw = innerWidth, vh = innerHeight;
    const tw = tog.offsetWidth || 132, th = tog.offsetHeight || 50;
    const pw = panel.offsetWidth || 644, ph = panel.offsetHeight || 520;
    const L = dock.endsWith("l"), T = dock.startsWith("t");
    const tx = L ? M_TOG : vw - M_TOG - tw, ty = T ? M_TOG : vh - M_TOG - th;
    let px = centered ? (vw - pw) / 2 : (L ? M_TOG : vw - M_TOG - pw);
    let py = centered ? (vh - ph) / 2 : (T ? M_TOG + th + GAP : vh - M_TOG - th - GAP - ph);
    px = Math.max(8, Math.min(px, vw - pw - 8));
    py = Math.max(8, Math.min(py, vh - ph - 8));
    return { vw, vh, tw, th, pw, ph, tx, ty, px, py };
  }
  function placeTog(anim) { glide(tog, anim); const g = dockGeom(); tog.style.right = tog.style.bottom = "auto"; tog.style.left = g.tx + "px"; tog.style.top = g.ty + "px"; }
  function placePanel(anim) { glide(panel, anim); const g = dockGeom(); panel.style.right = panel.style.bottom = "auto"; panel.style.left = g.px + "px"; panel.style.top = g.py + "px"; }
  function place(anim) { if (!root || !tog || !panel || fsOn) return; placeTog(anim); placePanel(anim); }
  function zoneFor(cx, cy, allowCenter) {
    const vw = innerWidth, vh = innerHeight;
    if (allowCenter && Math.abs(cx - vw / 2) < vw * .16 && Math.abs(cy - vh / 2) < vh * .16) return "c";
    return (cy < vh / 2 ? "t" : "b") + (cx < vw / 2 ? "l" : "r");
  }
  const gIco = d => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>";
  function buildGuides() {
    guidesEl = document.createElement("div");
    guidesEl.id = "ytaf-guides"; guidesEl.setAttribute("aria-hidden", "true");
    const defs = [
      ["tl", "Kiri atas", '<path d="M15 15 9 9"/><path d="M9 14V9h5"/>'],
      ["tr", "Kanan atas", '<path d="M9 15l6-6"/><path d="M10 9h5v5"/>'],
      ["bl", "Kiri bawah", '<path d="M15 9l-6 6"/><path d="M9 10v5h5"/>'],
      ["br", "Kanan bawah", '<path d="M9 9l6 6"/><path d="M15 10v5h-5"/>'],
      ["c", "Tengah", '<rect x="7.5" y="7.5" width="9" height="9" rx="2.5"/><path d="M12 3.5v2.5M12 18v2.5M3.5 12H6M18 12h2.5"/>']
    ];
    guidesEl.innerHTML = defs.map(([z, l, d]) => '<div class="ytaf-guide' + (z === "c" ? " ytaf-gc" : "") + '" data-zone="' + z + '">' + gIco(d) + "<span>" + l + "</span></div>").join("");
    root.appendChild(guidesEl);
  }
  function guideZone(z) { if (guidesEl) guidesEl.querySelectorAll(".ytaf-guide").forEach(el => el.classList.toggle("on", el.dataset.zone === z)); }
  function onDockDown(ev) {
    if (drag || fsOn || (ev.button != null && ev.button !== 0)) return;
    const t = ev.target;
    let kind, el;
    if (tog.contains(t)) { kind = "tog"; el = tog; }
    else if (panel.contains(t) && panel.style.visibility === "visible") {
      if (t.closest("button,input,select,textarea,a,.ytaf-tabs,.ytaf-selwrap")) return;
      if (!t.closest(".ytaf-head,.ytaf-bar,.ytaf-cur")) return;
      kind = "panel"; el = panel;
    } else return;
    const r = el.getBoundingClientRect();
    drag = { kind, el, id: ev.pointerId, dx: ev.clientX - r.left, dy: ev.clientY - r.top,
      sx: ev.clientX, sy: ev.clientY, moved: false, zone: kind === "tog" ? dock : (centered ? "c" : dock) };
    try { el.setPointerCapture(ev.pointerId); } catch (e) {}
  }
  function onDockMove(ev) {
    if (!drag || ev.pointerId !== drag.id) return;
    if (!drag.moved) {
      if (Math.hypot(ev.clientX - drag.sx, ev.clientY - drag.sy) < 6) return;
      drag.moved = true;
      glide(drag.el, false);
      drag.el.classList.add("ytaf-drag");
      root.classList.add("ytaf-dragging", "ytaf-guides-on");
      root.dataset.dragkind = drag.kind;
      guideZone(drag.zone);
      closeDD(false); if (popOpen) closePop();
    }
    const g = dockGeom();
    const w = drag.kind === "tog" ? g.tw : g.pw, h = drag.kind === "tog" ? g.th : g.ph;
    const x = Math.max(6, Math.min(ev.clientX - drag.dx, g.vw - w - 6));
    const y = Math.max(6, Math.min(ev.clientY - drag.dy, g.vh - h - 6));
    drag.el.style.left = x + "px"; drag.el.style.top = y + "px";
    const z = zoneFor(x + w / 2, y + h / 2, drag.kind === "panel");
    if (z !== drag.zone) {
      drag.zone = z; guideZone(z);
      if (drag.kind === "tog") { dock = z; centered = false; placePanel(true); }
      else if (z === "c") { centered = true; }
      else { dock = z; centered = false; placeTog(true); }
    }
  }
  function onDockUp(ev) {
    if (!drag || ev.pointerId !== drag.id) return;
    const d = drag; drag = null;
    try { d.el.releasePointerCapture(ev.pointerId); } catch (e) {}
    d.el.classList.remove("ytaf-drag");
    root.classList.remove("ytaf-dragging", "ytaf-guides-on");
    delete root.dataset.dragkind;
    guideZone("");
    if (!d.moved) return; // bukan drag → klik normal toggle tetap jalan
    if (d.kind === "tog") {
      const kill = e => { e.stopPropagation(); e.preventDefault(); tog.removeEventListener("click", kill, true); };
      tog.addEventListener("click", kill, true);
      setTimeout(() => tog.removeEventListener("click", kill, true), 400);
    }
    const r = d.el.getBoundingClientRect();
    try { localStorage.setItem("yt-af-dock", dock); localStorage.setItem("yt-af-center", centered ? "1" : "0"); } catch (e) {}
    place(true);
    if (!RM) { burst(r.left + r.width / 2, r.top + r.height / 2); ripples.push({ x: r.left + r.width / 2, y: r.top + r.height / 2, t0: performance.now() / 1000 }); G.press = 1; }
    toastMsg(d.kind === "tog" ? "Toggle → " + ZLBL[dock] : (centered ? "Panel di tengah · toggle " + ZLBL[dock] : "Panel → " + ZLBL[dock]));
  }
  function ensureDock() {
    if (dockInited || !root || !tog || !panel) return;
    dockInited = true;
    buildGuides();
    place(false);
    const ro = new ResizeObserver(() => {
      if (drag || fsOn) return;
      if (tog.classList.contains("ytaf-glide") || panel.classList.contains("ytaf-glide")) return;
      place(false);
    });
    ro.observe(tog); ro.observe(panel);
    window.addEventListener("resize", () => { if (!drag) place(false); });
    root.addEventListener("pointerdown", onDockDown);
    window.addEventListener("pointermove", onDockMove);
    window.addEventListener("pointerup", onDockUp);
    window.addEventListener("pointercancel", onDockUp);
  }

  // ---------- loop ----------
  let lastT = performance.now() / 1000, lastW = 0;
  function frame() {
    requestAnimationFrame(frame);
    const t = performance.now() / 1000, dt = Math.min(.033, t - lastT); lastT = t;
    if (!root || !enabled) return;
    if (t - fsLastT > .4) { fsLastT = t; syncFs(); }
    if (document.hidden || fsOn) return;
    G.press *= Math.exp(-4 * dt);
    const w = panel.clientWidth;
    if (w !== lastW) { lastW = w; panel.classList.toggle("ytaf-narrow", w < 540); if (popOpen) placePop(); updateCur(); }
    updateRects();
    drawGlass(t);
    drawFx(t, dt);
    if (t - dlLastT > .4) { dlLastT = t; tickDL(t); }
  }

  // ---------- Multimedia ----------
  const I_MINUS = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M5 12h14"/></svg>`;
  let mmDDel = null, mmBusy = false, mmVid = "", mmEmpty = null;
  let mmV = "", mmThumb = ""; const mmA = new Set(), mmS = new Set();   // multimedia (multi-link)
  let rowMux = "", rowV = "", rowA = "", rowSub = "", rowThumb = "";    // baris tunggal (1 link)
  const mmRows = {}, mmSecs = {};
  const MM = { open: false, btn: null, row: "", kind: "", items: [], act: -1, raf: 0, multi: false };
  const MM_SECS = [["Video + Audio", ["merge", "muxed"]], ["Video", ["video"]], ["Audio", ["audio"]], ["Subtitles", ["sub"]], ["Thumbnails", ["thumb"]]];
  const MM_MIME = { srt: "application/x-subrip", vtt: "text/vtt", txt: "text/plain", xml: "application/xml" };

  const MM_SORT = { quality: f => (f.height || 0) * 100 + (f.fps || 0), size: f => f.clen || 0, bitrate: f => f.bitrate || 0, itag: f => -f.itag };
  const mmSorted = list => { const k = MM_SORT[sortBy] || MM_SORT.quality; return list.slice().sort((a, b) => k(b) - k(a)); };
  const mmVideos = () => (data && data.formats || []).filter(f => f.kind === "video");
  const mmMuxed  = () => (data && data.formats || []).filter(f => f.kind === "muxed");
  const mmAudios = () => (data && data.formats || []).filter(f => f.kind === "audio");
  const mmMuxedChoices = () => mmMuxed();          // dropdown khusus video+audio
  const mmVideoChoices = () => mmVideos();         // dropdown khusus video-only
  const mmVq = f => f.height ? f.height + "p" + (f.fps > 30 ? f.fps : "") : (f.quality || "?");
  const mmAq = f => br(f.averageBitrate || f.bitrate) + " " + FRIENDLY(f.acodec);
  function mmAudioChoices() {
    const all = mmAudios();
    const hasTrack = new Set(all.filter(f => f.trackId).map(f => f.itag));
    const list = all.filter(f => f.trackId || !hasTrack.has(f.itag));
    list.sort((a, b) => (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0) ||
      String(a.trackId || "").localeCompare(String(b.trackId || "")) ||
      (b.averageBitrate || b.bitrate || 0) - (a.averageBitrate || a.bitrate || 0));
    return list;
  }
  const mmSelAudios = () => mmAudioChoices().filter(f => mmA.has(fkey(f)))
    .sort((a, b) => (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0) || (b.averageBitrate || b.bitrate || 0) - (a.averageBitrate || a.bitrate || 0));
  const mmFind = row => row === "muxed" ? mmMuxedChoices().find(x => fkey(x) === rowMux)
    : row === "video" ? mmVideoChoices().find(x => fkey(x) === rowV)
    : mmAudioChoices().find(x => fkey(x) === rowA);
  const mmLbl = (btn, text) => { const l = btn && btn.querySelector(".ytaf-ddlbl"); if (l) l.textContent = text; };
  const mmQ = s => !q.trim() || String(s || "").toLowerCase().indexOf(q.trim().toLowerCase()) >= 0;
  const mmQvid = f => mmQ(mmVq(f) + " " + codecText(f) + " " + f.itag);
  const mmQaud = f => mmQ(mmAq(f) + " " + (f.track || "") + " " + f.itag);
  const mmQsub = e => mmQ((e.l ? e.l.name : e.c.name) + " " + (e.l ? e.l.lang : e.c.lang));
  const mmQthumb = t => mmQ(thumbQ(t) + " " + t.name + " " + t.ext + " " + t.w + "x" + t.h + " thumbnail");
  const mmFmt = f => (f.kind === "audio" ? "audio/" : "video/") + (f.container || "mp4");
  const mmClient = f => (variantOf(f) || {}).client || "?";
  const mmVarMark = v => !v || !v.url ? "—" : v.cipher ? "🔒" : (v.throttled || v.throttle) ? "🐌" : "";
  const mmVarTip = v => !v || !v.url ? "Tidak ada URL dari sumber ini — tidak bisa dipilih"
    : v.cipher ? "🔒 URL terenkripsi — perlu dekripsi signature dulu, sedikit lebih lambat"
    : (v.throttled || v.throttle) ? "🐌 URL kena throttle YouTube — unduhan bisa sangat lambat"
    : "URL langsung";
  const mmB64 = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); return btoa(s); };
  function mmVttToSrt(vtt) {
    const fix = t => {
      const m = t.trim().match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{2}).(\d{1,3})$/);
      if (!m) return null;
      return (m[1] || "0").padStart(2, "0") + ":" + m[2].padStart(2, "0") + ":" + m[3] + "," + (m[4] + "00").slice(0, 3);
    };
    const out = []; let n = 1;
    for (let b of String(vtt || "").replace(/\r/g, "").split(/\n{2,}/)) {
      b = b.trim();
      if (!b || /^(WEBVTT|NOTE|STYLE|REGION)/.test(b)) continue;
      const lines = b.split("\n");
      const ti = lines.findIndex(l => l.includes("-->"));
      if (ti < 0) continue;
      const sides = lines[ti].split("-->");
      const s = fix(sides[0]), e = fix((sides[1] || "").trim().split(/\s+/)[0]);
      if (!s || !e) continue;
      const text = lines.slice(ti + 1).join("\n").replace(/<[^>]*>/g, "")
        .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").trim();
      if (!text) continue;
      out.push(n++ + "\n" + s + " --> " + e + "\n" + text);
    }
    return out.join("\n\n") + "\n";
  }
  function mmVttToTxt(vtt) {
    return String(vtt || "").replace(/\r/g, "").split(/\n{2,}/).map(b => {
      const lines = b.trim().split("\n"); const ti = lines.findIndex(l => l.includes("-->"));
      if (ti < 0) return "";
      return lines.slice(ti + 1).join("\n").replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").trim();
    }).filter(Boolean).join("\n\n") + "\n";
  }

  // ---------- CSS baris multimedia ----------
  function mmCSS() {
    if (document.getElementById("ytaf-mm-css")) return;
    const st = document.createElement("style");
    st.id = "ytaf-mm-css";
    st.textContent = `
  #ytaf-root .ytaf-row.ytaf-mm{grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"info act"}
  #ytaf-root #ytaf-panel.ytaf-narrow .ytaf-row.ytaf-mm{grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"info act"}
  #ytaf-root .ytaf-mm .ytaf-info{display:flex;flex-direction:column;min-width:0}
  #ytaf-root .ytaf-mmtitle{margin:0 0 6px}
  #ytaf-root .ytaf-mm .ytaf-meta{margin-top:6px}
  #ytaf-root .ytaf-mm-sels{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0;max-width:100%}
  #ytaf-root .ytaf-mm-sels .ytaf-selwrap{min-width:0}
  #ytaf-root[dir="rtl"] .ytaf-mm-sels .ytaf-sel{padding:0 12px 0 24px}
  #ytaf-root[dir="rtl"] .ytaf-mm-sels .ytaf-selwrap::after{right:auto;left:10px}
  #ytaf-root .ytaf-mm-sels .ytaf-selwrap.dd-open::after{margin-top:-1px}
  #ytaf-root .ytaf-mm .ytaf-act{align-items:center}
  #ytaf-root .ytaf-opt.mm-mini{color:var(--acc)}
  #ytaf-root .ytaf-opt.mm-mini .ytaf-optico{color:currentColor}
  #ytaf-root .ytaf-opt.mm-grp{color:var(--acc);cursor:pointer}
  #ytaf-root .ytaf-opt.mm-grp .ytaf-optlbl{font-weight:600}
  #ytaf-root .ytaf-opt.mm-grp.part .ytaf-ck2{opacity:.55}
  #ytaf-root .ytaf-opt.mm-grp .ytaf-mark{font-variant-numeric:tabular-nums}
  #ytaf-root .ytaf-opt.mm-grp ~ .ytaf-opt.mm-grp{margin-top:4px;border-top:1px solid var(--hair2)}
  #ytaf-root #ytaf-mmdd{position:absolute;z-index:1150;min-width:132px;max-width:280px;max-height:min(300px,calc(100vh - 24px));overflow-y:auto;overscroll-behavior:contain;padding:6px;border-radius:16px;background:var(--popTint);border:1px solid var(--hair2);box-shadow:0 18px 50px rgba(0,0,0,.45),inset 0 1px 0 var(--edgeHi);backdrop-filter:blur(20px) saturate(1.4);-webkit-backdrop-filter:blur(20px) saturate(1.4);scrollbar-width:thin;scrollbar-color:var(--acc) transparent;opacity:0;visibility:hidden;transform:translateY(-4px) scale(.97);transform-origin:top left;transition:opacity .16s,transform .18s cubic-bezier(.22,1.2,.36,1),visibility .16s;pointer-events:none;outline:none}
  #ytaf-root #ytaf-mmdd.up{transform-origin:bottom left;transform:translateY(4px) scale(.97)}
  #ytaf-root #ytaf-mmdd.open{opacity:1;visibility:visible;transform:none;pointer-events:auto}
  #ytaf-root #ytaf-mmdd::-webkit-scrollbar{width:5px}
  #ytaf-root #ytaf-mmdd::-webkit-scrollbar-track{background:transparent}
  #ytaf-root #ytaf-mmdd::-webkit-scrollbar-thumb{background:linear-gradient(var(--acc),var(--acc2));border-radius:3px}
  `;
    document.head.appendChild(st);
  }

  // ---------- dropdown (single & multi) ----------
  function mmSetAct(i, scroll) {
    MM.act = i;
    for (let k = 0; k < mmDDel.children.length; k++) mmDDel.children[k].classList.toggle("act", k === i);
    mmDDel.setAttribute("aria-activedescendant", "ytaf-mmopt-" + i);
    if (scroll) { const el = mmDDel.children[i]; if (el) el.scrollIntoView({ block: "nearest" }); }
  }
  function mmPlace() {
    if (!MM.btn || !root) return;
    const r = MM.btn.getBoundingClientRect(), vr = root.getBoundingClientRect();
    mmDDel.style.minWidth = Math.max(132, r.width) + "px";
    mmDDel.style.maxWidth = Math.min(280, vr.width - 16) + "px";
    const w = mmDDel.offsetWidth, h = mmDDel.offsetHeight;
    const left = Math.min(Math.max(r.left, vr.left + 8), vr.right - w - 8);
    const below = vr.bottom - r.bottom - 14, above = r.top - vr.top - 14;
    let up = false, top;
    if (h <= below) top = r.bottom + 6;
    else if (h <= above || above > below) { top = r.top - h - 6; up = true; }
    else top = vr.bottom - h - 8;
    top = Math.min(Math.max(top, vr.top + 8), vr.bottom - h - 8);
    mmDDel.classList.toggle("up", up);
    mmDDel.style.left = (left - vr.left) + "px";
    mmDDel.style.top = (top - vr.top) + "px";
  }
  function mmSyncGrps(items) {
    for (const h of items) {
      if (h.act !== "grp") continue;
      const mem = items.filter(x => x.grp === h.grp && x.value);
      const n = mem.reduce((t, x) => t + (x.sel ? 1 : 0), 0);
      h.sel = mem.length > 0 && n === mem.length;
      h.part = n > 0 && !h.sel;
      h.mark = n + "/" + mem.length;
    }
  }
  function mmSubItems(selSet, single) {
    const se = subEntries();
    if (!se.orig.length && !se.tl.length) return [];
    const isSel = k => single ? k === selSet : selSet.has(k);
    const pickTip = single ? "" : "\nKlik untuk pilih / batal pilih";
    const grpTip = single ? "" : "\nKlik: pilih semua / hapus semua seleksi grup ini";
    let items = [{ act: "grp", grp: "orig", label: "Terjemahan Asli", tip: "Subtitle asli video ini · " + se.orig.length + " bahasa" + grpTip }]
      .concat(se.orig.filter(mmQsub).map(e => ({ value: e.key, grp: "orig", label: e.c.name + (e.c.lang ? " (" + e.c.lang + ")" : ""), mark: e.c.kind === "asr" ? "auto" : "", sel: isSel(e.key),
        tip: (e.c.kind === "asr" ? "Auto-generated (ASR) oleh YouTube" : "Subtitle manual dari kreator") + "\nBahasa: " + e.c.name + (e.c.lang ? " (" + e.c.lang + ")" : "") + pickTip })));
    const tl = se.tl.filter(mmQsub);
    if (tl.length) {
      items.push({ act: "grp", grp: "tl", label: "Terjemahan Otomatis", tip: "Terjemahan mesin YouTube · " + se.tl.length + " bahasa" + grpTip });
      for (const e of tl) items.push({ value: e.key, grp: "tl", label: e.l.name + " (" + e.l.lang + ")", mark: "auto", sel: isSel(e.key),
        tip: "Terjemahan otomatis YouTube (tlang=" + e.l.lang + ")\nBahasa tujuan: " + e.l.name + "\nSumber: " + e.src.name + pickTip });
    }
    mmSyncGrps(items);
    return items.filter(x => x.act === "grp" ? items.some(y => y.grp === x.grp && y.value) : true);
  }
  function mmSrcItems(f) {
    if (!f) return [];
    const cur = mmClient(f);
    return (f.variants || []).map(x => ({ value: x.client, label: x.client, mark: mmVarMark(x), sel: x.client === cur, disabled: !x.url, tip: mmVarTip(x) }));
  }
  function mmOpen(btn) {
    const [row, kind] = btn.dataset.mm.split(":");
    mmDDel.style.maxHeight = "";
    let items = [], multi = false, label = "Pilihan";
    if (row === "merge" && kind === "v") { label = "Pilih video"; items = mmSorted(mmVideos()).filter(mmQvid).map(f => ({ value: fkey(f), label: mmVq(f) + " · " + FRIENDLY(f.vcodec) + " · #" + f.itag, mark: size(f.clen), sel: fkey(f) === mmV, tip: "Hanya video (tanpa audio)\n" + mmVq(f) + " · " + FRIENDLY(f.vcodec) + " · itag " + f.itag + "\nUkuran ≈ " + size(f.clen) })); }
    else if (row === "merge" && kind === "a") { multi = true; label = "Pilih audio (multi)"; items = mmSorted(mmAudioChoices()).filter(mmQaud).map(f => ({ value: fkey(f), label: mmAq(f) + " · #" + f.itag + (f.track ? " · " + f.track + (f.isDefault ? " ★" : "") : ""), mark: size(f.clen), sel: mmA.has(fkey(f)), tip: "Hanya audio\n" + mmAq(f) + " · itag " + f.itag + (f.track ? "\nBahasa: " + f.track + (f.isDefault ? " (default ★)" : "") : "") + "\nUkuran ≈ " + size(f.clen) })); }
    else if (row === "merge" && kind === "s") { multi = true; label = "Pilih subtitle (multi)"; items = mmSubItems(mmS, false); if (subEntries().tl.length) mmDDel.style.maxHeight = "min(420px,calc(100vh - 24px))"; }
    else if (row === "merge" && kind === "t") { label = "Pilih thumbnail (cover)"; items = [{ value: "", label: "Tanpa thumbnail", sel: !mmThumb, tip: "Thumbnail tidak ikut digabung ke file hasil" }].concat(thumbEntries().filter(t => t.ext === "jpg").filter(mmQthumb).map(t => ({ value: t.key, label: thumbQ(t) + " · " + t.w + "×" + t.h + " · " + t.name, mark: t.ok === false ? "404" : "JPG", sel: t.key === mmThumb, disabled: t.ok === false, tip: "Gambar sampul video (.jpg)\n" + t.name + ".jpg · " + t.w + "×" + t.h + (t.ok === false ? "\nTidak tersedia untuk video ini (404)" : "\nIkut digabung ke file sebagai cover (attached_pic)") + "\nCover MP4 harus JPG — versi WEBP ada di baris Thumbnails" }))); }
    else if (row === "thumb" && kind === "q") { label = "Pilih kualitas thumbnail"; items = thumbEntries().filter(mmQthumb).map(t => ({ value: t.key, label: thumbQ(t) + " · " + t.w + "×" + t.h + " · " + t.name + " · " + thumbFmt(t), mark: t.ok === false ? "404" : "", sel: t.key === rowThumb, disabled: t.ok === false, tip: "Thumbnail video (." + t.ext + ")\n" + t.name + "." + t.ext + " · " + t.w + "×" + t.h + (t.ok === false ? "\nTidak tersedia untuk video ini (404)" : "\nDiunduh versi ." + t.ext + " asli dari i.ytimg.com") })); }
    else if (row === "muxed" && kind === "q") { label = "Pilih video+audio"; items = mmSorted(mmMuxedChoices()).filter(mmQvid).map(f => ({ value: fkey(f), label: mmVq(f) + " · " + codecText(f) + " · #" + f.itag, mark: size(f.clen), sel: fkey(f) === rowMux, tip: "Video+Audio bawaan\n" + mmVq(f) + " · " + codecText(f) + " · itag " + f.itag + "\nUkuran ≈ " + size(f.clen) })); }
    else if (row === "video" && kind === "q") { label = "Pilih kualitas video"; items = mmSorted(mmVideoChoices()).filter(mmQvid).map(f => ({ value: fkey(f), label: mmVq(f) + " · " + FRIENDLY(f.vcodec) + " · #" + f.itag, mark: size(f.clen), sel: fkey(f) === rowV, tip: "Hanya video (tanpa audio)\n" + mmVq(f) + " · " + FRIENDLY(f.vcodec) + " · itag " + f.itag + "\nUkuran ≈ " + size(f.clen) })); }
    else if (row === "audio" && kind === "q") { label = "Pilih audio"; items = mmSorted(mmAudioChoices()).filter(mmQaud).map(f => ({ value: fkey(f), label: mmAq(f) + " · #" + f.itag + (f.track ? " · " + f.track + (f.isDefault ? " ★" : "") : ""), mark: size(f.clen), sel: fkey(f) === rowA, tip: "Hanya audio\n" + mmAq(f) + " · itag " + f.itag + (f.track ? "\nBahasa: " + f.track + (f.isDefault ? " (default ★)" : "") : "") + "\nUkuran ≈ " + size(f.clen) })); }
    else if (kind === "src") { label = "Sumber URL"; items = mmSrcItems(mmFind(row)); }
    else if (row === "sub" && kind === "lang") { label = "Pilih bahasa subtitle"; items = mmSubItems(rowSub, true); if (subEntries().tl.length) mmDDel.style.maxHeight = "min(420px,calc(100vh - 24px))"; }
    else if (row === "sub" && kind === "fmt") { label = "Format subtitle"; items = SUBFMT_OPTS.map(([value, lbl]) => ({ value, label: lbl, sel: value === subFmt, tip: SUBFMT_TIP[value] })); }
    if (!items.length) return;
    closeDD(false);
    MM.open = true; MM.btn = btn; MM.row = row; MM.kind = kind; MM.items = items; MM.multi = multi;
    MM.act = Math.max(0, items.findIndex(i => i.sel));
    mmDDel.setAttribute("aria-multiselectable", multi ? "true" : "false");
    mmDDel.setAttribute("aria-label", label);
    mmDDel.innerHTML = items.map((it, i) =>
      `<button type="button" role="option" id="ytaf-mmopt-${i}" class="ytaf-opt${i === MM.act ? " act" : ""}${it.sel ? " sel" : ""}${it.act ? " mm-mini" : ""}${it.act === "grp" ? " mm-grp" : ""}${it.part ? " part" : ""}" data-mm-opt="${i}" aria-selected="${it.sel ? "true" : "false"}"${it.disabled ? " disabled" : ""}${it.tip ? ` title="${esc(it.tip)}"` : ""}>` +
      (it.icon ? `<span class="ytaf-optico">${it.icon}</span>` : `<span class="ytaf-ck2">${it.act === "grp" && !it.sel ? I_MINUS : I_CHECK}</span>`) +
      `<span class="ytaf-optlbl">${esc(it.label)}</span>` +
      (it.mark ? `<span class="ytaf-mark">${esc(it.mark)}</span>` : "") + `</button>`).join("");
    btn.setAttribute("aria-expanded", "true");
    const wrap = btn.closest(".ytaf-selwrap"); if (wrap) wrap.classList.add("dd-open");
    mmPlace();
    mmDDel.classList.add("open");
    mmDDel.focus({ preventScroll: true });
    const a = mmDDel.children[MM.act]; if (a) a.scrollIntoView({ block: "nearest" });
  }
  function mmClose(refocus = true) {
    if (!MM.open) return;
    MM.open = false;
    mmDDel.classList.remove("open");
    if (MM.btn) {
      MM.btn.setAttribute("aria-expanded", "false");
      const w = MM.btn.closest(".ytaf-selwrap"); if (w) w.classList.remove("dd-open");
      if (refocus && MM.btn.isConnected) MM.btn.focus({ preventScroll: true });
    }
    MM.btn = null; MM.items = [];
    if (MM.raf) { cancelAnimationFrame(MM.raf); MM.raf = 0; }
  }
  function mmSyncOpt(k) {
    const el = mmDDel.children[k], it = MM.items[k]; if (!el || !it) return;
    el.classList.toggle("sel", !!it.sel);
    el.setAttribute("aria-selected", it.sel ? "true" : "false");
    if (it.act === "grp") {
      el.classList.toggle("part", !!it.part);
      const ck = el.querySelector(".ytaf-ck2"); if (ck) ck.innerHTML = it.sel ? I_CHECK : I_MINUS;
      const mk = el.querySelector(".ytaf-mark"); if (mk) mk.textContent = it.mark || "";
    }
  }
  function mmChoose(i) {
    const it = MM.items[i]; if (!it || it.disabled) return;
    const row = MM.row, kind = MM.kind;
    if (row === "merge") {
      if (kind === "v") { mmV = it.value; MM.items.forEach((x, k) => { x.sel = x === it; mmSyncOpt(k); }); mmClose(); mmUpdateMerge(); return; }
      if (kind === "a") {
        const f = mmAudioChoices().find(x => fkey(x) === it.value); if (!f) return;
        if (mmA.has(it.value)) mmA.delete(it.value);
        else { for (const k of [...mmA]) { const o = mmAudioChoices().find(x => fkey(x) === k); if (o && (o.trackId || "") === (f.trackId || "")) mmA.delete(k); } mmA.add(it.value); }
        MM.items.forEach((x, k) => { x.sel = mmA.has(x.value); mmSyncOpt(k); }); mmUpdateMerge(); return;
      }
      if (kind === "t") { mmThumb = it.value; MM.items.forEach((x, k) => { x.sel = x === it; mmSyncOpt(k); }); mmClose(); mmUpdateMerge(); return; }
      if (it.act === "grp") { const mem = MM.items.filter(x => x.grp === it.grp && x.value); const all = mem.length > 0 && mem.every(x => mmS.has(x.value)); mem.forEach(x => all ? mmS.delete(x.value) : mmS.add(x.value)); }
      else mmS.has(it.value) ? mmS.delete(it.value) : mmS.add(it.value);
      MM.items.forEach(x => { if (x.value) x.sel = mmS.has(x.value); });
      mmSyncGrps(MM.items); MM.items.forEach((x, k) => mmSyncOpt(k)); mmUpdateMerge(); return;
    }
    if (kind === "src") { const f = mmFind(row); if (f) sel[fkey(f)] = it.value; mmClose(); mmUpdateSingle(row); return; }
    if (row === "muxed") { rowMux = it.value; mmClose(); mmUpdateSingle("muxed"); return; }
    if (row === "video") { rowV = it.value; mmClose(); mmUpdateSingle("video"); return; }
    if (row === "audio") { rowA = it.value; mmClose(); mmUpdateSingle("audio"); return; }
    if (row === "thumb") { rowThumb = it.value; thumbAuto = false; mmClose(); mmUpdateThumb(); return; }
    if (row === "sub" && kind === "lang") {
      if (it.act === "grp") { const mem = MM.items.filter(x => x.grp === it.grp && x.value); if (mem.length) rowSub = mem[0].value; }
      else rowSub = it.value;
      mmClose(); mmUpdateSub(); return;
    }
    if (row === "sub" && kind === "fmt") { subFmt = it.value; try { localStorage.setItem("yt-af-subfmt", it.value); } catch (e) {} mmClose(); mmUpdateSub(); return; }
  }
  function mmKey(e) {
    const n = MM.items.length; if (!n) return;
    const step = d => mmSetAct((MM.act + d + n) % n, true);
    if (e.key === "ArrowDown") { e.preventDefault(); step(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); step(-1); }
    else if (e.key === "Home") { e.preventDefault(); mmSetAct(0, true); }
    else if (e.key === "End") { e.preventDefault(); mmSetAct(n - 1, true); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); mmChoose(MM.act); }
    else if (e.key === "Tab" || e.key === "Escape") { e.preventDefault(); mmClose(); }
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const c = e.key.toLowerCase();
      for (let k = 1; k <= n; k++) { const i = (MM.act + k) % n; if (MM.items[i].label.toLowerCase().indexOf(c) === 0) { mmSetAct(i, true); break; } }
    }
  }
  function mmHover(e) { const b = e.target.closest(".ytaf-opt"); if (!b) return; const i = +b.dataset.mmOpt; if (i !== MM.act) mmSetAct(i, false); }
  function mmScroll() {
    if (!MM.open || MM.raf) return;
    MM.raf = requestAnimationFrame(() => {
      MM.raf = 0;
      if (!MM.open) return;
      if (!MM.btn || !MM.btn.isConnected) return mmClose(false);
      if (panel && panel.dataset.view !== "list") return mmClose(false);
      const r = MM.btn.getBoundingClientRect(), vr = root.getBoundingClientRect();
      if (r.bottom < vr.top || r.top > vr.bottom) return mmClose(false);
      if (panel) { const pr = panel.getBoundingClientRect(), cy = r.top + r.height / 2; if (cy < pr.top || cy > pr.bottom) return mmClose(false); }
      mmPlace();
    });
  }

  // ---------- bangun baris & grup ----------
  const mmDD = (row, kind, lbl) => '<span class="ytaf-selwrap"><button type="button" class="ytaf-sel ytaf-ddbtn" data-mm="' + row + ':' + kind + '" aria-haspopup="listbox" aria-expanded="false"><span class="ytaf-ddlbl">' + lbl + '</span></button></span>';
  const mmIB = (row, kind, ico, tip) => '<button type="button" class="ytaf-ib" data-mm="' + row + ':' + kind + '" title="' + tip + '">' + ico + '</button>';
  function mmRowEl(row) {
    const el = document.createElement("div");
    el.className = "ytaf-row ytaf-mm";
    el.dataset.mmRow = row;
    const sels = row === "merge" ? mmDD("merge", "v", "Video") + mmDD("merge", "a", "Audio") + mmDD("merge", "s", "Subtitle") + mmDD("merge", "t", "Thumbnail")
      : row === "sub" ? mmDD("sub", "lang", "Bahasa") + mmDD("sub", "fmt", "SRT")
      : row === "thumb" ? mmDD("thumb", "q", "Kualitas")
      : mmDD(row, "q", row === "audio" ? "Audio" : "Kualitas") + mmDD(row, "src", "Sumber");
    const acts = row === "merge" ? mmIB("merge", "go", I_DL, "Unduh & Gabung (.mp4)")
      : mmIB(row, "copy", I_COPY, "Salin URL") + mmIB(row, "open", I_OPEN, "Buka di tab baru") + mmIB(row, "dl", I_DL, "Unduh");
    el.innerHTML =
      '<div class="ytaf-info">' +
        '<div class="ytaf-meta ytaf-mmtitle"></div>' +
        '<div class="ytaf-mm-sels">' + sels + '</div>' +
        '<div class="ytaf-meta"></div>' +
      '</div>' +
      '<div class="ytaf-act">' + acts + '</div>';
    el.addEventListener("click", ev => {
      const b = ev.target.closest("[data-mm]"); if (!b || !el.contains(b)) return;
      const [r, kind] = b.dataset.mm.split(":");
      if (kind === "go") return mmGo();
      if (kind === "copy" || kind === "open" || kind === "dl") return mmAct(r, kind);
      if (MM.open && MM.btn === b) mmClose();
      else { mmClose(false); mmOpen(b); }
    });
    el.addEventListener("keydown", ev => {
      const b = ev.target.closest && ev.target.closest(".ytaf-ddbtn"); if (!b) return;
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { ev.preventDefault(); if (!MM.open || MM.btn !== b) { mmClose(false); mmOpen(b); } }
    });
    return el;
  }
  function mmBuild() {
    if (mmRows.merge) return;
    mmCSS();
    for (const r of ["merge", "muxed", "video", "audio", "sub", "thumb"]) mmRows[r] = mmRowEl(r);
    mmRows.merge.title = "Di gabungkan dengan ffmpeg.wasm";
    for (const [label, rows] of MM_SECS) {
      const sec = document.createElement("section");
      sec.className = "ytaf-sec"; sec.dataset.label = label;
      sec.innerHTML = "<h3>" + esc(label) + "<b>0</b></h3>";
      for (const r of rows) sec.appendChild(mmRows[r]);
      mmSecs[label] = sec;
    }
    mmEmpty = document.createElement("div");
    mmEmpty.className = "ytaf-dlempty";
    mmEmpty.innerHTML = I_DL + "<div>Tidak ada format yang cocok</div>";
    mmDDel = document.createElement("div");
    mmDDel.id = "ytaf-mmdd"; mmDDel.tabIndex = -1; mmDDel.setAttribute("role", "listbox");
    mmDDel.addEventListener("click", ev => { const b = ev.target.closest("[data-mm-opt]"); if (b) mmChoose(+b.dataset.mmOpt); });
    mmDDel.addEventListener("keydown", mmKey);
    mmDDel.addEventListener("mousemove", mmHover);
    document.addEventListener("pointerdown", ev => {
      if (MM.open && !ev.composedPath().includes(mmDDel) && !ev.composedPath().includes(MM.btn)) mmClose(false);
    }, true);
    document.addEventListener("scroll", mmScroll, true);
    window.addEventListener("resize", () => { if (MM.open) mmClose(false); });
  }
  const mmBtn = (row, kind) => mmRows[row] && mmRows[row].querySelector('[data-mm="' + row + ':' + kind + '"]');
  const mmMeta = row => mmRows[row] && mmRows[row].querySelector(".ytaf-mm-sels + .ytaf-meta");
  const mmTitle = row => mmRows[row] && mmRows[row].querySelector(".ytaf-mmtitle");

  // ---------- penomoran header ----------
  function mmGroupCount(label) {
    const sec = mmSecs[label]; if (!sec) return 0;
    return sec.querySelectorAll(".ytaf-row.ytaf-mm:not([hidden])").length;
  }
  function mmSetCount(label, n) {
    const sec = mmSecs[label]; if (!sec) return;
    const b = sec.querySelector("h3 b"); if (!b) return;
    b.textContent = n;
  }

  // ---------- header sticky ----------
  function mmUpdateCur() {
    const cur = root && root.querySelector("#ytaf-cur");
    if (!cur || !tbl) return;
    const top = tbl.getBoundingClientRect().top;
    let h3 = null;
    for (const s of tbl.querySelectorAll("section.ytaf-sec:not([hidden]) h3"))
      if (s.getBoundingClientRect().bottom <= top) h3 = s;
    cur.hidden = !h3;
    if (!h3) { cur.dataset.key = ""; return; }
    if (cur.dataset.key !== h3.innerHTML) {
      cur.dataset.key = h3.innerHTML;
      cur.innerHTML = h3.innerHTML;
      if (!RM) { cur.classList.remove("ytaf-swap"); void cur.offsetWidth; cur.classList.add("ytaf-swap"); }
    }
  }
  updateCur = mmUpdateCur;

  // ---------- update tampilan per baris ----------
  function mmUpdateMerge() {
    const el = mmRows.merge; if (!el || !data) return;
    const v = mmVideos().find(f => fkey(f) === mmV);
    const as = mmSelAudios(), a0 = as[0];
    const th = mmThumb ? thumbEntries().find(t => t.key === mmThumb && t.ext === "jpg") : null;
    mmTitle("merge").textContent = data.title || ""; mmTitle("merge").title = data.title || "";
    mmBtn("merge", "s").closest(".ytaf-selwrap").hidden = !(data.captions || []).length;
    mmLbl(mmBtn("merge", "v"), v ? "Video · " + mmVq(v) : "Video");
    mmLbl(mmBtn("merge", "a"), as.length ? "Audio · " + as.length : "Audio");
    mmLbl(mmBtn("merge", "s"), mmS.size ? "Subtitle · " + mmS.size : "Subtitle");
    mmLbl(mmBtn("merge", "t"), th ? "Thumbnail · " + thumbQ(th) + (th.ok === false ? " (404)" : "") : "Thumbnail");
    mmBtn("merge", "v").title = "Video — pilih 1" + (v ? " · " + FRIENDLY(v.vcodec) + " · " + size(v.clen) : "");
    mmBtn("merge", "a").title = "Audio — 1 kualitas per bahasa" + (as.length ? "\n" + as.map(f => mmAq(f) + (f.track ? " · " + f.track : "")).join("\n") : "");
    mmBtn("merge", "s").title = "Subtitle — pilih banyak";
    mmBtn("merge", "t").title = "Thumbnail — pilih 1 (ikut merge sebagai cover)" + (th ? "\n" + th.name + ".jpg · " + thumbQ(th) + " · " + th.w + "×" + th.h + (th.ok === false ? "\nTidak tersedia untuk video ini (404)" : "") : "\nTanpa thumbnail — tidak ikut digabung");
    const tot = (v && v.clen || 0) + as.reduce((t, f) => t + (f.clen || 0), 0);
    const cov = th && th.ok !== false ? " · cover JPG" : "";
    mmMeta("merge").textContent = data.isLive ? "Live stream tidak bisa diunduh"
      : v && a0 ? "≈ " + size(tot) + " · " + as.length + " audio · " + mmS.size + " subtitle" + cov + " · " + FRIENDLY(v.vcodec) + " + " + FRIENDLY(a0.acodec) + " → MP4"
      : "Pilih video & audio dulu";
    mmMeta("merge").title = data.isLive ? "Live stream tidak bisa diunduh"
      : !(v && a0) ? "Pilih video & audio dulu\nDi gabungkan dengan ffmpeg.wasm\nUnduh & Gabung (.mp4)"
      : "Di gabungkan dengan ffmpeg.wasm\n"
        + "Video · " + mmVq(v) + " · " + FRIENDLY(v.vcodec) + " · itag " + v.itag + " · Ukuran ≈ " + size(v.clen) + "\n"
        + "Audio · " + as.length + " bahasa\n"
        + as.map(f => "  • " + mmAq(f) + (f.track ? " · " + f.track + (f.isDefault ? " (default ★)" : "") : "") + " · itag " + f.itag + " · Ukuran ≈ " + size(f.clen)).join("\n") + "\n"
        + "Subtitle · " + mmS.size + " bahasa\n"
        + "Thumbnail · " + (th && th.ok !== false ? th.name + ".jpg · " + thumbQ(th) + " → cover (attached_pic)" : "tanpa") + "\n"
        + "Ukuran ≈ " + size(tot) + " → MP4";
    const ok = !!(v && a0 && !data.isLive && !mmBusy);
    const go = mmBtn("merge", "go");
    go.classList.toggle("ytaf-busy", !ok); go.disabled = !ok;
    go.title = ok ? "Unduh & Gabung (.mp4)" : data.isLive ? "Live stream tidak bisa diunduh" : "Pilih video & audio dulu";
  }

  function mmUpdateSingle(row) {
    const el = mmRows[row]; if (!el || !data) return;
    mmTitle(row).textContent = data.title || ""; mmTitle(row).title = data.title || "";
    const f = mmFind(row);
    const qBtn = mmBtn(row, "q"), srcBtn = mmBtn(row, "src"), srcWrap = srcBtn.closest(".ytaf-selwrap");
    if (row === "audio") mmLbl(qBtn, f ? mmAq(f) + (f.track ? " · " + f.track : "") : "Audio");
    else mmLbl(qBtn, f ? mmVq(f) + " · " + FRIENDLY(f.vcodec) : "Kualitas");
    const kindTip = row === "muxed" ? "Video+Audio bawaan"
      : row === "video" ? "Hanya video (tanpa audio)"
      : "Hanya audio";
    const qDetail = !f ? "" : "\n" + (row === "audio" ? mmAq(f) : mmVq(f) + " · " + (row === "muxed" ? codecText(f) : FRIENDLY(f.vcodec))) + " · itag " + f.itag
      + (row === "audio" && f.track ? "\nBahasa: " + f.track + (f.isDefault ? " (default ★)" : "") : "")
      + "\nUkuran ≈ " + size(f.clen);
    qBtn.title = kindTip + " — pilih 1" + qDetail;
    const hasVar = !!(f && (f.variants || []).length);
    srcWrap.hidden = !hasVar;
    if (hasVar) {
      const v = variantOf(f), mk = mmVarMark(v);
      mmLbl(srcBtn, mmClient(f) + (mk ? " " + mk : ""));
      srcBtn.title = "Sumber URL: " + mmClient(f) + "\n" + mmVarTip(v);
    }
    mmMeta(row).textContent = !f ? "Pilih " + (row === "audio" ? "audio" : "kualitas") + " dulu"
      : data.isLive ? "Live stream tidak bisa diunduh"
      : codecText(f) + " · ≈ " + size(f.clen) + " · #" + f.itag + (row === "muxed" ? " · video + audio" : row === "video" ? " · hanya video" : "");
    mmMeta(row).title = !f ? (row === "audio" ? "Pilih audio dulu" : "Pilih kualitas dulu")
      : data.isLive ? "Live stream tidak bisa diunduh"
      : kindTip + qDetail + (hasVar ? "\nSumber: " + mmClient(f) : "");
    const ok = !!(f && !data.isLive);
    for (const k of ["copy", "open", "dl"]) { const b = mmBtn(row, k); b.disabled = !ok; b.classList.toggle("ytaf-busy", k === "dl" && !ok); }
  }

  function mmUpdateSub() {
    const el = mmRows.sub; if (!el || !data) return;
    mmTitle("sub").textContent = data.title || ""; mmTitle("sub").title = data.title || "";
    const se = subEntries();
    const e = se.orig.find(x => x.key === rowSub) || se.tl.find(x => x.key === rowSub);
    const langBtn = mmBtn("sub", "lang"), fmtBtn = mmBtn("sub", "fmt");
    mmLbl(langBtn, e ? (e.l ? e.l.name : e.c.name) : "Bahasa");
    mmLbl(fmtBtn, (SUBFMT_OPTS.find(o => o[0] === subFmt) || ["", "SRT"])[1]);
    const srcTip = !e ? "" : "\n" + (e.l ? "Terjemahan otomatis · sumber " + e.src.name
      : (e.c.kind === "asr" ? "Auto-generated (ASR) oleh YouTube" : "Subtitle manual dari kreator"));
    langBtn.title = "Pilih bahasa subtitle" + (!e ? "" : "\n" + (e.l ? e.l.name + " (" + e.l.lang + ")" : e.c.name + (e.c.lang ? " (" + e.c.lang + ")" : "")) + srcTip);
    fmtBtn.title = "Format subtitle — pilih 1\n" + (SUBFMT_TIP[subFmt] || "");
    mmMeta("sub").textContent = !e ? "Pilih bahasa dulu"
      : (e.l ? "Terjemahan otomatis · sumber " + e.src.name : (e.c.kind === "asr" ? "Auto-generated (ASR)" : "Subtitle asli")) + " · " + subFmt.toUpperCase();
    mmMeta("sub").title = !e ? "Pilih bahasa subtitle dulu"
      : (e.l ? "Terjemahan otomatis YouTube (tlang=" + e.l.lang + ")\nBahasa tujuan: " + e.l.name + "\nSumber: " + e.src.name
             : (e.c.kind === "asr" ? "Auto-generated (ASR) oleh YouTube" : "Subtitle manual dari kreator") + "\nBahasa: " + e.c.name + (e.c.lang ? " (" + e.c.lang + ")" : ""))
        + "\nFormat subtitle: " + subFmt.toUpperCase() + " — " + (SUBFMT_TIP[subFmt] || "");
    const ok = !!e;
    for (const k of ["copy", "open", "dl"]) { const b = mmBtn("sub", k); b.disabled = !ok; b.classList.toggle("ytaf-busy", k === "dl" && !ok); }
  }
  function mmUpdateThumb() {
    const el = mmRows.thumb; if (!el || !data) return;
    mmTitle("thumb").textContent = data.title || ""; mmTitle("thumb").title = data.title || "";
    const t = thumbEntries().find(x => x.key === rowThumb);
    const qBtn = mmBtn("thumb", "q");
    mmLbl(qBtn, t ? thumbQ(t) + " · " + t.w + "×" + t.h + " · " + thumbFmt(t) + (t.ok === false ? " (404)" : "") : "Kualitas");
    qBtn.title = "Thumbnail — pilih 1 (.jpg / .webp)" + (t ? "\n" + t.name + "." + t.ext + " · " + t.w + "×" + t.h + (t.ok === false ? "\nTidak tersedia untuk video ini (404)" : "") : "");
    mmMeta("thumb").textContent = !t ? "Pilih kualitas dulu"
      : t.ok === false ? "Tidak tersedia untuk video ini (404)"
      : thumbFmt(t) + " · " + t.w + "×" + t.h + " · " + t.name + "." + t.ext;
    mmMeta("thumb").title = !t ? "Pilih kualitas thumbnail dulu"
      : "Thumbnail video (." + t.ext + ")\n" + t.name + "." + t.ext + " · " + t.w + "×" + t.h + (t.ok === false ? "\nTidak tersedia untuk video ini (404)" : "\nDiunduh versi ." + t.ext + " asli dari i.ytimg.com");
    const ok = !!(t && t.ok !== false);
    for (const k of ["copy", "open", "dl"]) { const b = mmBtn("thumb", k); b.disabled = !ok; b.classList.toggle("ytaf-busy", k === "dl" && !ok); }
  }
  function mmUpdateAll() { mmUpdateMerge(); mmUpdateSingle("muxed"); mmUpdateSingle("video"); mmUpdateSingle("audio"); mmUpdateSub(); mmUpdateThumb(); }

  // ---------- sinkron pilihan saat data berubah ----------
  function mmSync() {
    mmClose(false);
    if (!data) return;
    const se = subEntries();
    const validS = new Set([...se.orig.map(e => e.key), ...se.tl.map(e => e.key)]);
    const mx = mmMuxedChoices(), vs = mmVideos(), as = mmAudioChoices(), ths = thumbEntries();
    if (data.videoId !== mmVid) {
      mmVid = data.videoId;
      mmV = vs.length ? fkey(mmSorted(vs)[0]) : "";
      mmA.clear(); mmS.clear(); mmThumb = "";
      const p = as.find(f => f.itag === 140 && f.isDefault) || as.find(f => f.isDefault) || as[0];
      if (p) mmA.add(fkey(p));
      rowMux = mx.length ? fkey(mmSorted(mx)[0]) : "";
      rowV = vs.length ? fkey(mmSorted(vs)[0]) : "";
      rowA = p ? fkey(p) : "";
      rowSub = se.orig.length ? se.orig[0].key : (se.tl.length ? se.tl[0].key : "");
      rowThumb = ths.length ? ths[0].key : "";
    } else {
      if (!mx.some(f => fkey(f) === rowMux)) rowMux = mx.length ? fkey(mmSorted(mx)[0]) : "";
      if (!vs.some(f => fkey(f) === mmV)) mmV = vs.length ? fkey(mmSorted(vs)[0]) : "";
      for (const k of [...mmA]) if (!as.some(f => fkey(f) === k)) mmA.delete(k);
      for (const k of [...mmS]) if (!validS.has(k)) mmS.delete(k);
      if (!vs.some(f => fkey(f) === rowV)) rowV = vs.length ? fkey(mmSorted(vs)[0]) : "";
      if (!as.some(f => fkey(f) === rowA)) rowA = as.length ? fkey(as[0]) : "";
      if (!validS.has(rowSub)) rowSub = se.orig.length ? se.orig[0].key : (se.tl.length ? se.tl[0].key : "");
      if (!ths.some(t => t.key === rowThumb)) rowThumb = ths.length ? ths[0].key : "";
      if (mmThumb && !ths.some(t => t.key === mmThumb && t.ext === "jpg")) mmThumb = "";
    }
  }

  // ---------- render list ----------
  function mmVisible(row) {
    if (!data) return false;
    const kf = kindFilter, hasQ = !!q.trim();
    if (row === "merge") return (kf === "all" || kf === "muxed") && !hasQ && mmVideos().length && mmAudios().length;
    if (row === "muxed") return (kf === "all" || kf === "muxed") && mmMuxedChoices().some(mmQvid);
    if (row === "video") return (kf === "all" || kf === "video") && mmVideoChoices().some(mmQvid);
    if (row === "audio") return (kf === "all" || kf === "audio") && mmAudioChoices().some(mmQaud);
    if (row === "sub") {
      if (kf !== "all" && kf !== "subtitle") return false;
      const se = subEntries();
      return se.orig.some(mmQsub) || se.tl.some(mmQsub);
    }
    if (row === "thumb") return (kf === "all" || kf === "thumbnail") && thumbEntries().some(mmQthumb);
    return false;
  }
  function mmTotal() {
    if (!tbl) return;
    const n = tbl.querySelectorAll("section.ytaf-sec:not([hidden]) .ytaf-row.ytaf-mm:not([hidden])").length;
    const b = tog && tog.querySelector("b"); if (b) b.textContent = n;
  }
  function mmRenderList() {
    mmClose(false);
    if (!tbl) return;
    mmSync();
    mmBuild();
    if (mmDDel.parentElement !== root) root.appendChild(mmDDel);
    if (!data) {
      for (const k in mmSecs) if (mmSecs[k].parentElement) mmSecs[k].remove();
      if (mmEmpty.parentElement) mmEmpty.remove();
      mmTotal(); mmUpdateCur(); return;
    }
    let any = false;
    for (const [label, rows] of MM_SECS) {
      const sec = mmSecs[label];
      let secAny = false;
      for (const r of rows) {
        const el = mmRows[r], show = mmVisible(r), wasHidden = el.hidden;
        el.hidden = !show;
        if (show) {
          secAny = true; any = true;
          if (wasHidden && !RM) { el.classList.remove("ytaf-anim"); void el.offsetWidth; el.classList.add("ytaf-anim"); }
        }
      }
      sec.hidden = !secAny;
      mmSetCount(label, mmGroupCount(label));
      if (secAny) tbl.appendChild(sec); else if (sec.parentElement) sec.remove();
    }
    if (!any) { if (mmEmpty.parentElement !== tbl) tbl.appendChild(mmEmpty); }
    else if (mmEmpty.parentElement) mmEmpty.remove();
    mmUpdateAll();
    mmTotal();
    mmUpdateCur();
  }
  renderList = mmRenderList;

  // ---------- aksi baris tunggal: copy / open / download ----------
  function mmSubUrl(e, fmt) {
    const base = e.l ? setQParam(e.src.baseUrl, "tlang", e.l.lang) : e.c.baseUrl;
    return fmt === "xml" ? base : setQParam(base, "fmt", "vtt");
  }
  async function mmAct(row, kind) {
    if (!data) return;
    if (row === "sub") {
      const se = subEntries();
      const e = se.orig.find(x => x.key === rowSub) || se.tl.find(x => x.key === rowSub);
      if (!e) return toastMsg("Pilih bahasa subtitle dulu", true);
      const url = mmSubUrl(e, subFmt);
      if (kind === "copy") { try { await navigator.clipboard.writeText(url); toastMsg("URL subtitle disalin ✔"); } catch (err) { toastMsg("Gagal menyalin", true); } return; }
      if (kind === "open") { window.open(url, "_blank"); return; }
      return mmDlSub(e);
    }
    if (row === "thumb") {
      const t = thumbEntries().find(x => x.key === rowThumb);
      if (!t) return toastMsg("Pilih kualitas thumbnail dulu", true);
      if (kind === "copy") { try { await navigator.clipboard.writeText(t.url); toastMsg("URL disalin ✔"); } catch (err) { toastMsg("Gagal menyalin", true); } return; }
      if (kind === "open") { window.open(t.url, "_blank"); return; }
      return mmDlThumb(t);
    }
    const f = mmFind(row);
    if (!f) return toastMsg("Pilih " + (row === "audio" ? "audio" : "kualitas") + " dulu", true);
    if (kind === "dl") return mmDlMedia(f);
    const u = await freshUrl(f);
    if (!u) return toastMsg("URL tidak tersedia 🔒", true);
    if (kind === "copy") { try { await navigator.clipboard.writeText(u); toastMsg("URL disalin ✔"); } catch (err) { toastMsg("Gagal menyalin", true); } return; }
    if (kind === "open") window.open(appendTitle(u, fileName(f)), "_blank");
  }
  async function mmDlMedia(f) {
    if (data.isLive) return toastMsg("Live stream tidak bisa diunduh", true);
    const client = mmClient(f);
    const key = "f:" + data.videoId + ":" + fkey(f) + ":" + client;
    const dup = DL.items.find(x => x.key === key && x.state !== "done" && x.state !== "error");
    if (dup) { setView("dl"); flashRow(dup.id); return toastMsg("Sudah ada di daftar unduhan"); }
    pendStart();
    try {
      const u = await freshUrl(f);
      if (!u) throw new Error("URL tidak tersedia 🔒");
      const r = await sendCmd("add", { item: { key, vid: data.videoId, name: fileName(f), mime: mmFmt(f),
        itag: f.itag, trackId: f.trackId || "", client, url: u, clen: f.clen || null, durationS: data.durationS || 0,
        kind: "", meta: codecText(f) + " · " + size(f.clen) } });
      if (!r || !r.ok) throw new Error((r && r.error) || "Gagal menambah unduhan");
      pulseBadge(); pendEnd("Ditambahkan ✔"); setView("dl");
    } catch (e) { pendEnd(String(e && e.message || e), true); }
  }
  async function mmDlSub(e) {
    const lang = e.l ? e.l.lang : e.c.lang;
    const key = "sub:" + data.videoId + ":" + e.key + ":" + subFmt;
    const dup = DL.items.find(x => x.key === key && x.state !== "done" && x.state !== "error");
    if (dup) { setView("dl"); flashRow(dup.id); return toastMsg("Sudah ada di daftar unduhan"); }
    pendStart();
    try {
      const res = await fetch(mmSubUrl(e, subFmt), { credentials: "include" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const raw = await res.text();
      if (!raw.trim()) throw new Error("Subtitle kosong");
      const out = subFmt === "srt" ? mmVttToSrt(raw) : subFmt === "txt" ? mmVttToTxt(raw) : raw;
      const bytes = new TextEncoder().encode(out);
      const url = "data:" + MM_MIME[subFmt] + ";base64," + mmB64(bytes);
      const name = sanitize(data.title) + " [" + (lang || "sub") + " " + subFmt + "]" + urlTag() + "." + subFmt;
      const r = await sendCmd("add", { item: { key, vid: data.videoId, name, mime: MM_MIME[subFmt],
        itag: 0, trackId: lang || "", client: "timedtext", url, clen: bytes.length, total: bytes.length,
        durationS: data.durationS || 0, kind: "sub", meta: (e.l ? "Terjemahan otomatis" : "Subtitle") + " · " + subFmt.toUpperCase() } });
      if (!r || !r.ok) throw new Error((r && r.error) || "Gagal menambah unduhan");
      pulseBadge(); pendEnd("Ditambahkan ✔"); setView("dl");
    } catch (err) { pendEnd(String(err && err.message || err), true); }
  }
  async function mmDlThumb(t) {
    if (t.ok === null) await probeThumb(t);
    if (t.ok === false) return toastMsg("Thumbnail tidak tersedia (404)", true);
    const key = "thumb:" + data.videoId + ":" + t.name + ":" + t.ext;
    const dup = DL.items.find(x => x.key === key && x.state !== "done" && x.state !== "error");
    if (dup) { setView("dl"); flashRow(dup.id); return toastMsg("Sudah ada di daftar unduhan"); }
    pendStart();
    try {
      const r = await sendCmd("add", { item: { key, vid: data.videoId, name: thumbName(t), mime: t.ext === "webp" ? "image/webp" : "image/jpeg",
        itag: 0, trackId: "", client: "ytimg", url: t.url, urlT: Date.now(), clen: t.clen || null, total: t.clen || null,
        durationS: 0, kind: "thumb", meta: thumbFmt(t) + " · " + t.w + "×" + t.h + " · " + t.name } });
      if (!r || !r.ok) throw new Error((r && r.error) || "Gagal menambah unduhan");
      pulseBadge(); pendEnd("Ditambahkan ✔"); setView("dl");
    } catch (e) { pendEnd(String(e && e.message || e), true); }
  }

  // ---------- unduh & gabung multimedia ----------
  async function mmGo() {
    if (mmBusy || !data) return;
    if (data.isLive) return toastMsg("Live stream tidak bisa diunduh", true);
    const v = mmVideos().find(f => fkey(f) === mmV);
    const as = mmSelAudios();
    if (!v || !as.length) return toastMsg("Pilih video dan audio dulu", true);
    const a0 = as[0];
    const se = subEntries(), subs = [];
    for (const k of mmS) {
      if (k.indexOf("tl|") === 0) { const e = se.tl.find(x => x.key === k); if (e) subs.push({ url: setQParam(e.src.baseUrl, "tlang", e.l.lang), lang: e.l.lang, name: e.l.name, kind: "" }); }
      else { const e = se.orig.find(x => x.key === k); if (e) subs.push({ url: e.c.baseUrl, lang: e.c.lang, name: e.c.name, kind: e.c.kind }); }
    }
    const key = "merge:" + data.videoId + ":" + v.itag + ":" + as.map(f => fkey(f)).join(",") + ":" + [...mmS].join(",") + ":" + mmThumb;
    const dup = DL.items.find(x => x.key === key && x.state !== "done" && x.state !== "error");
    if (dup) { setView("dl"); flashRow(dup.id); return toastMsg("Sudah ada di daftar unduhan"); }
    mmBusy = true; mmUpdateMerge(); pendStart();
    try {
      const parts = [];
      const push = async (f, role, label, lang, isDefault) => {
        const u = await freshUrl(f);
        if (!u) throw new Error("URL " + role + " tidak tersedia 🔒");
        parts.push({ role, itag: f.itag, trackId: f.trackId || "", client: mmClient(f),
          url: u, clen: f.clen || null, mime: (role === "video" ? "video/" : "audio/") + (f.container || "mp4"),
          container: f.container || "mp4", label, lang, isDefault });
      };
      await push(v, "video", mmVq(v) + " " + FRIENDLY(v.vcodec), "", false);
      const skipped = [];
      for (let i = 0; i < as.length; i++) {
        const f = as[i];
        try { await push(f, "audio", mmAq(f) + (f.track ? " · " + f.track : ""), (f.trackId || "").split(".")[0] || "", i === 0); }
        catch (e) { if (i === 0) throw e; skipped.push(f.track || ("#" + f.itag)); }
      }
      let th = mmThumb ? thumbEntries().find(t => t.key === mmThumb && t.ext === "jpg") : null;
      if (th && th.ok === null) await probeThumb(th);
      if (th && th.ok === false) { skipped.push("thumbnail " + th.name); th = null; }
      if (th) parts.push({ role: "thumb", itag: 0, trackId: "", client: "ytimg",
        url: th.url, clen: th.clen || null, mime: "image/jpeg", container: "jpg",
        label: thumbQ(th) + " JPG", lang: "", isDefault: false });
      const name = sanitize(data.title) + " [" + mmVq(v) + "+" + br(a0.averageBitrate || a0.bitrate) + (as.length > 1 ? " ×" + as.length : "") + "]" + urlTag() + ".mp4";
      const r = await sendCmd("add-merge", { item: { key, vid: data.videoId, name, mime: "video/mp4", durationS: data.durationS || 0, parts, subs } });
      if (!r || !r.ok) throw new Error((r && r.error) || "Gagal menambah unduhan");
      pulseBadge();
      pendEnd(skipped.length ? "Ditambahkan ✔ (dilewati: " + skipped.join(", ") + ")" : "Ditambahkan ✔ semua bagian diunduh → merge .mp4 otomatis");
      setView("dl");
    } catch (e) { pendEnd(String(e && e.message || e), true); }
    finally { mmBusy = false; mmUpdateMerge(); }
  }

  // ---------- kaitkan ke pipeline panel ----------
  let enabled = true;
  function setEnabled(on) {
    on = !!on;
    if (on === enabled) return;
    enabled = on;
    if (!root) return;
    root.classList.toggle("ytaf-off", !on);
    if (!on) {
      closeDD(false); mmClose(false);
      if (popOpen) closePop();
      if (isOpen) closePanel();
      if (toast) toast.classList.remove("show");
    } else {
      if (data) render();
      renderDL();
      if (dockInited) place(false);
    }
  }
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== "local" || !ch.ytafSettings) return;
    setEnabled((ch.ytafSettings.newValue || {}).enabled !== false);
  });
  chrome.storage.local.get("ytafSettings").then(o => setEnabled((o.ytafSettings || {}).enabled !== false)).catch(() => {});

  const _mmOpenDD = openDD;
  openDD = function (...a) { mmClose(false); return _mmOpenDD.apply(this, a); };
  const _mmCloseDD = closeDD;
  closeDD = function (...a) { mmClose(false); return _mmCloseDD.apply(this, a); };
  const _mmSetTheme = setTheme;
  setTheme = function (...a) {
    const r = _mmSetTheme.apply(this, a);
    chrome.storage.local.get("ytafSettings").then(o => {
      const s = o.ytafSettings || {};
      if (s.theme !== themeName) chrome.storage.local.set({ ytafSettings: Object.assign({}, s, { theme: themeName }) });
    }).catch(() => {});
    return r;
  };

  // ---------- picker bersama: Tema / Bahasa / Pengaturan ----------
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("#ytaf-root button[data-lang]");
    if (!b || !window.YTAF_I18N) return;
    YTAF_I18N.set(b.dataset.lang);
    closePop();
  });

  // ---------- bridge ----------
  window.addEventListener("message", ev => {
    if (ev.origin !== location.origin || !ev.data || ev.data[TAG] !== 1) return;
    const d = ev.data;
    if (d.type === "data") { try { data = d.data ? JSON.parse(d.data) : null; } catch (e) { data = null; } render(); }
    else if (d.type === "resolveVid") {
      const reqId = d.reqId, vid = d.vid, itag = d.itag, track = d.track || "";
      (async () => {
        try {
          const tries = d.client === "player" ? ["visionos", "tv_samsung", "tv_downgraded", "web"] : [d.client, "web"];
          let url = null;
          for (const c of tries) {
            if (c !== "web" && !CLIENTS[c]) continue;
            let raw = null;
            const cached = prCache.get(vid + "|" + c);
            if (cached && Date.now() - cached.t < 120000) raw = findRaw(cached.pr, itag, track);
            if (!raw) { try { const pr = await fetchPlayer(vid, c); raw = findRaw(pr, itag, track); } catch (e) {} }
            if (raw) { const r = await resolveUrl(raw); if (r.url) { url = r.url; break; } }
          }
          post("resolvedVid", { reqId, url });
        } catch (e) { post("resolvedVid", { reqId, url: null }); }
      })();
    }
    else if (d.type === "resolved") {
      const key = "resolve:" + (d.itag || "") + ":" + (d.track || "") + ":" + (d.client || "");
      const w = waiters.get(key); if (w) { waiters.delete(key); w(d); }
    }
  });

  function boot() {
    build(); syncFs(); post("ready"); requestAnimationFrame(frame);
    if (window.YTAF_I18N) {
      YTAF_I18N.observe(root);
      YTAF_I18N.on(() => { closeDD(false); lastSig = ""; if (data) renderList(true); renderDL(); if (popOpen) renderPop(); });
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true });
  else boot();
})();