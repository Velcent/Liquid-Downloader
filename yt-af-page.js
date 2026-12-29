// yt-af-page.js — MAIN world youtube.com.
// Kumpulkan SEMUA format (muxed / video-only / audio-only) dari player response,
// pecahkan signature & n-param bila perlu, kirim hasilnya ke panel (isolated world).
(() => {
  if (window.__YTAFPage) return;
  window.__YTAFPage = true;

  const TAG = "__YTAF__";
  const post = (type, data) =>
    window.postMessage({ [TAG]: 1, type, data: JSON.stringify(data === undefined ? null : data) }, location.origin);

  const CLIENTS = {
    visionos: { clientName: "VISIONOS", clientVersion: "1.02", deviceMake: "Apple", deviceModel: "RealityDevice17,1", osName: "visionOS", osVersion: "26.5.23O471" },
    tv_samsung: { clientName: "TVHTML5", clientVersion: "5.20260707", deviceMake: "Samsung", deviceModel: "UKS9800", osName: "Tizen", osVersion: "2.4.0" },
    tv_downgraded: { clientName: "TVHTML5", clientVersion: "5.20260707" },
    ios_producer: { clientName: "IOS_PRODUCER", clientVersion: "0.147.945", deviceMake: "Apple", deviceModel: "iPhone16,2", osName: "iPhone", osVersion: "18.3.2.22D82" },
    web: null
  };
  const PRIO = { player: 0, visionos: 1, tv_samsung: 2, tv_downgraded: 3, ios_producer: 4, page: 5, web: 6 };

  const prCache = new Map();      // videoId|client -> {t, pr}
  const rawById = new Map();      // itag|client -> format mentah
  const playerUrls = new Map();   // itag -> URL media asli yang sedang diputar (n/sig/pot sudah beres)
  let solver = { url: null, sig: null, n: null };
  let solverPromise = null;
  let current = null, lastData = null, booting = false, emitTimer = 0;

  const cfg = () => (window.ytcfg && window.ytcfg.data_) || {};
  const abs = u => !u ? null : u.startsWith("//") ? "https:" + u : u.startsWith("/") ? location.origin + u : u;

  function videoId() {
    const u = new URL(location.href);
    const v = u.searchParams.get("v");
    if (v) return v;
    const m = u.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]{11})/);
    return m ? m[1] : null;
  }

  // ---- util query string: edit tanpa re-encode parameter lain (signature tetap valid) ----
  function stripParams(url, names) {
    const i = url.indexOf("?");
    if (i < 0) return url;
    const q = url.slice(i + 1).split("&").filter(kv => names.indexOf(kv.split("=")[0]) < 0);
    return url.slice(0, i) + (q.length ? "?" + q.join("&") : "");
  }
  function setParam(url, name, val) {
    const re = new RegExp("([?&])" + name + "=[^&]*");
    const enc = encodeURIComponent(val);
    return re.test(url) ? url.replace(re, (m, p1) => p1 + name + "=" + enc)
                        : url + (url.indexOf("?") < 0 ? "?" : "&") + name + "=" + enc;
  }

  // ---- hook fetch & XHR: tangkap player response asli + URL googlevideo yang lagi diputar ----
  const origFetch = window.fetch.bind(window);
  window.fetch = async function (...args) {
    const res = await origFetch(...args);
    try {
      const a0 = args[0];
      const u = typeof a0 === "string" ? a0 : (a0 && a0.url) || "";
      if (/\/youtubei\/v1\/player(?:[?/]|$)/.test(u)) {
        res.clone().json().then(pr => { if (pr && pr.streamingData) ingest(pr, "page"); }).catch(() => {});
      } else if (/googlevideo\.com\/videoplayback/.test(u)) {
        noteMediaUrl(u);
      }
    } catch (e) {}
    return res;
  };
  const XO = XMLHttpRequest.prototype.open, XS = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, u) { this.__YTAFUrl = u; return XO.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function () {
    this.addEventListener("load", () => {
      try {
        const u = this.responseURL || this.__YTAFUrl || "";
        if (/\/youtubei\/v1\/player(?:[?/]|$)/.test(u)) {
          let pr = null;
          if (this.responseType === "json") pr = this.response;
          else if (!this.responseType || this.responseType === "text") pr = JSON.parse(this.responseText);
          if (pr && pr.streamingData) ingest(pr, "page");
        } else if (/googlevideo\.com\/videoplayback/.test(u)) noteMediaUrl(u);
      } catch (e) {}
    });
    return XS.apply(this, arguments);
  };
  function noteMediaUrl(u) {
    try {
      const full = abs(u);
      const itag = (full.match(/[?&]itag=(\d+)/) || [])[1];
      if (!itag) return;
      const xt = decodeURIComponent((full.match(/[?&]xtags=([^&]+)/) || [])[1] || "");
      const lang = (xt.match(/(?:^|:)lang=([^:]+)/) || [])[1] || "";
      playerUrls.set(itag + "|" + lang, { url: stripParams(full, ["range", "rn", "rbuf", "ump"]), t: Date.now() });
    } catch (e) {}
  }

  // ---- innertube: minta player response per client ----
  async function fetchPlayer(vid, client) {
    const key = vid + "|" + client;
    const c = prCache.get(key);
    if (c && Date.now() - c.t < 120000) return c.pr;
    const base = cfg().INNERTUBE_CONTEXT || { client: { clientName: "WEB", clientVersion: "2.20240726.00.00", hl: "en", gl: "US" } };
    const ctx = JSON.parse(JSON.stringify(base));
    if (client !== "web") {
      ctx.client = Object.assign({}, CLIENTS[client], { hl: "en", gl: "US", timeZone: "UTC", utcOffsetMinutes: 0 });
      const vd = cfg().VISITOR_DATA;
      if (vd) ctx.client.visitorData = vd;
      if (client === "tv") ctx.thirdParty = { embedUrl: "https://www.youtube.com/" };
    }
    const apiKey = cfg().INNERTUBE_API_KEY;
    const url = "https://www.youtube.com/youtubei/v1/player?prettyPrint=false" + (apiKey ? "&key=" + apiKey : "");
    const res = await origFetch(url, {
      method: "POST",
      credentials: client === "web" ? "include" : "omit",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ context: ctx, videoId: vid, contentCheckOk: true, racyCheckOk: true })
    });
    const pr = await res.json();
    prCache.set(key, { t: Date.now(), pr });
    return pr;
  }

  // ---- solver signature & n (best effort, pola ala yt-dlp) ----
  function sliceBalanced(s, i, open, close) {
    let depth = 0, q = null, esc = false;
    for (let j = i; j < s.length; j++) {
      const c = s[j];
      if (q) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === q) q = null; continue; }
      if (c === '"' || c === "'" || c === "`") { q = c; continue; }
      if (c === open) depth++;
      else if (c === close) { depth--; if (!depth) return s.slice(i, j + 1); }
    }
    return null;
  }
  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  function extractSig(js) {
    const re = /\b([a-zA-Z0-9$]{2,})\s*=\s*function\(\s*([a-zA-Z0-9$]+)\s*\)\s*{\s*\2\s*=\s*\2\.split\(\s*(?:""|'')\s*\)\s*;([\s\S]+?return\s+\2\.join\(\s*(?:""|'')\s*\))\s*}/;
    const m = js.match(re);
    if (!m) return null;
    const arg = m[2];
    const body = arg + "=" + arg + '.split("");' + m[3];
    const objName = (body.match(/\b([a-zA-Z0-9$]+)\.[a-zA-Z0-9$]+\(/) || [])[1];
    let helper = "";
    if (objName) {
      const decl = js.match(new RegExp("(?:var\\s+)?" + escRe(objName) + "\\s*=\\s*\\{"));
      if (decl) {
        const objSrc = sliceBalanced(js, decl.index + decl[0].length - 1, "{", "}");
        if (objSrc) helper = "var " + objName + "=" + objSrc + ";";
      }
    }
    try { return new Function(arg, helper + body); } catch (e) { return null; }
  }

  function extractN(js) {
    const pats = [
      /\.get\("n"\)\)&&\(b=([a-zA-Z0-9$]+)(?:\[(\d+)\])?\([a-zA-Z0-9]\)/,
      /\.get\("n"\)\)&&\([a-zA-Z0-9$]+=([a-zA-Z0-9$]+)(?:\[(\d+)\])?\([a-zA-Z0-9$]+\)/,
      /\.get\("n"\)\)&&\([a-zA-Z0-9$]+=([a-zA-Z0-9$]+)(?:\[(\d+)\])?\(/,
      /\b([a-zA-Z0-9$]+)(?:\[(\d+)\])?\([a-zA-Z0-9]\);[^{}]{0,200}?\.set\("n"/
    ];
    let name = null, idx = null;
    for (const p of pats) {
      const m = js.match(p);
      if (m) { name = m[1]; idx = m[2] !== undefined ? parseInt(m[2], 10) : null; break; }
    }
    if (!name) return null;
    try {
      if (idx !== null) {
        const decl = js.match(new RegExp("(?:var\\s+)?" + escRe(name) + "\\s*=\\s*\\["));
        if (!decl) return null;
        const arrSrc = sliceBalanced(js, decl.index + decl[0].length - 1, "[", "]");
        if (!arrSrc) return null;
        const arr = new Function("return " + arrSrc)();
        return typeof arr[idx] === "function" ? arr[idx] : null;
      }
      let decl = js.match(new RegExp("(?:var\\s+)?" + escRe(name) + "\\s*=\\s*function\\s*\\(\\s*([a-zA-Z0-9$]+)\\s*\\)\\s*\\{"));
      if (!decl) decl = js.match(new RegExp("function\\s+" + escRe(name) + "\\s*\\(\\s*([a-zA-Z0-9$]+)\\s*\\)\\s*\\{"));
      if (!decl) return null;
      const bodySrc = sliceBalanced(js, decl.index + decl[0].length - 1, "{", "}");
      if (!bodySrc) return null;
      return new Function(decl[1], bodySrc.slice(1, -1));
    } catch (e) { return null; }
  }

  function getSolver() {
    let url = abs(cfg().PLAYER_JS_URL);
    if (!url) {
      const s = document.querySelector('script[src*="/s/player/"]');
      url = s ? abs(s.src) : null;
    }
    if (!url) return Promise.resolve(solver);
    if (solverPromise && solver.url === url) return solverPromise;
    solver = { url, sig: null, n: null };
    solverPromise = origFetch(url).then(r => r.text()).then(js => {
      solver.sig = extractSig(js);
      solver.n = extractN(js);
      return solver;
    }).catch(() => solver);
    return solverPromise;
  }

  async function resolveUrl(f) {
    let url = f.url || null, cipher = false, throttled = false;
    const sc = f.signatureCipher || f.cipher;
    if (!url && sc) {
      const p = new URLSearchParams(sc);
      url = p.get("url");
      const s = p.get("s"), sp = p.get("sp") || "signature";
      const sv = await getSolver();
      if (url && s && sv.sig) {
        try {
          const sig = sv.sig(s);
          if (typeof sig === "string" && sig) url = url + "&" + sp + "=" + encodeURIComponent(sig);
          else cipher = true;
        } catch (e) { cipher = true; }
      } else cipher = true;
    }
    if (url && /[?&]n=/.test(url)) {
      const n = (url.match(/[?&]n=([^&]+)/) || [])[1];
      const sv = await getSolver();
      if (sv.n) {
        try {
          const nn = sv.n(decodeURIComponent(n));
          if (typeof nn === "string" && nn && nn !== n) url = setParam(url, "n", nn);
          else throttled = true;
        } catch (e) { throttled = true; }
      } else throttled = true;
    }
    return { url, cipher, throttled };
  }

  // ---- normalisasi & merge ----
  function findRaw(pr, itag, trackId) {
    const sd = pr.streamingData || {};
    return (sd.formats || []).concat(sd.adaptiveFormats || []).find(f =>
      f.itag === itag && ((f.audioTrack && f.audioTrack.id) || "") === (trackId || "")) || null;
  }
  function normFormats(pr, client) {
    const out = [];
    const sd = pr.streamingData || {};
    const push = (f, kind) => {
      if (!f || !f.itag) return;
      const mime = (f.mimeType || "").split(";");
      const codecs = ((mime.slice(1).join(";").match(/codecs="([^"]+)"/) || [])[1]) || "";
      const parts = codecs.split(",").map(x => x.trim()).filter(Boolean);
      out.push({
        itag: f.itag, kind,
        container: (mime[0].split("/")[1] || "").replace("x-m4a", "m4a"),
        codecs,
        vcodec: kind === "audio" ? null : (parts[0] || null),
        acodec: kind === "audio" ? (parts[0] || null) : (parts[1] || null),
        width: f.width || null, height: f.height || null, fps: f.fps || null,
        quality: f.qualityLabel || null,
        bitrate: f.bitrate || null, averageBitrate: f.averageBitrate || null,
        clen: parseInt(f.contentLength, 10) || null,
        durMs: parseInt(f.approxDurationMs, 10) || null,
        sampleRate: f.audioSampleRate || null, channels: f.audioChannels || null,
        track: (f.audioTrack && f.audioTrack.displayName) || null,
        trackId: (f.audioTrack && f.audioTrack.id) || null,
        isDefault: !!(f.audioTrack && f.audioTrack.audioIsDefault),
        lang: f.language || null,
        client
      });
    };
    (sd.formats || []).forEach(f => push(f, "muxed"));
    (sd.adaptiveFormats || []).forEach(f => push(f, /^audio\//.test(f.mimeType || "") ? "audio" : "video"));
    return out;
  }

  async function ingest(pr, client) {
    const vd = pr.videoDetails;
    const vid = vd && vd.videoId;
    if (!vid || vid !== videoId()) return;
    prCache.set(vid + "|" + client, { t: Date.now(), pr });
    if (!current || current.videoId !== vid) { current = { videoId: vid, entries: new Map(), clients: [] }; playerUrls.clear(); }
    current.title = vd.title; current.author = vd.author;
    current.durationS = parseInt(vd.lengthSeconds, 10) || 0;
    current.isLive = !!vd.isLive;
    const ctr = pr.captions && pr.captions.playerCaptionsTracklistRenderer;
    const cts = (ctr && ctr.captionTracks) || [];
    if (cts.length && cts.length >= ((current.captions || []).length)) {
      current.captions = cts.map(t => ({
        lang: t.languageCode || "",
        name: (t.name && (t.name.simpleText || (t.name.runs || []).map(r => r.text).join(""))) || t.languageCode || "Subtitle",
        kind: t.kind || "", vssId: t.vssId || "", baseUrl: abs(t.baseUrl),
        isTranslatable: t.isTranslatable !== false
      })).filter(t => t.baseUrl);
    }
    // daftar bahasa "Terjemahkan otomatis" yang tersembunyi di menu YouTube
    const tls = (ctr && ctr.translationLanguages) || [];
    if (tls.length && tls.length >= ((current.subLangs || []).length)) {
      const seen = new Set();
      current.subLangs = tls.map(l => ({
        lang: l.languageCode || "",
        name: (l.languageName && (l.languageName.simpleText || (l.languageName.runs || []).map(r => r.text).join(""))) || l.languageCode || ""
      })).filter(l => { if (!l.lang || seen.has(l.lang)) return false; seen.add(l.lang); return true; })
        .sort((a, b) => a.name.localeCompare(b.name));
    }
    if (current.clients.indexOf(client) < 0) current.clients.push(client);
    for (const nf of normFormats(pr, client)) {
      const key = nf.itag + "|" + (nf.trackId || "");
      const raw = findRaw(pr, nf.itag, nf.trackId);
      if (raw) rawById.set(key + "|" + client, raw);
      let e = current.entries.get(key);
      if (!e) { e = { info: nf, variants: [] }; current.entries.set(key, e); }
      else if (!e.info.track && nf.track) e.info = nf;
      const r = await resolveUrl(raw || {});
      const v = { client, url: r.url, cipher: r.cipher, throttled: r.throttled, t: Date.now() };
      const i = e.variants.findIndex(x => x.client === client);
      if (i >= 0) { if (v.url || !e.variants[i].url) e.variants[i] = v; }
      else e.variants.push(v);
    }
    emit();
  }

  function emit() {
    if (!current) return;
    const formats = [];
    for (const e of current.entries.values()) {
      let variants = e.variants.slice();
      const lang = (e.info.trackId || "").split(".")[0];
      const pu = playerUrls.get(e.info.itag + "|" + lang)
        || (e.info.isDefault ? playerUrls.get(e.info.itag + "|") : null);
      if (pu && Date.now() - pu.t < 600000) {
        variants = variants.filter(v => v.client !== "player");
        variants.push({ client: "player", url: pu.url, cipher: false, throttled: false, t: pu.t });
      }
      variants.sort((a, b) => (PRIO[a.client] === undefined ? 9 : PRIO[a.client]) - (PRIO[b.client] === undefined ? 9 : PRIO[b.client]));
      formats.push(Object.assign({}, e.info, { variants }));
    }
    formats.sort((a, b) => (b.height || 0) - (a.height || 0) || (b.bitrate || 0) - (a.bitrate || 0)
      || (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0)
      || String(a.trackId || "").localeCompare(String(b.trackId || "")));
    lastData = {
      videoId: current.videoId, title: current.title, author: current.author,
      durationS: current.durationS, isLive: current.isLive, clients: current.clients,
      solver: { sig: !!solver.sig, n: !!solver.n }, formats, captions: current.captions || [], subLangs: current.subLangs || [], ts: Date.now()
    };
    post("data", lastData);
  }
  function scheduleEmit() { clearTimeout(emitTimer); emitTimer = setTimeout(() => { if (current) emit(); }, 800); }

  // ---- boot + navigasi SPA YouTube ----
  async function boot() {
    const vid = videoId();
    if (!vid) { lastData = null; post("data", null); return; }
    if (booting) return;
    booting = true;
    try {
      if (!current || current.videoId !== vid) { current = null; playerUrls.clear(); }
      const pr0 = window.ytInitialPlayerResponse;
      if (pr0 && pr0.videoDetails && pr0.videoDetails.videoId === vid && pr0.streamingData) await ingest(pr0, "page");
      for (const c of ["visionos", "tv_samsung", "tv_downgraded", "ios_producer"]) {
        try { await ingest(await fetchPlayer(vid, c), c); } catch (e) {}
      }
    } finally { booting = false; }
  }
  window.addEventListener("yt-navigate-finish", () => { prCache.clear(); boot(); });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true });
  else boot();

  // ---- bridge pesan dari panel ----
  window.addEventListener("message", async ev => {
    if (ev.origin !== location.origin || !ev.data || ev.data[TAG] !== 1) return;
    const d = ev.data;
    if (d.type === "ready") { if (lastData) post("data", lastData); else boot(); }
    else if (d.type === "refresh") { prCache.clear(); boot(); }
    else if (d.type === "clients") {
      for (const c of d.clients || []) {
        if (c !== "web" && !CLIENTS[c]) continue;
        try { await ingest(await fetchPlayer(videoId(), c), c); } catch (e) {}
      }
    }
    else if (d.type === "resolve") {
      const itag = d.itag, client = d.client;
      try {
        const track = d.track || "";
        if (client === "player") {
          const pu = playerUrls.get(itag + "|" + track.split(".")[0]) || playerUrls.get(itag + "|");
          post("resolved", { itag, track, client, url: pu ? pu.url : null });
          return;
        }
        const vid = videoId();
        const rkey = itag + "|" + track + "|" + client;
        const cached = prCache.get(vid + "|" + client);
        let raw = rawById.get(rkey);
        if (!cached || Date.now() - cached.t > 120000) {
          const pr = await fetchPlayer(vid, client);
          raw = findRaw(pr, itag, track) || raw;
          if (raw) rawById.set(rkey, raw);
        }
        const r = raw ? await resolveUrl(raw) : { url: null, cipher: true, throttled: false };
        post("resolved", { itag, track, client, url: r.url, cipher: r.cipher, throttled: r.throttled });
      } catch (e) { post("resolved", { itag, track: d.track || "", client, url: null, error: String(e) }); }
    }
    else if (d.type === "test") {
      try {
        const r = await origFetch(setParam(d.url, "range", "0-0"));
        try { if (r.body) r.body.cancel(); } catch (e) {}
        post("tested", { itag: d.itag, track: d.track || "", ok: r.ok, status: r.status });
      } catch (e) { post("tested", { itag: d.itag, track: d.track || "", ok: false, status: 0 }); }
    }
  });
})();