// yt-af-panel.js — isolated world youtube.com. Panel semua format + itag/codec, kirim ke .
(() => {
  if (window.__YTAFPanel) return;
  window.__YTAFPanel = true;
  const TAG = "__YTAF__";
  const post = (type, extra) => window.postMessage(Object.assign({ [TAG]: 1, type }, extra || {}), location.origin);

  let data = null, isOpen = true, host = null, root = null, toastTimer = 0;
  let q = "", kindFilter = "all", sortBy = "quality", dense = false;
  const sel = {}, testState = {}, waiters = new Map();
  const fkey = f => f.itag + "|" + (f.trackId || "");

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
    } else if (d.type === "resolved" || d.type === "tested") {
      const key = (d.type === "resolved" ? "resolve" : "test") + ":" + (d.itag || "") + ":" + (d.track || "") + ":" + (d.client || "");
      const w = waiters.get(key);
      if (w) { waiters.delete(key); w(d); }
      if (d.type === "tested") { const k = d.itag + "|" + (d.track || ""); testState[k] = { ok: d.ok, status: d.status }; paintDot(k); }
    }
  });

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
  const sanitize = s => (s || "video").replace(/[\\/:*?"<>|]/g, "_").replace(/\s+/g, " ").trim().slice(0, 140);
  const fmtDur = s => {
    s = s || 0;
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), d = s % 60;
    return (h ? h + ":" + String(m).padStart(2, "0") : String(m)) + ":" + String(d).padStart(2, "0");
  };
  const quality = f => f.kind === "audio"
    ? br(f.averageBitrate || f.bitrate) + (f.sampleRate ? " · " + Math.round(f.sampleRate / 1000) + "kHz" : "")
    : (f.quality || (f.height ? f.height + "p" : "?")) + (f.fps && f.fps > 30 ? f.fps : "");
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
    const c = sel[f.itag];
    return f.variants.find(v => v.client === c && v.url)
      || f.variants.find(v => v.url && !v.cipher)
      || f.variants.find(v => v.url)
      || f.variants[0];
  }
  const appendTitle = (u, name) => u + (u.indexOf("?") < 0 ? "?" : "&") + "title=" + encodeURIComponent(name);

  const CSS = `
[hidden]{display:none!important}
*{box-sizing:border-box;font-family:system-ui,'Segoe UI',Roboto,sans-serif}
#tog{position:fixed;right:16px;bottom:16px;z-index:2147483647;background:linear-gradient(135deg,#ff2d55,#f00 60%,#c11);color:#fff;border:0;border-radius:22px;padding:9px 16px;font-size:13px;font-weight:700;cursor:pointer;box-shadow:0 4px 18px rgba(255,0,60,.45);letter-spacing:.2px}
#tog:hover{filter:brightness(1.1)}
#panel{position:fixed;right:16px;bottom:58px;z-index:2147483647;width:min(980px,96vw);max-height:80vh;display:flex;flex-direction:column;background:#0f1115;color:#e8eaf0;border:1px solid #262b36;border-radius:14px;box-shadow:0 16px 48px rgba(0,0,0,.7);font-size:12px;overflow:hidden}
header{padding:12px 14px;border-bottom:1px solid #262b36;background:linear-gradient(120deg,#171a21,#12151c 55%,#1a1420)}
.ttl{font-size:14px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#fff}
.sub{color:#8b93a3;margin:4px 0 10px;font-size:11px}
.bar{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.bar input[type=search]{background:#171a21;color:#e8eaf0;border:1px solid #2c3340;border-radius:8px;padding:5px 9px;font-size:12px;width:150px;outline:none}
.bar input[type=search]:focus{border-color:#3ea6ff}
.bar select{background:#171a21;color:#e8eaf0;border:1px solid #2c3340;border-radius:8px;padding:5px 6px;font-size:12px}
button{background:#1c212b;color:#e8eaf0;border:1px solid #2c3340;border-radius:8px;padding:5px 9px;font-size:12px;cursor:pointer;transition:background .12s,border-color .12s}
button:hover{background:#252b37;border-color:#3a4252}
button.primary{background:linear-gradient(135deg,#ff2d55,#d10f3f);border-color:#ff2d55;color:#fff;font-weight:700}
button.primary:hover{filter:brightness(1.1)}
.chip{border-radius:16px;padding:4px 11px}
.chip.on{background:#3ea6ff;border-color:#3ea6ff;color:#04101c;font-weight:700}
.tbl{overflow:auto;padding:0 14px;scrollbar-width:thin;scrollbar-color:#ff2d55 #171a21}
.tbl::-webkit-scrollbar{width:10px;height:10px}
.tbl::-webkit-scrollbar-track{background:#171a21}
.tbl::-webkit-scrollbar-thumb{background:linear-gradient(#ff2d55,#3ea6ff);border-radius:6px;border:2px solid #171a21}
.tbl::-webkit-scrollbar-thumb:hover{background:linear-gradient(#ff5577,#6fc0ff)}
h3{margin:14px 0 6px;font-size:12px;color:#ff2d55;position:sticky;top:0;background:#0f1115;padding:4px 0;z-index:2}
h3 span{color:#8b93a3;font-weight:400}
table{width:100%;border-collapse:collapse}
th,td{padding:6px 7px;text-align:left;border-bottom:1px solid #1c212b;vertical-align:top}
.dense th,.dense td{padding:3px 6px}
th{color:#8b93a3;font-weight:600;position:sticky;top:26px;background:#0f1115;z-index:1}
.mono{font-family:Consolas,monospace}
.dim{color:#778092;font-size:10px}
td select{background:#171a21;color:#e8eaf0;border:1px solid #2c3340;border-radius:6px;font-size:11px;max-width:130px}
.act{white-space:nowrap}
.act button{margin-right:3px}
.dot{border:0;background:none;font-size:14px;padding:0 2px;cursor:pointer}
.na{color:#ff5577}
footer{padding:9px 14px;border-top:1px solid #262b36;color:#778092;font-size:10px;line-height:1.55;background:#12151c}
#toast{position:fixed;top:70px;right:16px;z-index:2147483647;background:#0a7d32;color:#fff;padding:9px 13px;border-radius:10px;font-size:12px;max-width:440px;box-shadow:0 6px 20px rgba(0,0,0,.5)}
#toast.err{background:#b3261e}`;

  function ensureHost() {
    if (host) return;
    host = document.createElement("div");
    host.id = "yt-af-host";
    root = host.attachShadow({ mode: "open" });
    root.innerHTML = '<style>' + CSS + '</style><button id="tog" hidden></button><section id="panel" hidden></section><div id="toast" hidden></div>';
    document.documentElement.appendChild(host);
    root.getElementById("tog").addEventListener("click", () => { isOpen = !isOpen; render(); });
    root.addEventListener("click", onClick);
    root.addEventListener("change", onChange);
    root.addEventListener("input", onInput);
  }

  function visibleFormats() {
    if (!data) return [];
    let list = data.formats.slice();
    if (kindFilter !== "all") list = list.filter(f => f.kind === kindFilter);
    if (q) {
      const t = q.toLowerCase();
      list = list.filter(f => String(f.itag).indexOf(t) >= 0 || codecText(f).toLowerCase().indexOf(t) >= 0 || (f.codecs || "").toLowerCase().indexOf(t) >= 0 || quality(f).toLowerCase().indexOf(t) >= 0 || (f.container || "").indexOf(t) >= 0);
    }
    const key = { quality: f => (f.height || 0) * 100 + (f.fps || 0), size: f => f.clen || 0, bitrate: f => f.bitrate || 0, itag: f => -f.itag }[sortBy];
    list.sort((a, b) => key(b) - key(a));
    return list;
  }

  function render() {
    ensureHost();
    const tog = root.getElementById("tog"), panel = root.getElementById("panel");
    if (!data || !data.formats || !data.formats.length) { tog.hidden = true; panel.hidden = true; return; }
    tog.hidden = false;
    tog.textContent = "🎬 " + data.formats.length + " format";
    panel.hidden = !isOpen;
    if (!isOpen) return;
    const list = visibleFormats();
    const groups = [["muxed", "▶ Video + Audio (progressive)"], ["video", "🎞 Video only"], ["audio", "🎵 Audio only"]];
    let html = '<header><div class="ttl">' + esc(data.title || data.videoId) + '</div>' +
      '<div class="sub">' + esc(data.author || "") + " · " + esc(data.videoId) + " · " + fmtDur(data.durationS) +
      " · client: " + esc((data.clients || []).join(", ")) +
      ' · <span class="mono">sig ' + (data.solver && data.solver.sig ? "✔" : "✘") + " / n " + (data.solver && data.solver.n ? "✔" : "✘") + '</span></div>' +
      '<div class="bar">' +
      '<input type="search" id="q" placeholder="cari itag / codec…" value="' + esc(q) + '">' +
      '<button class="chip' + (kindFilter === "all" ? " on" : "") + '" data-k="all">Semua</button>' +
      '<button class="chip' + (kindFilter === "video" ? " on" : "") + '" data-k="video">Video</button>' +
      '<button class="chip' + (kindFilter === "audio" ? " on" : "") + '" data-k="audio">Audio</button>' +
      '<button class="chip' + (kindFilter === "muxed" ? " on" : "") + '" data-k="muxed">Muxed</button>' +
      '<select id="sort"><option value="quality"' + (sortBy === "quality" ? " selected" : "") + '>urut: kualitas</option><option value="size"' + (sortBy === "size" ? " selected" : "") + '>urut: ukuran</option><option value="bitrate"' + (sortBy === "bitrate" ? " selected" : "") + '>urut: bitrate</option><option value="itag"' + (sortBy === "itag" ? " selected" : "") + '>urut: itag</option></select>' +
      '<button data-act="dense">' + (dense ? "▤ Rapat" : "▦ Longgar") + '</button>' +
      '<button data-act="refresh">🔄 Refresh</button>' +
      '<button data-act="more">➕ Client</button>' +
      '<button data-act="testall">🧪 Test semua</button>' +
      '<button data-act="close" class="primary">✕ Tutup</button>' +
      '</div></header><div class="tbl' + (dense ? " dense" : "") + '">';
    let shown = 0;
    for (const g of groups) {
      const rows = list.filter(f => f.kind === g[0]);
      if (!rows.length) continue;
      shown += rows.length;
      html += '<h3>' + g[1] + ' <span>(' + rows.length + ')</span></h3><table><thead><tr>' +
        '<th>itag</th><th>kualitas</th><th>codec</th><th>kontainer</th><th>ukuran</th><th>bitrate</th><th>track</th><th>sumber</th><th>tes</th><th>aksi</th>' +
        '</tr></thead><tbody>';
      for (const f of rows) html += rowHtml(f);
      html += '</tbody></table>';
    }
    if (!shown) html += '<h3> nggak ada yang cocok <span>(0)</span></h3>';
    html += '</div><footer>⬇ Download (nama file berisi itag + codec). 🔴 = URL ditolak/403 atau itag tidak tersedia di client tanpa PO-token; coba ➕ Client / 🔄. 🐌 = n-param belum di-transform (lambat). Sumber "player" = URL asli yang sedang diputar (paling stabil).</footer>';
    panel.innerHTML = html;
    for (const itag of Object.keys(testState)) paintDot(itag);
  }

  function rowHtml(f) {
    const v = variantOf(f);
    const hasUrl = !!(v && v.url);
    const opts = f.variants.map(x =>
      '<option value="' + esc(x.client) + '"' + (v && x.client === v.client ? " selected" : "") + (x.url ? "" : " disabled") + '>' +
      esc(x.client) + (x.url ? (x.cipher ? " 🔒" : x.throttled ? " 🐌" : "") : " (no url)") + '</option>').join("");
    const track = f.track ? esc(f.track) + (f.isDefault ? " ★" : "") : (f.lang ? esc(f.lang) : "—");
    const st = testState[fkey(f)];
    const dot = !st ? "⚪" : st.status === -1 ? "🟡" : st.ok ? "🟢" : "🔴";
    return '<tr>' +
      '<td class="mono">' + f.itag + '</td>' +
      '<td>' + esc(quality(f)) + (f.kind !== "audio" && f.width ? '<div class="dim">' + f.width + "×" + f.height + (f.fps ? " @" + f.fps + "fps" : "") + '</div>' : "") + '</td>' +
      '<td>' + esc(codecText(f)) + '<div class="dim mono">' + esc(f.codecs || "?") + '</div></td>' +
      '<td>' + esc(f.container || "?") + '</td>' +
      '<td>' + size(f.clen) + '</td>' +
      '<td>' + br(f.bitrate) + '</td>' +
      '<td>' + track + '</td>' +
      '<td><select data-key="' + esc(fkey(f)) + '">' + opts + '</select></td>' +
      '<td><button class="dot" data-act="test" data-key="' + esc(fkey(f)) + '" title="tes URL (range 0-0)">' + dot + '</button></td>' +
      '<td class="act">' +
      // '<button data-act="dwn" data-key="' + esc(fkey(f)) + '" title="Download"' + (hasUrl ? "" : ' class="na"') + '>⬇ Dwn</button>' +
      '<button data-act="copy" data-key="' + esc(fkey(f)) + '" title="Salin URL">⧉</button>' +
      '<button data-act="open" data-key="' + esc(fkey(f)) + '" title="Buka di tab baru (fallback)">↗</button>' +
      '</td></tr>';
  }

  function paintDot(k) {
    const b = root && root.querySelector('button[data-act="test"][data-key="' + k + '"]');
    if (!b) return;
    const st = testState[k];
    b.textContent = !st ? "⚪" : st.status === -1 ? "🟡" : st.ok ? "🟢" : "🔴";
    b.title = st && st.status > 0 ? "HTTP " + st.status : "tes URL";
  }

  function toast(msg, err) {
    ensureHost();
    const t = root.getElementById("toast");
    t.textContent = msg;
    t.className = err ? "err" : "";
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 4000);
  }

  async function freshUrl(f) {
    const v = variantOf(f);
    if (!v) return null;
    if (v.client === "player") return v.url;
    if (!v.url) return null;
    const r = await request("resolve", { itag: f.itag, track: f.trackId || "", client: v.client }, 12000);
    return (r && r.url) || v.url;
  }
  async function download(f) {
    toast("Mengambil URL...");
    const url = await freshUrl(f);
    if (!url) { toast("Itag " + f.itag + " nggak punya URL hidup di client tanpa PO-token. Coba ➕ Client / 🔄.", true); return; }
    const name = fileName(f);
    toast("Mengunduh " + name + " …");
    try {
      const b = await (await fetch(url)).blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      toast("Terunduh ✔ " + name);
    } catch (e) { toast("Gagal: " + e + " → buka tab.", true); window.open(appendTitle(url, name), "_blank"); }
  }
  async function testOne(f) {
    const k = fkey(f), v = variantOf(f);
    if (!v || !v.url) { testState[k] = { ok: false, status: 0 }; paintDot(k); return; }
    testState[k] = { ok: null, status: -1 }; paintDot(k);
    const r = await request("test", { itag: f.itag, track: f.trackId || "", url: v.url }, 15000);
    testState[k] = r ? { ok: r.ok, status: r.status } : { ok: false, status: 0 };
    paintDot(k);
  }
  async function testAll() {
    const list = visibleFormats();
    let i = 0;
    const worker = async () => { while (i < list.length) { const f = list[i++]; await testOne(f); } };
    await Promise.all([worker(), worker(), worker()]);
    toast("Tes selesai.");
  }

  async function onClick(ev) {
    const b = ev.target.closest("button");
    if (!b) return;
    if (b.dataset.k) { kindFilter = b.dataset.k; render(); return; }
    const act = b.dataset.act;
    if (!act) return;
    if (act === "close") { isOpen = false; render(); return; }
    if (act === "dense") { dense = !dense; render(); return; }
    if (act === "refresh") { post("refresh"); toast("Refresh…"); return; }
    if (act === "more") { post("clients", { clients: ["tv_downgraded", "ios_producer"] }); toast("Fetch client tambahan…"); return; }
    if (act === "testall") { testAll(); return; }
    const itag = parseInt(b.dataset.itag, 10);
    const f = data && data.formats.find(x => fkey(x) === b.dataset.key);
    if (!f) return;
    if (act === "test") { testOne(f); return; }
    if (act === "copy") {
      const u = await freshUrl(f);
      if (!u) { toast("URL nggak tersedia 🔒", true); return; }
      try { await navigator.clipboard.writeText(u); toast("URL disalin ✔"); }
      catch (e) { toast("Gagal salin: " + e, true); }
      return;
    }
    if (act === "open") {
      const u = await freshUrl(f);
      if (u) window.open(appendTitle(u, fileName(f)), "_blank");
      else toast("URL nggak tersedia 🔒", true);
      return;
    }
    // if (act === "dwn") download(f);
  }
  function onChange(ev) {
    const s = ev.target.closest("select");
    if (!s) return;
    if (s.id === "sort") { sortBy = s.value; render(); return; }
    if (s.dataset.key) sel[s.dataset.key] = s.value;
  }
  function onInput(ev) {
    const s = ev.target.closest("#q");
    if (s) { q = s.value; render(); const n = root.getElementById("q"); if (n) { n.focus(); n.setSelectionRange(q.length, q.length); } }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => { ensureHost(); post("ready"); }, { once: true });
  else { ensureHost(); post("ready"); }
})();