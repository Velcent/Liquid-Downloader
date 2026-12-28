// yt-af-panel.js — Liquid Glass UI · sparkle particles
(() => {
  if (window.__YTAFPanel) return;
  window.__YTAFPanel = true;
  const TAG = "__YTAF__";
  const post = (type, extra) => window.postMessage(Object.assign({ [TAG]: 1, type }, extra || {}), location.origin);

  let data = null, isOpen = true, host = null, root = null, toastTimer = 0;
  let q = "", kindFilter = "all", sortBy = "quality", popOpen = false;
  const sel = {}; // pilihan sumber (client) per format
  const waiters = new Map();
  const fkey = f => f.itag + "|" + (f.trackId || "");
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;

  function request(type, extra, ms) {
    return new Promise(resolve => {
      const key = type + ":" + (extra.itag || "") + ":" + (extra.track || "") + ":" + (extra.client || "");
      const timer = setTimeout(() => { waiters.delete(key); resolve(null); }, ms || 10000);
      waiters.set(key, v => { clearTimeout(timer); resolve(v); });
      post(type, extra);
    });
  }
  window.addEventListener("message", ev => {
    if (ev.origin !== location.origin || !ev.data || ev.data[TAG] !== 1) return;
    const d = ev.data;
    if (d.type === "data") {
      try { data = d.data ? JSON.parse(d.data) : null; } catch (e) { data = null; }
      render();
    } else if (d.type === "resolved") {
      const key = "resolve:" + (d.itag || "") + ":" + (d.track || "") + ":" + (d.client || "");
      const w = waiters.get(key);
      if (w) { waiters.delete(key); w(d); }
    }
  });

  // ---------- util ----------
  const FRIENDLY = c => {
    if (!c) return "?";
    if (c.indexOf("avc1") === 0) return "H.264";
    if (c.indexOf("vp9") === 0 || c.indexOf("vp09") === 0) return "VP9";
    if (c.indexOf("av01") === 0) return "AV1";
    if (c.indexOf("mp4a") === 0) return "AAC";
    if (c === "opus") return "Opus";
    if (c.indexOf("ac-3") === 0) return "AC-3";
    if (c.indexOf("ec-3") === 0) return "E-AC-3";
    return c;
  };
  const size = b => !b ? "—" : b >= 1073741824 ? (b / 1073741824).toFixed(2) + " GB" : (b / 1048576).toFixed(1) + " MB";
  const br = b => !b ? "—" : Math.round(b / 1000) + "k";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const sanitize = s => (s || "video").replace(/[/:*?"<>|]/g, "_").replace(/\s+/g, " ").trim().slice(0, 140);
  const codecText = f => {
    const cs = [];
    if (f.vcodec) cs.push(FRIENDLY(f.vcodec));
    if (f.acodec) cs.push(FRIENDLY(f.acodec));
    return cs.join(" + ") || "?";
  };
  const extOf = f => f.container === "mp4" && f.kind === "audio" ? "m4a" : (f.container || "mp4");
  function fileName(f) {
    const qy = f.kind === "audio" ? br(f.averageBitrate || f.bitrate)
      : (f.height ? f.height + "p" + (f.fps && f.fps > 30 ? f.fps : "") : (f.quality || ""));
    const lang = f.trackId ? " " + f.trackId.split(".")[0] : "";
    return sanitize(data.title) + " [" + f.itag + " " + qy + " " + codecText(f).replace(/ \+ /g, "+") + lang + "]." + extOf(f);
  }
  function variantOf(f) {
    const c = sel[fkey(f)];
    return f.variants.find(v => v.client === c && v.url)
      || f.variants.find(v => v.url && !v.cipher)
      || f.variants.find(v => v.url)
      || f.variants[0];
  }
  const appendTitle = (u, name) => u + (u.indexOf("?") < 0 ? "?" : "&") + "title=" + encodeURIComponent(name);
  async function freshUrl(f) {
    const v = variantOf(f);
    if (!v) return null;
    if (v.client === "player") return v.url;
    if (!v.url) return null;
    const r = await request("resolve", { itag: f.itag, track: f.trackId || "", client: v.client }, 12000);
    return (r && r.url) || v.url;
  }

  // ---------- ikon SVG ----------
  const grad = id => '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">' +
    '<stop style="stop-color:var(--acc)"/><stop offset="1" style="stop-color:var(--acc2)"/></linearGradient></defs>';
  const ICON_THEME = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">' + grad("ytg-t") +
    '<path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" stroke="url(#ytg-t)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<circle cx="13.5" cy="6.5" r="1.15" style="fill:var(--acc)"/><circle cx="17.5" cy="10.5" r="1.15" style="fill:var(--acc2)"/>' +
    '<circle cx="8.5" cy="7.5" r="1.15" style="fill:var(--acc2)"/><circle cx="6.5" cy="12.5" r="1.15" style="fill:var(--acc)"/></svg>';
  const ICON_REFRESH = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">' + grad("ytg-r") +
    '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" stroke="url(#ytg-r)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M21 3v5h-5" stroke="url(#ytg-r)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ICON_COPY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  const ICON_OPEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>';
  const ICON_CLOSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const ICON_CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12.5l5.5 5.5L20 6.5"/></svg>';

  // ---------- tema (9 palet mewah) ----------
  const THEMES = {
    dark:   { name: "Dark",   light: false, cols: ["#2b2f3d", "#4a3866", "#1e3a4f"], tint: "#101318", acc: "#e9c87e", acc2: "#f6e3b4", txt: "#f5f2ea", sub: "#a7a294", onAcc: "#141210", spark: ["#f6e3b4", "#e9c87e", "#ffffff"] },
    light:  { name: "Light",  light: true,  cols: ["#f6e7d3", "#e8d5f0", "#d3e8f6"], tint: "#f7f4ee", acc: "#b3874e", acc2: "#d9b98a", txt: "#2b2620", sub: "#8a8272", onAcc: "#ffffff", spark: ["#d9b98a", "#b3874e", "#ffffff"] },
    pink:   { name: "Pink",   light: false, cols: ["#5a2340", "#8a2f5c", "#402038"], tint: "#1c1016", acc: "#ff7fb0", acc2: "#ffc2d8", txt: "#ffeef5", sub: "#c98ba4", onAcc: "#2a0f1c", spark: ["#ffc2d8", "#ff7fb0", "#fff1f7"] },
    green:  { name: "Green",  light: false, cols: ["#123a2c", "#1c5c40", "#0e2f38"], tint: "#0d1712", acc: "#3ddc97", acc2: "#a9f0cf", txt: "#eafcf2", sub: "#8fbfa8", onAcc: "#0a1f14", spark: ["#a9f0cf", "#3ddc97", "#ffffff"] },
    purple: { name: "Purple", light: false, cols: ["#2e2350", "#54308a", "#231a40"], tint: "#14101f", acc: "#b78cff", acc2: "#e0ccff", txt: "#f3edff", sub: "#a795c9", onAcc: "#1d1230", spark: ["#e0ccff", "#b78cff", "#ffffff"] },
    blue:   { name: "Blue",   light: false, cols: ["#16294d", "#1f4a8a", "#122338"], tint: "#0d1320", acc: "#5eb0ff", acc2: "#bcdcff", txt: "#ecf4ff", sub: "#8fa6c9", onAcc: "#0c1a2e", spark: ["#bcdcff", "#5eb0ff", "#ffffff"] },
    yellow: { name: "Yellow", light: false, cols: ["#4d3a12", "#8a6a1f", "#382c10"], tint: "#171208", acc: "#ffcf4d", acc2: "#ffe9ad", txt: "#fff8e6", sub: "#c9b586", onAcc: "#241a06", spark: ["#ffe9ad", "#ffcf4d", "#ffffff"] },
    orange: { name: "Orange", light: false, cols: ["#4d2410", "#8a4318", "#38180c"], tint: "#190f08", acc: "#ff9448", acc2: "#ffd0a8", txt: "#fff2e8", sub: "#c9a184", onAcc: "#2a1408", spark: ["#ffd0a8", "#ff9448", "#ffffff"] },
    teal:   { name: "Teal",   light: false, cols: ["#0e3833", "#155c54", "#0c2a38"], tint: "#0a1614", acc: "#38e0c8", acc2: "#b0f5ea", txt: "#e9fcf8", sub: "#87c2b8", onAcc: "#062421", spark: ["#b0f5ea", "#38e0c8", "#ffffff"] }
  };
  const ORDER = ["dark", "light", "pink", "green", "purple", "blue", "yellow", "orange", "teal"];
  const hex = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
  const rgba = (h, a) => { const c = hex(h); return "rgba(" + Math.round(c[0] * 255) + "," + Math.round(c[1] * 255) + "," + Math.round(c[2] * 255) + "," + a + ")"; };
  let themeName = "dark";
  try { themeName = localStorage.getItem("yt-af-theme") || "dark"; } catch (e) {}
  if (!THEMES[themeName]) themeName = "dark";
  const buildPal = th => ({
    colA: hex(th.cols[0]), colB: hex(th.cols[1]), colC: hex(th.cols[2]),
    tint: hex(th.tint), accent: hex(th.acc), tintA: th.light ? .5 : .38
  });
  let cur = buildPal(THEMES[themeName]), tgt = buildPal(THEMES[themeName]);
  function applyCssVars(th) {
    const s = host.style;
    s.setProperty("--txt", th.txt); s.setProperty("--sub", th.sub);
    s.setProperty("--acc", th.acc); s.setProperty("--acc2", th.acc2);
    s.setProperty("--onAcc", th.onAcc);
    s.setProperty("--hair", th.light ? "rgba(40,30,20,.14)" : "rgba(255,255,255,.10)");
    s.setProperty("--chip", th.light ? "rgba(40,30,20,.06)" : "rgba(255,255,255,.07)");
    s.setProperty("--surfTint", rgba(th.tint, th.light ? .55 : .42));
    s.setProperty("--popTint", rgba(th.tint, th.light ? .82 : .74));
    s.setProperty("--glassFb", rgba(th.tint, th.light ? .82 : .78));
    s.setProperty("--blurB", th.light ? "1.06" : "1.02");
    s.setProperty("color-scheme", th.light ? "light" : "dark");
  }
  function setTheme(name, instant) {
    themeName = name;
    try { localStorage.setItem("yt-af-theme", name); } catch (e) {}
    tgt = buildPal(THEMES[name]);
    if (instant || RM) cur = buildPal(THEMES[name]);
    applyCssVars(THEMES[name]);
    renderPop();
  }

  // ---------- spring ----------
  const spring = (x = 0) => ({ x, v: 0, t: x });
  const stepSpring = (s, dt, k = 190, c = 21) => {
    if (RM) { s.x = s.t; s.v = 0; return; }
    const a = k * (s.t - s.x) - c * s.v;
    s.v += a * dt; s.x += s.v * dt;
    if (Math.abs(s.t - s.x) < .001 && Math.abs(s.v) < .001) { s.x = s.t; s.v = 0; }
  };
  const sPanel = spring(0), sPop = spring(0), sTog = spring(0);

  // ---------- DOM ----------
  let tog, panel, pop, scrim, toast, glassCv, fxCv;
  const CSS = `
*{box-sizing:border-box;font-family:system-ui,'Segoe UI',Roboto,sans-serif;-webkit-tap-highlight-color:transparent}
[hidden]{display:none!important}
svg{display:block;pointer-events:none;flex:none}
#glass{position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483643;pointer-events:none}
#fx{position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483647;pointer-events:none}
#tog,#panel,#pop,#scrim,#toast{position:fixed;color:var(--txt);will-change:transform,opacity}
#tog,#panel{backdrop-filter:blur(22px) saturate(1.6) brightness(var(--blurB,1.02));
  -webkit-backdrop-filter:blur(22px) saturate(1.6) brightness(var(--blurB,1.02));
  background:var(--surfTint);border:1px solid var(--hair)}
#tog{right:16px;bottom:16px;z-index:2147483644;height:52px;padding:0 22px;border-radius:26px;
  font-size:15px;font-weight:700;cursor:pointer;display:flex;align-items:center;gap:8px;touch-action:manipulation}
#tog b{font-size:16px;background:linear-gradient(135deg,var(--acc),var(--acc2));-webkit-background-clip:text;background-clip:text;color:transparent}
#panel{right:12px;bottom:84px;z-index:2147483644;width:min(644px,calc(100vw - 24px));max-height:min(53vh,504px);
  display:flex;flex-direction:column;border-radius:22px;overflow:hidden}
.pbody{display:flex;flex-direction:column;flex:1;min-height:0;transition:filter .35s ease,opacity .35s ease}
.pbody.dim{filter:blur(9px) saturate(.8);opacity:.55;pointer-events:none}
header{display:flex;align-items:center;gap:10px;padding:12px 14px 6px}
.ttl{flex:1;font-size:14px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bar{display:flex;gap:6px;flex-wrap:wrap;align-items:center;padding:2px 14px 10px}
.bar input{flex:1;min-width:110px;height:38px;background:var(--chip);color:var(--txt);border:1px solid var(--hair);
  border-radius:11px;padding:0 12px;font-size:13px;outline:none;transition:border-color .25s,background .3s}
.bar input:focus{border-color:var(--acc)}
.bar input::placeholder{color:var(--sub)}
.selwrap{position:relative;flex:none}
.selwrap::after{content:"";position:absolute;right:11px;top:50%;width:7px;height:7px;margin-top:-5px;transform:rotate(45deg);
  border-right:1.6px solid var(--sub);border-bottom:1.6px solid var(--sub);pointer-events:none}
.sel{appearance:none;-webkit-appearance:none;height:38px;max-width:150px;padding:0 26px 0 12px;border-radius:11px;
  border:1px solid var(--hair);background:var(--chip);color:var(--txt);font-size:13px;font-weight:600;cursor:pointer;
  outline:none;transition:border-color .25s,background .3s;touch-action:manipulation}
.sel:hover,.sel:focus{border-color:var(--acc)}
.ib{width:40px;height:40px;flex:none;border-radius:12px;border:1px solid var(--hair);background:var(--chip);
  color:var(--txt);cursor:pointer;display:flex;align-items:center;justify-content:center;
  transition:transform .18s cubic-bezier(.34,1.56,.64,1),border-color .25s,color .25s,background .3s;touch-action:manipulation}
.ib svg{width:19px;height:19px}
.ib:hover{border-color:var(--acc)}
.ib:active{transform:scale(.9)}
.ib.spin{animation:spn .6s ease}
@keyframes spn{to{transform:rotate(360deg)}}
.tbl{flex:1;min-height:0;overflow-y:auto;padding:0 10px 10px;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;
  scrollbar-width:thin;scrollbar-color:var(--acc) transparent}
.tbl::-webkit-scrollbar{width:8px}
.tbl::-webkit-scrollbar-track{background:transparent}
.tbl::-webkit-scrollbar-thumb{background:linear-gradient(var(--acc),var(--acc2));border-radius:4px}
.tbl::-webkit-scrollbar-thumb:hover{background:linear-gradient(var(--acc2),var(--acc))}
h3{margin:10px 4px 4px;font-size:10px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:var(--sub);
  position:sticky;top:0;z-index:2;padding:6px 0;backdrop-filter:blur(6px)}
h3 span{opacity:.6;font-weight:600}
.row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px;min-height:54px;border-radius:13px;
  border-bottom:1px solid var(--hair);transition:background .2s;animation:rowIn .5s cubic-bezier(.22,1.2,.36,1) both}
.row:hover{background:var(--chip)}
@keyframes rowIn{from{opacity:0;transform:translateY(12px)}}
.info{flex:1 1 150px;min-width:0}
.q{font-size:14px;font-weight:650;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.badge{font-size:10px;font-weight:700;padding:2px 8px;border-radius:9px;background:linear-gradient(135deg,var(--acc),var(--acc2));color:var(--onAcc)}
.meta{font-size:11px;color:var(--sub);margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.srcwrap{flex:none}
.src{height:32px;max-width:136px;font-size:11px;padding:0 22px 0 10px;border-radius:10px}
.srcwrap::after{right:9px;width:6px;height:6px;margin-top:-4px;border-right-width:1.4px;border-bottom-width:1.4px}
.act{display:flex;gap:6px;margin-left:auto}
.act .ib{width:38px;height:38px;color:var(--acc)}
.act .ib svg{width:17px;height:17px}
.act .ib:hover{color:var(--acc2)}
.empty{padding:40px 0;text-align:center;color:var(--sub);font-size:14px}
#scrim{inset:0;z-index:2147483645;background:transparent;opacity:0;visibility:hidden;pointer-events:none}
#pop{left:50%;top:50%;z-index:2147483646;width:min(300px,calc(100vw - 40px));padding:12px;border-radius:20px;
  display:grid;grid-template-columns:repeat(3,1fr);gap:8px;overflow-y:auto;overscroll-behavior:contain;
  background:var(--popTint);border:1px solid var(--hair);box-shadow:0 18px 50px rgba(0,0,0,.45);
  backdrop-filter:blur(14px) saturate(1.4);-webkit-backdrop-filter:blur(14px) saturate(1.4);
  scrollbar-width:thin;scrollbar-color:var(--acc) transparent}
#pop::-webkit-scrollbar{width:6px}
#pop::-webkit-scrollbar-thumb{background:linear-gradient(var(--acc),var(--acc2));border-radius:3px}
.popttl{grid-column:1/-1;display:flex;align-items:center;justify-content:space-between;font-size:13px;font-weight:700;padding:0 2px 2px}
.popttl .ib{width:32px;height:32px;border-radius:10px}
.popttl .ib svg{width:14px;height:14px}
.sw{position:relative;display:flex;flex-direction:column;align-items:center;gap:5px;background:none;border:0;cursor:pointer;
  color:var(--sub);font-size:10px;font-weight:600;padding:2px;touch-action:manipulation}
.dotwrap{position:relative;width:42px;height:42px;flex:0 0 auto;aspect-ratio:1/1}
.dot{position:absolute;inset:0;border-radius:50%;
  box-shadow:inset 0 -7px 12px rgba(0,0,0,.30),inset 0 2px 4px rgba(255,255,255,.38),0 5px 12px rgba(0,0,0,.35);
  transition:transform .25s cubic-bezier(.34,1.56,.64,1),box-shadow .25s}
.dot::after{content:"";position:absolute;inset:0;border-radius:50%;
  background:radial-gradient(circle at 32% 26%,rgba(255,255,255,.6),rgba(255,255,255,0) 46%)}
.sw:active .dot{transform:scale(.9)}
.sw.sel{color:var(--txt)}
.sw.sel .dot{transform:scale(1.05);
  box-shadow:inset 0 -7px 12px rgba(0,0,0,.30),inset 0 2px 4px rgba(255,255,255,.38),0 0 0 2px var(--acc),0 0 16px var(--acc)}
.ck{position:absolute;top:-4px;right:-4px;width:16px;height:16px;border-radius:50%;
  background:linear-gradient(135deg,var(--acc),var(--acc2));color:var(--onAcc);
  display:none;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,.4)}
.ck svg{width:9px;height:9px}
.sw.sel .ck{display:flex}
#toast{left:50%;bottom:84px;transform:translateX(-50%) translateY(16px);z-index:2147483647;
  padding:11px 18px;border-radius:16px;font-size:13px;font-weight:600;background:var(--glassFb);
  border:1px solid var(--hair);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);
  opacity:0;pointer-events:none;transition:opacity .35s,transform .45s cubic-bezier(.22,1.4,.36,1);max-width:88vw;text-align:center}
#toast.show{opacity:1;transform:translateX(-50%) translateY(0)}
#toast.err{color:#ff8f8f}
.no-gpu #glass,.no-gpu #fx{display:none}
@media (max-width:560px){#panel{left:12px;right:12px;width:auto;bottom:78px}}
@media (prefers-reduced-motion:reduce){.row{animation:none}}
`;

  function ensureHost() {
    if (host) return;
    host = document.createElement("div");
    host.id = "yt-af-host";
    host.className = "no-gpu";
    root = host.attachShadow({ mode: "open" });
    root.innerHTML = '<style>' + CSS + '</style>' +
      '<canvas id="glass"></canvas><canvas id="fx"></canvas>' +
      '<button id="tog"></button><section id="panel"></section>' +
      '<div id="scrim"></div><div id="pop"></div><div id="toast"></div>';
    document.documentElement.appendChild(host);
    tog = root.getElementById("tog"); panel = root.getElementById("panel");
    pop = root.getElementById("pop"); scrim = root.getElementById("scrim");
    toast = root.getElementById("toast");
    glassCv = root.getElementById("glass"); fxCv = root.getElementById("fx");
    applyCssVars(THEMES[themeName]);
    renderPop();
    tog.addEventListener("click", () => { isOpen = !isOpen; sPanel.t = isOpen ? 1 : 0; });
    scrim.addEventListener("click", () => { popOpen = false; sPop.t = 0; });
    root.addEventListener("click", onClick);
    root.addEventListener("input", onInput);
    root.addEventListener("change", onChange);
    window.addEventListener("keydown", e => {
      if (e.key === "Escape") { if (popOpen) { popOpen = false; sPop.t = 0; } else if (isOpen) { isOpen = false; sPanel.t = 0; } }
    });
    initGPU().then(g => { gpu = g; host.classList.remove("no-gpu"); }).catch(() => {});
  }

  function toastMsg(msg, err) {
    ensureHost();
    toast.textContent = msg;
    toast.className = (err ? "err " : "") + "show";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 3200);
  }

  // ---------- render konten ----------
  function visibleFormats() {
    if (!data) return [];
    let list = data.formats.slice();
    if (kindFilter !== "all") list = list.filter(f => f.kind === kindFilter);
    if (q) {
      const t = q.toLowerCase();
      list = list.filter(f => String(f.itag).includes(t) || codecText(f).toLowerCase().includes(t) ||
        (f.codecs || "").toLowerCase().includes(t) || (f.container || "").includes(t) ||
        (f.quality || "").toLowerCase().includes(t));
    }
    const key = {
      quality: f => (f.height || 0) * 100 + (f.fps || 0),
      size: f => f.clen || 0,
      bitrate: f => f.bitrate || 0,
      itag: f => -f.itag
    }[sortBy];
    return list.sort((a, b) => key(b) - key(a));
  }

  function rowHtml(f, i) {
    const v = variantOf(f);
    const qy = f.kind === "audio" ? br(f.averageBitrate || f.bitrate)
      : (f.height ? f.height + "p" + (f.fps && f.fps > 30 ? f.fps : "") : (f.quality || "?"));
    const track = f.track ? '<span class="badge">' + esc(f.track) + (f.isDefault ? " ★" : "") + "</span>" : "";
    const meta = [codecText(f), (f.container || "?").toUpperCase(), "#" + f.itag, size(f.clen)].join(" · ");
    const opts = f.variants.map(x =>
      '<option value="' + esc(x.client) + '"' + (v && x.client === v.client ? " selected" : "") + (x.url ? "" : " disabled") + ">" +
      esc(x.client) + (x.url ? (x.cipher ? " 🔒" : x.throttled ? " 🐌" : "") : " · no url") + "</option>").join("");
    return '<div class="row" style="animation-delay:' + Math.min(i * 22, 360) + 'ms">' +
      '<div class="info"><div class="q">' + esc(qy) + track + '</div><div class="meta">' + esc(meta) + "</div></div>" +
      '<span class="selwrap srcwrap"><select class="sel src" data-key="' + esc(fkey(f)) + '" title="Sumber URL">' + opts + "</select></span>" +
      '<div class="act">' +
      '<button class="ib" data-act="copy" data-key="' + esc(fkey(f)) + '" title="Salin URL">' + ICON_COPY + "</button>" +
      '<button class="ib" data-act="open" data-key="' + esc(fkey(f)) + '" title="Buka di tab">' + ICON_OPEN + "</button>" +
      "</div></div>";
  }

  function render() {
    ensureHost();
    const has = data && data.formats && data.formats.length;
    sTog.t = has ? 1 : 0;
    sPanel.t = has && isOpen ? 1 : 0;
    if (!has) return;
    tog.innerHTML = "🎬 <b>" + data.formats.length + "</b>";
    const list = visibleFormats();
    const groups = [["muxed", "Video + Audio"], ["video", "Video"], ["audio", "Audio"]];
    let html = '<div class="pbody' + (popOpen ? " dim" : "") + '">' +
      '<header><div class="ttl">' + esc(data.title || data.videoId) + "</div>" +
      '<button class="ib" data-act="close" title="Tutup">' + ICON_CLOSE + "</button></header>" +
      '<div class="bar"><input type="search" id="q" placeholder="Cari format…" value="' + esc(q) + '">' +
      '<span class="selwrap"><select id="fk" class="sel" title="Jenis format">' +
      [["all", "Semua"], ["video", "Video"], ["audio", "Audio"], ["muxed", "Video + Audio"]].map(g =>
        '<option value="' + g[0] + '"' + (kindFilter === g[0] ? " selected" : "") + ">" + g[1] + "</option>").join("") +
      "</select></span>" +
      '<span class="selwrap"><select id="sk" class="sel" title="Urutkan">' +
      [["quality", "Kualitas"], ["size", "Ukuran"], ["bitrate", "Bitrate"], ["itag", "Itag"]].map(s =>
        '<option value="' + s[0] + '"' + (sortBy === s[0] ? " selected" : "") + ">" + s[1] + "</option>").join("") +
      "</select></span>" +
      '<button class="ib" data-act="theme" title="Tema">' + ICON_THEME + "</button>" +
      '<button class="ib" data-act="refresh" title="Refresh">' + ICON_REFRESH + "</button></div>" +
      '<div class="tbl">';
    let shown = 0, idx = 0;
    for (const g of groups) {
      const rows = list.filter(f => f.kind === g[0]);
      if (!rows.length) continue;
      shown += rows.length;
      html += "<h3>" + g[1] + " <span>" + rows.length + "</span></h3>";
      for (const f of rows) html += rowHtml(f, idx++);
    }
    if (!shown) html += '<div class="empty">Tidak ada format yang cocok</div>';
    panel.innerHTML = html + "</div></div>";
  }

  function renderPop() {
    if (!root) return;
    pop.innerHTML = '<div class="popttl">Tema<button class="ib" data-act="closepop" title="Tutup">' + ICON_CLOSE + "</button></div>" +
      ORDER.map(k => {
        const t = THEMES[k];
        return '<button class="sw' + (k === themeName ? " sel" : "") + '" data-theme="' + k + '" title="' + t.name + '">' +
          '<span class="dotwrap"><span class="dot" style="background:linear-gradient(135deg,' + t.acc + "," + t.cols[1] + "," + t.acc2 + ')"></span>' +
          '<span class="ck">' + ICON_CHECK + "</span></span>" +
          '<span class="lbl">' + t.name + "</span></button>";
      }).join("");
  }

  async function onClick(ev) {
    const b = ev.target.closest("button");
    if (!b) return;
    if (b.dataset.theme) { setTheme(b.dataset.theme); toastMsg("Tema " + THEMES[b.dataset.theme].name); return; }
    const act = b.dataset.act;
    if (!act) return;
    if (act === "close") { isOpen = false; sPanel.t = 0; return; }
    if (act === "closepop") { popOpen = false; sPop.t = 0; return; }
    if (act === "theme") { popOpen = !popOpen; sPop.t = popOpen ? 1 : 0; return; }
    if (act === "refresh") { post("refresh"); b.classList.add("spin"); setTimeout(() => b.classList.remove("spin"), 650); toastMsg("Refresh…"); return; }
    const f = data && data.formats.find(x => fkey(x) === b.dataset.key);
    if (!f) return;
    if (act === "copy") {
      const u = await freshUrl(f);
      if (!u) { toastMsg("URL tidak tersedia 🔒", true); return; }
      try { await navigator.clipboard.writeText(u); toastMsg("URL disalin ✔"); }
      catch (e) { toastMsg("Gagal menyalin", true); }
    } else if (act === "open") {
      const u = await freshUrl(f);
      if (u) window.open(appendTitle(u, fileName(f)), "_blank");
      else toastMsg("URL tidak tersedia 🔒", true);
    }
  }
  function onInput(ev) {
    if (ev.target.id === "q") {
      q = ev.target.value; render();
      const n = root.getElementById("q");
      if (n) { n.focus(); n.setSelectionRange(q.length, q.length); }
    }
  }
  function onChange(ev) {
    const s = ev.target.closest("select");
    if (!s) return;
    if (s.dataset.key) { sel[s.dataset.key] = s.value; return; }
    if (s.id === "fk") { kindFilter = s.value; render(); }
    else if (s.id === "sk") { sortBy = s.value; render(); }
  }

  // ---------- sparkle particles ----------
  const MAXP = 600;
  const parts = [];
  const pData = new Float32Array(MAXP * 12);
  const mouse = { x: innerWidth / 2, y: innerHeight / 2 };
  let lastMove = null, lastSpawn = null, press = 0;
  const ripples = [];
  const rnd = (a, b) => a + Math.random() * (b - a);

  function spawn(x, y, vx, vy, big) {
    if (parts.length >= MAXP - 2) return;
    const pal = THEMES[themeName].spark;
    const c = hex(pal[(Math.random() * pal.length) | 0]);
    parts.push({
      x, y, vx, vy, age: 0, life: big ? rnd(.8, 1.2) : rnd(.45, .85),
      size: big ? rnd(13, 22) : rnd(5, 11), rot: rnd(0, 6.28), spin: rnd(-3, 3),
      seed: Math.random(), c, inten: big ? 1.25 : .95
    });
  }
  function burst(x, y) {
    for (let i = 0; i < 26; i++) {
      const a = rnd(0, 6.283), sp = rnd(50, 240);
      spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp, false);
    }
    for (let i = 0; i < 6; i++) {
      const a = rnd(0, 6.283), sp = rnd(20, 90);
      spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp, true);
    }
  }
  window.addEventListener("pointermove", e => {
    const now = performance.now();
    const x = e.clientX, y = e.clientY;
    let vx = 0, vy = 0;
    if (lastMove) {
      const dt = Math.max(8, now - lastMove.t) / 1000;
      vx = (x - lastMove.x) / dt; vy = (y - lastMove.y) / dt;
    }
    lastMove = { x, y, t: now };
    mouse.x = x; mouse.y = y;
    if (RM) return;
    const d = lastSpawn ? Math.hypot(x - lastSpawn.x, y - lastSpawn.y) : 99;
    if (d >= 7) {
      lastSpawn = { x, y };
      const n = Math.min(2, 1 + (Math.hypot(vx, vy) > 1400 ? 1 : 0));
      for (let i = 0; i < n; i++)
        spawn(x + rnd(-3, 3), y + rnd(-3, 3), vx * .1 + rnd(-24, 24), vy * .1 + rnd(-24, 24), false);
    }
  }, { capture: true, passive: true });
  window.addEventListener("pointerdown", e => {
    mouse.x = e.clientX; mouse.y = e.clientY; press = 1;
    if (!RM) { burst(e.clientX, e.clientY); ripples.push({ x: e.clientX, y: e.clientY, t0: performance.now() / 1000, s: 1 }); }
    if (popOpen && !e.composedPath().includes(pop) && !e.composedPath().some(n => n.dataset && n.dataset.act === "theme")) {
      popOpen = false; sPop.t = 0;
    }
  }, { capture: true, passive: true });

  function stepParts(dt, t) {
    const damp = Math.exp(-3.1 * dt);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.age += dt;
      if (p.age >= p.life) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
      p.vx *= damp; p.vy *= damp;
      p.vy -= 26 * dt;
      p.vx += Math.sin(t * 3 + p.seed * 20) * 9 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.spin * dt;
    }
  }
  function fillParts() {
    let n = 0;
    for (const p of parts) {
      const a01 = p.age / p.life;
      const env = Math.min(1, a01 / .12) * (1 - Math.max(0, (a01 - .55) / .45) ** 2);
      const grow = .5 + .5 * Math.min(1, a01 / .16);
      const o = n * 12;
      pData[o] = p.x; pData[o + 1] = p.y; pData[o + 2] = p.size * grow; pData[o + 3] = p.rot;
      pData[o + 4] = env; pData[o + 5] = p.seed; pData[o + 6] = 0; pData[o + 7] = 0;
      pData[o + 8] = p.c[0]; pData[o + 9] = p.c[1]; pData[o + 10] = p.c[2]; pData[o + 11] = p.inten;
      n++;
    }
    return n;
  }

  // ---------- WebGPU ----------
  let gpu = null;
  const U = new Float32Array(128);
  const WGSL = `
struct U {
  u0: vec4f, u1: vec4f,
  colA: vec4f, colB: vec4f, colC: vec4f,
  tint: vec4f, accent: vec4f, counts: vec4f,
  surf: array<vec4f, 16>,
  ripple: array<vec4f, 8>,
};
@group(0) @binding(0) var<uniform> u: U;

fn hash(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }
fn noise(p: vec2f) -> f32 {
  let i = floor(p); let f = fract(p);
  let w = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2f(1., 0.)), w.x),
             mix(hash(i + vec2f(0., 1.)), hash(i + vec2f(1., 1.)), w.x), w.y);
}
fn fbm(p: vec2f) -> f32 {
  var v = 0.; var a = .5; var q = p;
  for (var i = 0; i < 3; i++) { v += a * noise(q); q = q * 2.03 + 17.7; a *= .5; }
  return v;
}
fn env(p: vec2f, t: f32) -> vec3f {
  var q = p / 420.;
  let w = fbm(q * 1.4 + t * .05);
  q += .35 * vec2f(w, fbm(q * 1.7 - t * .04));
  let b1 = .5 + .5 * sin(t * .21 + q.x * 2.1 + q.y * 1.3);
  let b2 = .5 + .5 * sin(t * .17 - q.y * 2.4 + 2.1);
  let b3 = .5 + .5 * sin(t * .13 + (q.x + q.y) * 1.8 + 4.2);
  var c = (u.colA.rgb * b1 + u.colB.rgb * b2 + u.colC.rgb * b3) / (b1 + b2 + b3 + .001);
  c *= .55 + .45 * fbm(q * 2. + t * .07);
  return c;
}
fn sdBox(p: vec2f, b: vec2f, r: f32) -> f32 {
  let q = abs(p) - b + r;
  return length(max(q, vec2f(0.))) + min(max(q.x, q.y), 0.) - r;
}
fn surfCalc(p: vec2f, t: f32, i: u32) -> vec4f {
  let rect = u.surf[i * 2u];
  let pr = u.surf[i * 2u + 1u];
  let c = rect.xy + rect.zw * .5;
  let hs = rect.zw * .5;
  let lp = p - c;
  let d = sdBox(lp, hs, pr.x);
  let e = vec2f(1.5, 0.);
  let gx = sdBox(lp + e.xy, hs, pr.x) - sdBox(lp - e.xy, hs, pr.x);
  let gy = sdBox(lp + e.yx, hs, pr.x) - sdBox(lp - e.yx, hs, pr.x);
  var n = vec2f(gx, gy);
  let nl = length(n);
  n = select(vec2f(0., -1.), n / max(nl, 1e-4), nl > 1e-4);
  let inside = 1. - smoothstep(-1., 1., d);
  let edge = (1. - smoothstep(0., pr.w, -d)) * inside;
  return vec4f(d, edge, inside, pr.z);
}

@vertex fn vsFull(@builtin(vertex_index) vi: u32) -> @builtin(position) vec4f {
  var p = array<vec2f, 3>(vec2f(-1., -1.), vec2f(3., -1.), vec2f(-1., 3.));
  return vec4f(p[vi], 0., 1.);
}

@fragment fn fsInterior(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let p = fc.xy / u.u0.w;
  let t = u.u0.z;
  var acc = vec4f(0.);
  let nS = u32(u.counts.x);
  for (var i = 0u; i < nS; i++) {
    let rect = u.surf[i * 2u];
    let pr = u.surf[i * 2u + 1u];
    let c = rect.xy + rect.zw * .5;
    let lp = p - c;
    let d = sdBox(lp, rect.zw * .5, pr.x);
    if (d > 2.) { continue; }
    let sc = surfCalc(p, t, i);
    let e = vec2f(1.5, 0.);
    let gx = sdBox(lp + e.xy, rect.zw * .5, pr.x) - sdBox(lp - e.xy, rect.zw * .5, pr.x);
    let gy = sdBox(lp + e.yx, rect.zw * .5, pr.x) - sdBox(lp - e.yx, rect.zw * .5, pr.x);
    var n = vec2f(gx, gy);
    let nl = length(n);
    n = select(vec2f(0., -1.), n / max(nl, 1e-4), nl > 1e-4);
    let wob = (fbm(p * .018 + vec2f(t * .3, -t * .22)) - .5) * 2. * pr.y;
    let md = length(p - u.mouse.xy);
    let bulge = exp(-md / 140.) * (1. + u.u1.z * 1.5);
    let refr = n * (sc.y * (20. + 14. * bulge) + wob * 7.);
    let ca = 2.5 + sc.y * 4.;
    var col = vec3f(env(p + refr + n * ca, t).r, env(p + refr, t).g, env(p + refr - n * ca, t).b);
    col = (col + env(p + refr + vec2f(9., 7.), t) + env(p + refr - vec2f(8., 6.), t)) / 3.;
    col = mix(col, u.tint.rgb, .5);
    let sheen = pow(.5 + .5 * sin((p.x + p.y) * .004 - t * .5), 8.) * .06;
    col += sheen * mix(vec3f(1.), u.accent.rgb, .5);
    let a = clamp(u.tint.a * sc.w * sc.z, 0., 1.);
    acc = vec4f(col * a, a) + acc * (1. - a);
  }
  return acc;
}

@fragment fn fsRim(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let p = fc.xy / u.u0.w;
  let t = u.u0.z;
  var acc = vec4f(0.);
  let nS = u32(u.counts.x);
  let nR = u32(u.counts.y);
  for (var i = 0u; i < nS; i++) {
    let rect = u.surf[i * 2u];
    let pr = u.surf[i * 2u + 1u];
    let c = rect.xy + rect.zw * .5;
    let lp = p - c;
    let d = sdBox(lp, rect.zw * .5, pr.x);
    if (d > 48.) { continue; }
    let sc = surfCalc(p, t, i);
    let e = vec2f(1.5, 0.);
    let gx = sdBox(lp + e.xy, rect.zw * .5, pr.x) - sdBox(lp - e.xy, rect.zw * .5, pr.x);
    let gy = sdBox(lp + e.yx, rect.zw * .5, pr.x) - sdBox(lp - e.yx, rect.zw * .5, pr.x);
    var n = vec2f(gx, gy);
    let nl = length(n);
    n = select(vec2f(0., -1.), n / max(nl, 1e-4), nl > 1e-4);
    var rip = 0.;
    for (var r = 0u; r < nR; r++) {
      let rp = u.ripple[r];
      let age = t - rp.z;
      if (age < 0. || age > 1.2) { continue; }
      let dist = length(p - rp.xy);
      let band = exp(-pow((dist - age * 260.) / 26., 2.));
      rip += band * (1. - age / 1.2) * rp.w;
    }
    let L1 = normalize(vec2f(cos(t * .3), sin(t * .3)));
    let Lm = normalize(u.mouse.xy - p + vec2f(.001));
    let spec = pow(max(dot(n, L1), 0.), 6.) * .8 + pow(max(dot(n, Lm), 0.), 10.) * .6;
    let rim = sc.y * sc.y;
    let glow = exp(-max(d, 0.) / 18.) * (1. - sc.z) * .12 * sc.w;
    let rgb = (u.accent.rgb * spec * rim * u.accent.a + vec3f(1.) * rim * .18 +
               u.accent.rgb * rip * .35 + u.accent.rgb * glow) * sc.w;
    let a = clamp(rim * .45 * sc.w + glow + rip * .2 * sc.w, 0., 1.);
    acc = vec4f(rgb, a) + acc * (1. - a);
  }
  return acc;
}

struct VSIn { @location(0) a: vec4f, @location(1) b: vec4f, @location(2) c: vec4f };
struct VSOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f, @location(1) col: vec4f,
  @location(2) life: f32, @location(3) seed: f32,
};
@vertex fn vsSpark(@builtin(vertex_index) vi: u32, in: VSIn) -> VSOut {
  var corners = array<vec2f, 6>(vec2f(-1., -1.), vec2f(1., -1.), vec2f(-1., 1.),
                                vec2f(-1., 1.), vec2f(1., -1.), vec2f(1., 1.));
  let c = corners[vi];
  let cs = cos(in.a.w); let sn = sin(in.a.w);
  let rc = vec2f(c.x * cs - c.y * sn, c.x * sn + c.y * cs);
  let px = in.a.xy + rc * in.a.z;
  let ndc = vec2f(px.x * u.u0.w / u.u0.x * 2. - 1., 1. - px.y * u.u0.w / u.u0.y * 2.);
  var o: VSOut;
  o.pos = vec4f(ndc, 0., 1.);
  o.uv = c; o.col = in.c; o.life = in.b.x; o.seed = in.b.y;
  return o;
}
@fragment fn fsSpark(in: VSOut) -> @location(0) vec4f {
  let d = length(in.uv);
  if (d > 1.) { discard; }
  let core = exp(-d * d * 10.);
  let fx = exp(-abs(in.uv.x) * 14.) * exp(-abs(in.uv.y) * 2.5);
  let fy = exp(-abs(in.uv.y) * 14.) * exp(-abs(in.uv.x) * 2.5);
  let tw = .75 + .25 * sin(u.u0.z * (6. + in.seed * 6.) + in.seed * 40.);
  let a = clamp((core * 1.2 + (fx + fy) * .9) * in.life * tw * in.col.a, 0., 1.);
  return vec4f(in.col.rgb * a, a);
}
`;

  async function initGPU() {
    if (!navigator.gpu) throw new Error("no webgpu");
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) throw new Error("no adapter");
    const device = await adapter.requestDevice();
    const format = navigator.gpu.getPreferredCanvasFormat();
    const glassCtx = glassCv.getContext("webgpu");
    const fxCtx = fxCv.getContext("webgpu");
    glassCtx.configure({ device, format, alphaMode: "premultiplied" });
    fxCtx.configure({ device, format, alphaMode: "premultiplied" });
    const mod = device.createShaderModule({ code: WGSL });
    const bgl = device.createBindGroupLayout({
      entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } }]
    });
    const layout = device.createPipelineLayout({ bindGroupLayouts: [bgl] });
    const uBuf = device.createBuffer({ size: 512, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const pBuf = device.createBuffer({ size: MAXP * 48, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    const bg = device.createBindGroup({ layout: bgl, entries: [{ binding: 0, resource: { buffer: uBuf } }] });
    const over = {
      color: { srcFactor: "one", dstFactor: "one-minus-src-alpha" },
      alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha" }
    };
    const add = {
      color: { srcFactor: "one", dstFactor: "one" },
      alpha: { srcFactor: "one", dstFactor: "one" }
    };
    const full = ep => device.createRenderPipeline({
      layout, primitive: { topology: "triangle-list" },
      vertex: { module: mod, entryPoint: "vsFull" },
      fragment: { module: mod, entryPoint: ep, targets: [{ format, blend: over }] }
    });
    const interiorPipe = full("fsInterior");
    const rimPipe = full("fsRim");
    const sparkPipe = device.createRenderPipeline({
      layout, primitive: { topology: "triangle-list" },
      vertex: {
        module: mod, entryPoint: "vsSpark",
        buffers: [0, 16, 32].map((off, i) => ({
          arrayStride: 48, stepMode: "instance",
          attributes: [{ shaderLocation: i, offset: off, format: "float32x4" }]
        }))
      },
      fragment: { module: mod, entryPoint: "fsSpark", targets: [{ format, blend: add }] }
    });
    device.lost.then(() => { gpu = null; host.classList.add("no-gpu"); });
    return { device, glassCtx, fxCtx, uBuf, pBuf, bg, interiorPipe, rimPipe, sparkPipe };
  }

  // ---------- geometri surface ----------
  const surfFloats = [];
  function syncSurface(el, s, radius, wobble, edgeW) {
    const x = Math.max(0, Math.min(1.15, s.x));
    if (x < .01) return;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return;
    surfFloats.push(r.left, r.top, r.width, r.height, radius, RM ? 0 : wobble, Math.min(1, x), edgeW);
  }

  // ---------- loop utama ----------
  let lastT = performance.now() / 1000;
  function frame() {
    requestAnimationFrame(frame);
    if (!host) return;
    const t = performance.now() / 1000;
    const dt = Math.min(.033, t - lastT);
    lastT = t;
    press *= Math.exp(-4 * dt);

    stepSpring(sPanel, dt); stepSpring(sPop, dt, 220, 19); stepSpring(sTog, dt, 200, 16);
    const k = RM ? 1 : 1 - Math.exp(-6 * dt);
    for (const key of ["colA", "colB", "colC", "tint", "accent"])
      for (let i = 0; i < 3; i++) cur[key][i] += (tgt[key][i] - cur[key][i]) * k;
    cur.tintA += (tgt.tintA - cur.tintA) * k;

    const px = Math.max(0, Math.min(1.1, sPanel.x));
    if (px < .05 && popOpen) { popOpen = false; sPop.t = 0; }
    panel.style.visibility = px < .01 ? "hidden" : "visible";
    panel.style.opacity = Math.min(1, px);
    panel.style.transform = "translateY(" + (1 - px) * 26 + "px) scale(" + (.94 + .06 * px) + ")";
    panel.style.pointerEvents = px > .5 && !popOpen ? "auto" : "none";
    const pb = panel.firstElementChild;
    if (pb && pb.classList) pb.classList.toggle("dim", popOpen);
    const tx = Math.max(0, Math.min(1.15, sTog.x));
    tog.style.visibility = tx < .01 ? "hidden" : "visible";
    tog.style.opacity = Math.min(1, tx);
    tog.style.transform = "scale(" + Math.max(.001, tx) + ")";
    tog.style.pointerEvents = tx > .5 ? "auto" : "none";

    // popover tema: selalu di TENGAH panel (bukan tengah halaman)
    const pr = panel.getBoundingClientRect();
    const ppx = Math.max(0, Math.min(1.1, sPop.x));
    if (ppx > .01 || popOpen) {
      pop.style.width = Math.min(300, Math.max(230, pr.width - 24)) + "px";
      pop.style.maxHeight = Math.max(180, pr.height - 20) + "px";
      pop.style.left = (pr.left + pr.width / 2) + "px";
      pop.style.top = (pr.top + pr.height / 2) + "px";
    }
    pop.style.visibility = ppx < .01 ? "hidden" : "visible";
    pop.style.opacity = Math.min(1, ppx);
    pop.style.transform = "translate(-50%,-50%) translateY(" + (1 - ppx) * 12 + "px) scale(" + (.95 + .05 * ppx) + ")";
    pop.style.pointerEvents = ppx > .5 ? "auto" : "none";
    scrim.style.visibility = ppx < .01 ? "hidden" : "visible";
    scrim.style.pointerEvents = ppx > .5 ? "auto" : "none";

    stepParts(dt, t);
    while (ripples.length && t - ripples[0].t0 > 1.2) ripples.shift();
    while (ripples.length > 8) ripples.shift();

    if (!gpu || document.hidden) return;
    const { device, glassCtx, fxCtx, uBuf, pBuf, bg, interiorPipe, rimPipe, sparkPipe } = gpu;
    const vw = fxCv.clientWidth | 0, vh = fxCv.clientHeight | 0;
    if (!vw || !vh) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const W = Math.round(vw * dpr), H = Math.round(vh * dpr);
    if (glassCv.width !== W || glassCv.height !== H) { glassCv.width = W; glassCv.height = H; }
    if (fxCv.width !== W || fxCv.height !== H) { fxCv.width = W; fxCv.height = H; }

    surfFloats.length = 0;
    syncSurface(pop, sPop, 20, .7, 16);
    syncSurface(panel, sPanel, 22, 1, 22);
    syncSurface(tog, sTog, 26, .6, 14);
    const nS = Math.min(3, surfFloats.length / 8);

    U.fill(0);
    U[0] = W; U[1] = H; U[2] = t; U[3] = dpr;
    U[4] = mouse.x; U[5] = mouse.y; U[6] = press;
    const put = (o, c) => { U[o] = c[0]; U[o + 1] = c[1]; U[o + 2] = c[2]; };
    put(8, cur.colA); put(12, cur.colB); put(16, cur.colC);
    put(20, cur.tint); U[23] = cur.tintA;
    put(24, cur.accent); U[27] = 1;
    U[28] = nS; U[29] = ripples.length;
    for (let i = 0; i < surfFloats.length && i < 64; i++) U[32 + i] = surfFloats[i];
    for (let r = 0; r < ripples.length; r++) {
      const rp = ripples[r], o = 96 + r * 4;
      U[o] = rp.x; U[o + 1] = rp.y; U[o + 2] = rp.t0; U[o + 3] = rp.s;
    }
    device.queue.writeBuffer(uBuf, 0, U);
    const nP = fillParts();
    if (nP) device.queue.writeBuffer(pBuf, 0, pData.buffer, 0, nP * 48);

    const enc = device.createCommandEncoder();
    const p1 = enc.beginRenderPass({
      colorAttachments: [{ view: glassCtx.getCurrentTexture().createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: "clear", storeOp: "store" }]
    });
    p1.setBindGroup(0, bg);
    p1.setPipeline(interiorPipe);
    p1.draw(3);
    p1.end();
    const p2 = enc.beginRenderPass({
      colorAttachments: [{ view: fxCtx.getCurrentTexture().createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: "clear", storeOp: "store" }]
    });
    p2.setBindGroup(0, bg);
    p2.setPipeline(rimPipe);
    p2.draw(3);
    if (nP) {
      p2.setPipeline(sparkPipe);
      p2.setVertexBuffer(0, pBuf, 0, nP * 48);
      p2.setVertexBuffer(1, pBuf, 16, nP * 48);
      p2.setVertexBuffer(2, pBuf, 32, nP * 48);
      p2.draw(6, nP);
    }
    p2.end();
    device.queue.submit([enc.finish()]);
  }

  // ---------- boot ----------
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => { ensureHost(); post("ready"); requestAnimationFrame(frame); }, { once: true });
  else { ensureHost(); post("ready"); requestAnimationFrame(frame); }
})();