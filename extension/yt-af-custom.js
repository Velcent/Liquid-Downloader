(() => {
  if (window.__YTAFCustom) return;
  window.__YTAFCustom = true;
  const TAG = "__YTAF__", TAGDL = "__YTAF_DL__";
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let data = null, dlItems = [], busy = false, initedVid = "";
  let selV = ""; const selA = new Set(), selS = new Set();
  const waiters = new Map();
  let root = null, cm = null, dd = null, obs = null, obsRoot = null, toastTimer = 0;
  let vBtn, aBtn, sBtn, sWrap, metaEl, goBtn;

  // ---------- util (sama dengan panel) ----------
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const size = b => !b ? "—" : b >= 1073741824 ? (b / 1073741824).toFixed(2) + " GB" : (b / 1048576).toFixed(1) + " MB";
  const br = b => !b ? "?" : Math.round(b / 1000) + "k";
  const FRIENDLY = c => !c ? "?" : c.indexOf("avc1") === 0 ? "H.264" : (c.indexOf("vp9") === 0 || c.indexOf("vp09") === 0) ? "VP9" : c.indexOf("av01") === 0 ? "AV1" : c.indexOf("mp4a") === 0 ? "AAC" : c === "opus" ? "Opus" : c;
  const sanitize = s => (s || "video").replace(/[/:*?"<>|]/g, "_").replace(/\s+/g, " ").trim().slice(0, 140);
  const fkey = f => f.itag + "|" + (f.trackId || "");
  const vq = f => f.height ? f.height + "p" + (f.fps > 30 ? f.fps : "") : (f.quality || "?");
  const aq = f => br(f.averageBitrate || f.bitrate) + " " + FRIENDLY(f.acodec);
  const trackLang = f => (f.trackId || "").split(".")[0] || "";
  const subKey = c => c.vssId || (c.lang + "|" + c.name);
  const tlKey = l => "tl|" + l.lang;
  const subSource = () => {
    const cs = (data && data.captions) || [];
    return cs.find(c => c.kind !== "asr" && c.isTranslatable !== false) || cs.find(c => c.isTranslatable !== false) || null;
  };
  const setParam = (url, name, val) => {
    const re = new RegExp("([?&])" + name + "=[^&]*");
    const enc = encodeURIComponent(val);
    return re.test(url) ? url.replace(re, (m, p1) => p1 + name + "=" + enc)
                        : url + (url.indexOf("?") < 0 ? "?" : "&") + name + "=" + enc;
  };
  const sendCmd = (cmd, extra) => chrome.runtime.sendMessage(Object.assign({ [TAGDL]: "cmd", cmd }, extra || {})).catch(() => null);
  const videoFmts = () => (data && data.formats || []).filter(f => f.kind === "video");
  const audioFmts = () => (data && data.formats || []).filter(f => f.kind === "audio");
  const variantOf = f => f.variants.find(v => v.url && !v.cipher) || f.variants.find(v => v.url) || f.variants[0] || null;
  // ---------- urutkan mengikuti setting "Urutkan" panel (yt-af-sort) ----------
  const SORT_KEY = {
    quality: f => (f.height || 0) * 100 + (f.fps || 0),
    size:    f => f.clen || 0,
    bitrate: f => f.bitrate || 0,
    itag:    f => -f.itag
  };
  function panelSorted(list) {
    let s = "quality";
    try { s = localStorage.getItem("yt-af-sort") || "quality"; } catch (e) {}
    const key = SORT_KEY[s] || SORT_KEY.quality;
    return list.slice().sort((a, b) => key(b) - key(a));
  }
  function audioChoices() {
    const all = audioFmts();
    const hasTrack = new Set(all.filter(f => f.trackId).map(f => f.itag));
    const list = all.filter(f => f.trackId || !hasTrack.has(f.itag));
    list.sort((a, b) => (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0) ||
      String(a.trackId || "").localeCompare(String(b.trackId || "")) ||
      (b.averageBitrate || b.bitrate || 0) - (a.averageBitrate || a.bitrate || 0));
    return list;
  }
  const selAudios = () => audioChoices().filter(f => selA.has(fkey(f)))
    .sort((a, b) => (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0) || (b.averageBitrate || b.bitrate || 0) - (a.averageBitrate || a.bitrate || 0));

  function resolveUrl(f) { // protokol "resolve" yang sama dengan panel/page.js
    const v = variantOf(f);
    if (!v) return Promise.resolve(null);
    if (v.client === "player" || !v.url) return Promise.resolve(v.url);
    return new Promise(res => {
      const key = "resolve:" + f.itag + ":" + (f.trackId || "") + ":" + v.client;
      const t = setTimeout(() => { waiters.delete(key); res(v.url); }, 12000);
      waiters.set(key, d => { clearTimeout(t); res(d.url || v.url); });
      window.postMessage({ [TAG]: 1, type: "resolve", itag: f.itag, track: f.trackId || "", client: v.client }, location.origin);
    });
  }

  // ---------- ikon (disalin dari panel) ----------
  const I_DL = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v10m0 0 4-4m-4 4-4-4"/><path d="M4 16.5v1A3.5 3.5 0 0 0 7.5 21h9a3.5 3.5 0 0 0 3.5-3.5v-1"/></svg>`;
  const I_CHECK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5.5 5.5L20 6.5"/></svg>`;
  const I_CLOSE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>`;
  const I_MINUS = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M5 12h14"/></svg>`;

  // ---------- toast: pakai elemen toast panel biar gaya & animasi sama ----------
  function toast(msg, err, load) {
    const t = root && root.querySelector("#ytaf-toast");
    if (!t) return;
    clearTimeout(toastTimer);
    t.classList.toggle("err", !!err);
    t.classList.toggle("load", !!load);
    t.innerHTML = (load ? '<span class="ytaf-ldspin"></span>' : "") + esc(msg);
    t.classList.add("show");
    if (!load) toastTimer = setTimeout(() => t.classList.remove("show"), 2400);
  }

  // ---------- CSS tambahan ----------
  function injectCSS() {
    if (document.getElementById("ytaf-cm-css")) return;
    const st = document.createElement("style");
    st.id = "ytaf-cm-css";
    st.textContent = `
#ytaf-root .ytaf-row.ytaf-cm{grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"info act"}
#ytaf-root #ytaf-panel.ytaf-narrow .ytaf-row.ytaf-cm{grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"info act"}
#ytaf-root .ytaf-cm .ytaf-q{align-items:center}
#ytaf-root .ytaf-cm .ytaf-cm-sels{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0;max-width:100%}
#ytaf-root .ytaf-cm-sels .ytaf-selwrap{min-width:0}
#ytaf-root .ytaf-cm-sels .ytaf-sel{max-width:132px}
#ytaf-root .ytaf-cm-sels .ytaf-selwrap::after{right:10px;width:5px;height:5px;margin-top:-3px;border-right-width:1.2px;border-bottom-width:1.2px}
#ytaf-root .ytaf-cm-sels .ytaf-selwrap.dd-open::after{margin-top:-1px}
#ytaf-root .ytaf-opt.cm-mini{color:var(--acc)}
#ytaf-root .ytaf-opt.cm-mini .ytaf-optico{color:currentColor}
#ytaf-root .ytaf-opt.cm-grp{color:var(--acc);cursor:pointer}
#ytaf-root .ytaf-opt.cm-grp .ytaf-optlbl{font-weight:600}
#ytaf-root .ytaf-opt.cm-grp.part .ytaf-ck2{opacity:.55}
#ytaf-root .ytaf-opt.cm-grp .ytaf-mark{font-variant-numeric:tabular-nums}
#ytaf-root .ytaf-opt.cm-grp ~ .ytaf-opt.cm-grp{margin-top:4px;border-top:1px solid var(--hair2)}
#ytaf-root #ytaf-cmdd{position:absolute;z-index:1150;min-width:132px;max-width:280px;max-height:min(300px,calc(100vh - 24px));overflow-y:auto;overscroll-behavior:contain;padding:6px;border-radius:16px;background:var(--popTint);border:1px solid var(--hair2);box-shadow:0 18px 50px rgba(0,0,0,.45),inset 0 1px 0 var(--edgeHi);backdrop-filter:blur(20px) saturate(1.4);-webkit-backdrop-filter:blur(20px) saturate(1.4);scrollbar-width:thin;scrollbar-color:var(--acc) transparent;opacity:0;visibility:hidden;transform:translateY(-4px) scale(.97);transform-origin:top left;transition:opacity .16s,transform .18s cubic-bezier(.22,1.2,.36,1),visibility .16s;pointer-events:none;outline:none}
#ytaf-root #ytaf-cmdd.up{transform-origin:bottom left;transform:translateY(4px) scale(.97)}
#ytaf-root #ytaf-cmdd.open{opacity:1;visibility:visible;transform:none;pointer-events:auto}
#ytaf-root #ytaf-cmdd::-webkit-scrollbar{width:5px}
#ytaf-root #ytaf-cmdd::-webkit-scrollbar-track{background:transparent}
#ytaf-root #ytaf-cmdd::-webkit-scrollbar-thumb{background:linear-gradient(var(--acc),var(--acc2));border-radius:3px}`;
    document.head.appendChild(st);
  }
  // ---------- dropdown custom (replika openDD/placeDD/closeDD panel) ----------
  const DD = { open: false, btn: null, kind: "", items: [], act: -1, raf: 0 };
  const setLbl = (btn, text) => { const l = btn && btn.querySelector(".ytaf-ddlbl"); if (l) l.textContent = text; };
  function ddSetAct(i, scroll) {
    DD.act = i;
    for (let k = 0; k < dd.children.length; k++) dd.children[k].classList.toggle("act", k === i);
    dd.setAttribute("aria-activedescendant", "ytaf-cmopt-" + i);
    if (scroll) { const el = dd.children[i]; if (el) el.scrollIntoView({ block: "nearest" }); }
  }
  function placeDD() {
    if (!DD.btn || !root) return;
    const r = DD.btn.getBoundingClientRect(), vr = root.getBoundingClientRect();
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
    const kind = btn.dataset.cm;
    dd.style.maxHeight = "";
    let items = [];
    if (kind === "v") items = panelSorted(videoFmts()).map(f => ({ value: fkey(f), label: vq(f) + " · " + FRIENDLY(f.vcodec) + " · #" + f.itag, mark: size(f.clen), sel: fkey(f) === selV,
      tip: "Video-only (tanpa audio)\n" + vq(f) + " · " + FRIENDLY(f.vcodec) + " · itag " + f.itag + "\nUkuran ≈ " + size(f.clen) + "\nKlik untuk memilih — hanya 1 video" }));
    else if (kind === "a") items = panelSorted(audioChoices()).map(f => ({ value: fkey(f), label: aq(f) + " · #" + f.itag + (f.track ? " · " + f.track + (f.isDefault ? " ★" : "") : ""), mark: size(f.clen), sel: selA.has(fkey(f)),
      tip: "Audio-only\n" + aq(f) + " · itag " + f.itag + (f.track ? "\nBahasa: " + f.track + (f.isDefault ? " (default ★)" : "") : "") + "\nUkuran ≈ " + size(f.clen) + "\nBisa pilih banyak bahasa · 1 kualitas per bahasa" }));
    else {
      const cs = (data && data.captions) || [];
      if (!cs.length) return;
      const src = subSource();
      const tls = src ? ((data && data.subLangs) || []) : [];
      items = [{ act: "grp", grp: "orig", label: "Terjemahan Asli",
          tip: "Subtitle asli video ini · " + cs.length + " bahasa\nKlik: pilih semua / hapus semua seleksi grup ini" }]
        .concat(cs.map(c => ({ value: subKey(c), grp: "orig", label: c.name + (c.lang ? " (" + c.lang + ")" : ""), mark: c.kind === "asr" ? "auto" : "", sel: selS.has(subKey(c)),
          tip: (c.kind === "asr" ? "Auto-generated (ASR) oleh YouTube" : "Subtitle manual dari kreator") + "\nBahasa: " + c.name + (c.lang ? " (" + c.lang + ")" : "") + "\nKlik untuk pilih / batal pilih" })));
      if (tls.length) {
        items.push({ act: "grp", grp: "tl", label: "Terjemahan Otomatis",
          tip: "Terjemahan mesin YouTube · " + tls.length + " bahasa\nKlik: pilih semua / hapus semua seleksi grup ini" });
        for (const l of tls) items.push({ value: tlKey(l), grp: "tl", label: l.name + " (" + l.lang + ")", mark: "auto", sel: selS.has(tlKey(l)),
          tip: "Terjemahan otomatis YouTube (tlang=" + l.lang + ")\nBahasa tujuan: " + l.name + "\nSumber: " + src.name + "\nKlik untuk pilih / batal pilih" });
        dd.style.maxHeight = "min(420px,calc(100vh - 24px))";
      }
      syncGrps(items);
    }
    if (!items.length) return;
    DD.open = true; DD.btn = btn; DD.kind = kind; DD.items = items;
    DD.act = Math.max(0, items.findIndex(i => i.sel));
    dd.setAttribute("aria-multiselectable", kind === "v" ? "false" : "true");
    dd.setAttribute("aria-label", kind === "v" ? "Pilih video" : kind === "a" ? "Pilih audio (multi)" : "Pilih subtitle (multi)");
    dd.innerHTML = items.map((it, i) =>
      `<button type="button" role="option" id="ytaf-cmopt-${i}" class="ytaf-opt${i === DD.act ? " act" : ""}${it.sel ? " sel" : ""}${it.act ? " cm-mini" : ""}${it.act === "grp" ? " cm-grp" : ""}${it.part ? " part" : ""}" data-cm-opt="${i}" aria-selected="${it.sel ? "true" : "false"}"${it.tip ? ` title="${esc(it.tip)}"` : ""}>` +
      (it.icon ? `<span class="ytaf-optico">${it.icon}</span>` : `<span class="ytaf-ck2">${it.act === "grp" && !it.sel ? I_MINUS : I_CHECK}</span>`) +
      `<span class="ytaf-optlbl">${esc(it.label)}</span>` +
      (it.mark ? `<span class="ytaf-mark">${esc(it.mark)}</span>` : "") + `</button>`).join("");
    btn.setAttribute("aria-expanded", "true");
    const wrap = btn.closest(".ytaf-selwrap"); if (wrap) wrap.classList.add("dd-open");
    placeDD();
    dd.classList.add("open");
    dd.focus({ preventScroll: true });
    const a = dd.children[DD.act]; if (a) a.scrollIntoView({ block: "nearest" });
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
  function syncOpt(k) {
    const el = dd.children[k], it = DD.items[k]; if (!el || !it) return;
    el.classList.toggle("sel", !!it.sel);
    el.setAttribute("aria-selected", it.sel ? "true" : "false");
    if (it.act === "grp") {
      el.classList.toggle("part", !!it.part);
      const ck = el.querySelector(".ytaf-ck2"); if (ck) ck.innerHTML = it.sel ? I_CHECK : I_MINUS;
      const mk = el.querySelector(".ytaf-mark"); if (mk) mk.textContent = it.mark || "";
    }
  }
  function syncGrps(items) {
    for (const h of items) {
      if (h.act !== "grp") continue;
      const mem = items.filter(x => x.grp === h.grp && x.value);
      const n = mem.reduce((t, x) => t + (x.sel ? 1 : 0), 0);
      h.sel = mem.length > 0 && n === mem.length;
      h.part = n > 0 && !h.sel;
      h.mark = n + "/" + mem.length;
    }
  }
  function ddChoose(i) {
    const it = DD.items[i]; if (!it) return;
    if (DD.kind === "v") {
      selV = it.value;
      DD.items.forEach((x, k) => { x.sel = x === it; syncOpt(k); });
      closeDD(); update(); return;
    }
    if (DD.kind === "a") {
      const f = audioChoices().find(x => fkey(x) === it.value); if (!f) return;
      if (selA.has(it.value)) selA.delete(it.value);
      else {
        for (const k of [...selA]) { const o = audioChoices().find(x => fkey(x) === k); if (o && (o.trackId || "") === (f.trackId || "")) selA.delete(k); }
        selA.add(it.value);
      }
      DD.items.forEach((x, k) => { x.sel = selA.has(x.value); syncOpt(k); });
      update(); return;
    }
    if (it.act === "grp") {
      const mem = DD.items.filter(x => x.grp === it.grp && x.value);
      const all = mem.length > 0 && mem.every(x => selS.has(x.value));
      mem.forEach(x => all ? selS.delete(x.value) : selS.add(x.value));
    } else selS.has(it.value) ? selS.delete(it.value) : selS.add(it.value);
    DD.items.forEach(x => { if (x.value) x.sel = selS.has(x.value); });
    syncGrps(DD.items);
    DD.items.forEach((x, k) => syncOpt(k));
    update();
  }
  function onDDKey(e) {
    const n = DD.items.length; if (!n) return;
    const step = d => ddSetAct((DD.act + d + n) % n, true);
    if (e.key === "ArrowDown") { e.preventDefault(); step(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); step(-1); }
    else if (e.key === "Home") { e.preventDefault(); ddSetAct(0, true); }
    else if (e.key === "End") { e.preventDefault(); ddSetAct(n - 1, true); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ddChoose(DD.act); }
    else if (e.key === "Tab" || e.key === "Escape") { e.preventDefault(); closeDD(); }
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const c = e.key.toLowerCase();
      for (let k = 1; k <= n; k++) { const i = (DD.act + k) % n;
        if (DD.items[i].label.toLowerCase().indexOf(c) === 0) { ddSetAct(i, true); break; } }
    }
  }
  function onDDHover(e) {
    const b = e.target.closest(".ytaf-opt"); if (!b) return;
    const i = +b.dataset.cmOpt;
    if (i !== DD.act) ddSetAct(i, false);
  }
  function onScroll() {
    if (!DD.open || DD.raf) return;
    DD.raf = requestAnimationFrame(() => {
      DD.raf = 0;
      if (!DD.open) return;
      if (!DD.btn || !DD.btn.isConnected) return closeDD(false);
      const r = DD.btn.getBoundingClientRect(), vr = root.getBoundingClientRect();
      if (r.bottom < vr.top || r.top > vr.bottom) return closeDD(false);
      const panel = root.querySelector("#ytaf-panel");
      if (panel) { const pr = panel.getBoundingClientRect(), cy = r.top + r.height / 2;
        if (cy < pr.top || cy > pr.bottom) return closeDD(false); }
      placeDD();
    });
  }

  // ---------- baris custom (kelas panel: ytaf-row / ytaf-sel / ytaf-ib) ----------
  function buildRow() {
    if (cm) return;
    injectCSS();
    cm = document.createElement("div");
    cm.className = "ytaf-row ytaf-cm";
    cm.title = "Custom Merge — merge lokal (ffmpeg.wasm) · tanpa re-encode · codec asli · 1 entri unduhan";
    cm.innerHTML =
      '<div class="ytaf-info">' +
        '<div class="ytaf-q"><span class="ytaf-num">MP4</span>' +
          '<div class="ytaf-cm-sels">' +
            '<span class="ytaf-selwrap"><button type="button" class="ytaf-sel ytaf-src ytaf-ddbtn" data-cm="v" aria-haspopup="listbox" aria-expanded="false"><span class="ytaf-ddlbl">Video</span></button></span>' +
            '<span class="ytaf-selwrap"><button type="button" class="ytaf-sel ytaf-src ytaf-ddbtn" data-cm="a" aria-haspopup="listbox" aria-expanded="false"><span class="ytaf-ddlbl">Audio</span></button></span>' +
            '<span class="ytaf-selwrap"><button type="button" class="ytaf-sel ytaf-src ytaf-ddbtn" data-cm="s" aria-haspopup="listbox" aria-expanded="false"><span class="ytaf-ddlbl">Subtitle</span></button></span>' +
          '</div>' +
        '</div>' +
        '<div class="ytaf-meta"></div>' +
      '</div>' +
      '<div class="ytaf-act"><button type="button" class="ytaf-ib" data-cm="go">' + I_DL + '</button></div>';
    vBtn = cm.querySelector('[data-cm="v"]'); aBtn = cm.querySelector('[data-cm="a"]');
    sBtn = cm.querySelector('[data-cm="s"]'); sWrap = sBtn.closest(".ytaf-selwrap");
    metaEl = cm.querySelector(".ytaf-meta"); goBtn = cm.querySelector('[data-cm="go"]');
    cm.addEventListener("click", ev => {
      const b = ev.target.closest("[data-cm]"); if (!b || !cm.contains(b)) return;
      if (b.dataset.cm === "go") return go();
      if (DD.open && DD.btn === b) closeDD();
      else { closeDD(false); openDD(b); }
    });
    cm.addEventListener("keydown", ev => {
      const b = ev.target.closest && ev.target.closest(".ytaf-ddbtn"); if (!b) return;
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { ev.preventDefault(); if (!DD.open || DD.btn !== b) { closeDD(false); openDD(b); } }
    });
    dd = document.createElement("div");
    dd.id = "ytaf-cmdd"; dd.tabIndex = -1; dd.setAttribute("role", "listbox");
    dd.addEventListener("click", ev => { const b = ev.target.closest("[data-cm-opt]"); if (b) ddChoose(+b.dataset.cmOpt); });
    dd.addEventListener("keydown", onDDKey);
    dd.addEventListener("mousemove", onDDHover);
    document.addEventListener("pointerdown", ev => {
      if (DD.open && !ev.composedPath().includes(dd) && !ev.composedPath().includes(DD.btn)) closeDD(false);
    }, true);
    document.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", () => { if (DD.open) closeDD(false); });
  }

  function update() {
    if (!cm || !data) return;
    const v = videoFmts().find(f => fkey(f) === selV);
    const as = selAudios(), a0 = as[0];
    sWrap.hidden = !(data.captions || []).length;
    setLbl(vBtn, v ? "Video · " + vq(v) : "Video");
    setLbl(aBtn, as.length ? "Audio · " + as.length : "Audio");
    setLbl(sBtn, selS.size ? "Subtitle · " + selS.size : "Subtitle");
    vBtn.title = "Video (video-only) — pilih 1" + (v ? " · " + FRIENDLY(v.vcodec) + " · " + size(v.clen) : "");
    aBtn.title = "Audio (audio-only) — bisa pilih banyak bahasa" + (as.length ? "\n" + as.map(f => aq(f) + (f.track ? " · " + f.track : "")).join("\n") : "");
    sBtn.title = "Subtitle — bisa pilih banyak bahasa";
    const tot = (v && v.clen || 0) + as.reduce((t, f) => t + (f.clen || 0), 0);
    metaEl.textContent = data.isLive ? "Live stream tidak bisa diunduh"
      : v && a0 ? "≈ " + size(tot) + " · " + as.length + " audio · " + selS.size + " subtitle · " + FRIENDLY(v.vcodec) + " + " + FRIENDLY(a0.acodec) + " → MP4"
      : "Pilih video & audio dulu";
    const ok = !!(v && a0 && !data.isLive && !busy);
    goBtn.classList.toggle("ytaf-busy", !ok);
    goBtn.disabled = !ok;
    goBtn.title = ok ? "Unduh & Gabung (.mp4)" : data.isLive ? "Live stream tidak bisa diunduh" : "Pilih video & audio dulu";
  }

  function onData(d) {
    data = d;
    closeDD(false);
    if (!data) { if (cm && cm.parentElement) cm.remove(); return; }
    if (data.videoId !== initedVid) {
      initedVid = data.videoId;
      const vs = videoFmts(); selV = vs.length ? fkey(vs[0]) : "";
      selA.clear(); selS.clear();
      const as = audioChoices();
      const p = as.find(f => f.itag === 140 && f.isDefault) || as.find(f => f.isDefault) || as[0];
      if (p) selA.add(fkey(p));
    } else {
      const vs = videoFmts(), as = audioChoices(), cs = data.captions || [];
      if (!vs.some(f => fkey(f) === selV)) selV = vs.length ? fkey(vs[0]) : "";
      for (const k of [...selA]) if (!as.some(f => fkey(f) === k)) selA.delete(k);
      const validS = new Set(cs.map(subKey));
      if (subSource()) for (const l of (data.subLangs || [])) validS.add(tlKey(l));
      for (const k of [...selS]) if (!validS.has(k)) selS.delete(k);
    }
    update(); ensure();
  }

  // ---------- unduh & gabung (protokol add-merge tetap sama) ----------
  async function go() {
    if (busy || !data) return;
    if (data.isLive) return toast("Live stream tidak bisa diunduh", true);
    const v = videoFmts().find(f => fkey(f) === selV);
    const as = selAudios();
    if (!v || !as.length) return toast("Pilih video dan audio dulu", true);
    const a0 = as[0];
    const subs = [];
    for (const k of selS) {
      if (k.indexOf("tl|") === 0) {
        const l = ((data && data.subLangs) || []).find(x => tlKey(x) === k);
        const src = subSource();
        if (l && src) subs.push({ url: setParam(src.baseUrl, "tlang", l.lang), lang: l.lang, name: l.name, kind: "" });
      } else {
        const c = (data.captions || []).find(x => subKey(x) === k);
        if (c) subs.push({ url: c.baseUrl, lang: c.lang, name: c.name, kind: c.kind });
      }
    }
    const key = "merge:" + data.videoId + ":" + v.itag + ":" + as.map(f => fkey(f)).join(",") + ":" + [...selS].join(",");
    if (dlItems.find(x => x.key === key && x.state !== "done" && x.state !== "error")) {
      const tab = root && root.querySelector('.ytaf-tab[data-view="dl"]'); if (tab) tab.click();
      return toast("Sudah ada di daftar unduhan");
    }
    busy = true; update(); toast("Menyiapkan URL…", false, true);
    try {
      const parts = [];
      const push = async (f, role, label, lang, isDefault) => {
        const u = await resolveUrl(f);
        if (!u) throw new Error("URL " + role + " tidak tersedia 🔒");
        parts.push({ role, itag: f.itag, trackId: f.trackId || "", client: (variantOf(f) || {}).client || "?",
          url: u, clen: f.clen || null, mime: (role === "video" ? "video/" : "audio/") + (f.container || "mp4"),
          container: f.container || "mp4", label, lang, isDefault });
      };
      await push(v, "video", vq(v) + " " + FRIENDLY(v.vcodec), "", false);
      const skipped = [];
      for (let i = 0; i < as.length; i++) {
        const f = as[i];
        try { await push(f, "audio", aq(f) + (f.track ? " · " + f.track : ""), trackLang(f), i === 0); }
        catch (e) { if (i === 0) throw e; skipped.push(f.track || ("#" + f.itag)); } // audio tambahan gagal → dilewati
      }
      const name = sanitize(data.title) + " [" + vq(v) + "+" + br(a0.averageBitrate || a0.bitrate) + (as.length > 1 ? " ×" + as.length : "") + " merge].mp4";
      const r = await sendCmd("add-merge", { item: { key, vid: data.videoId, name, mime: "video/mp4",
        durationS: data.durationS || 0, parts, subs } });
      if (!r || !r.ok) throw new Error((r && r.error) || "Gagal menambah unduhan");
      toast(skipped.length ? "Ditambahkan ✔ (audio dilewati: " + skipped.join(", ") + ")" : "Ditambahkan ✔ semua bagian diunduh → merge .mp4 otomatis");
      const tab = root && root.querySelector('.ytaf-tab[data-view="dl"]'); if (tab) tab.click();
    } catch (e) { toast(String(e && e.message || e), true); }
    finally { busy = false; update(); }
  }

  // ---------- sisipkan ke grup "Video + Audio" ----------
  let ownSec = null;
  function ownCSS() {
    let st = document.getElementById("ytaf-cm-own-css");
    if (!st) { st = document.createElement("style"); st.id = "ytaf-cm-own-css"; document.head.appendChild(st); }
    st.textContent =
      "#ytaf-root .ytaf-tbl section[data-cm-own] ~ .ytaf-empty{display:none}" +
      "#ytaf-root .ytaf-tbl section.ytaf-sec[data-cm-own] h3{display:flex}" +
      "#ytaf-root #ytaf-panel.ytaf-cm-own #ytaf-cur{display:none!important}";
  }
  function syncOwn() {
    const p = root && root.querySelector("#ytaf-panel");
    if (p) p.classList.toggle("ytaf-cm-own", !!(ownSec && ownSec.parentElement));
  }
  function dropOwn() {
    if (cm && cm.parentElement) cm.remove();
    if (ownSec && ownSec.parentElement) ownSec.remove();
    syncOwn();
  }
  function mount(parent, ref) {
    if (cm.parentElement === parent) return;
    parent.insertBefore(cm, ref || null);
    if (!RM) { cm.classList.remove("ytaf-anim"); void cm.offsetWidth; cm.classList.add("ytaf-anim"); }
    update();
    if (DD.open) { if (!DD.btn || !DD.btn.isConnected) closeDD(false); else placeDD(); }
  }
  function ensure() {
    const r = document.getElementById("ytaf-root");
    if (!r) return;
    if (obsRoot !== r) {
      if (obs) obs.disconnect();
      obs = new MutationObserver(() => ensure());
      obs.observe(r, { childList: true, subtree: true });
      obsRoot = r;
    }
    root = r;
    const tbl = r.querySelector(".ytaf-tbl");
    if (!tbl || !data) return;
    buildRow();
    if (dd.parentElement !== r) r.appendChild(dd);
    ownCSS();

    let kind = "all", q = "";
    try { kind = localStorage.getItem("yt-af-kind") || "all"; q = (localStorage.getItem("yt-af-q") || "").trim(); } catch (e) {}
    const hasMuxed = (data.formats || []).some(f => f.kind === "muxed");
    const sec = tbl.querySelector('section.ytaf-sec[data-label="Video + Audio"]:not([data-cm-own])');

    if (!videoFmts().length || !audioFmts().length || (kind !== "all" && kind !== "muxed") || q) {
      closeDD(false); dropOwn(); return;
    }
    if (sec) {
      if (ownSec && ownSec.parentElement) ownSec.remove();
      syncOwn();
      const h3 = sec.querySelector("h3");
      mount(sec, h3 ? h3.nextSibling : sec.firstChild);
      return;
    }
    if (hasMuxed) { dropOwn(); return; }

    if (!ownSec || !tbl.contains(ownSec)) {
      ownSec = document.createElement("section");
      ownSec.className = "ytaf-sec";
      ownSec.dataset.label = "Video + Audio";
      ownSec.setAttribute("data-cm-own", "1");
      ownSec.innerHTML = "<h3>Video + Audio <span>custom</span></h3>";
      tbl.insertBefore(ownSec, tbl.firstChild);
    }
    mount(ownSec, null);
    syncOwn();
  }

  window.addEventListener("message", ev => {
    if (ev.origin !== location.origin || !ev.data || ev.data[TAG] !== 1) return;
    const d = ev.data;
    if (d.type === "data") { let p = null; try { p = d.data ? JSON.parse(d.data) : null; } catch (e) {} onData(p); }
    else if (d.type === "resolved") {
      const key = "resolve:" + (d.itag || "") + ":" + (d.track || "") + ":" + (d.client || "");
      const w = waiters.get(key); if (w) { waiters.delete(key); w(d); }
    }
  });
  chrome.runtime.onMessage.addListener(m => { if (m && m[TAGDL] === "state") dlItems = m.items || []; });
  sendCmd("list").then(r => { if (r) dlItems = r.items || []; });
  ensure();
  setInterval(ensure, 1500);
  window.postMessage({ [TAG]: 1, type: "ready" }, location.origin);
})();