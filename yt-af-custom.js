// yt-af-custom.js — baris "Custom Merge" di grup "Video + Audio".
// Pilih video-only + audio-only, centang multi-audio & multi-subtitle per bahasa,
// kirim SATU job merge ke background → 1 entri unduhan → .mp4 otomatis (codec asli).
(() => {
  if (window.__YTAFCustom) return;
  window.__YTAFCustom = true;
  const TAG = "__YTAF__", TAGDL = "__YTAF_DL__";
  let data = null, dlItems = [], open = false, busy = false, cm = null, obs = null, obsRoot = null;
  let selV = "", selA = "";
  const checkedTracks = new Set(), checkedSubs = new Set(), waiters = new Map();
  let vSel, aSel, tracksWrap, tracksBox, subsWrap, subsBox, info, statusEl, goBtn, body;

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
  const sendCmd = (cmd, extra) => chrome.runtime.sendMessage(Object.assign({ [TAGDL]: "cmd", cmd }, extra || {})).catch(() => null);
  const videoFmts = () => (data && data.formats || []).filter(f => f.kind === "video");
  const audioFmts = () => (data && data.formats || []).filter(f => f.kind === "audio");
  const variantOf = f => f.variants.find(v => v.url && !v.cipher) || f.variants.find(v => v.url) || f.variants[0] || null;

  function primaryAudioList() {
    const all = audioFmts();
    const hasTrack = new Set(all.filter(f => f.trackId).map(f => f.itag));
    const list = all.filter(f => f.trackId || !hasTrack.has(f.itag)); // buang duplikat tanpa label track
    list.sort((a, b) => (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0) || (b.averageBitrate || b.bitrate || 0) - (a.averageBitrate || a.bitrate || 0));
    return list;
  }
  function tracks() {
    const m = new Map();
    for (const f of audioFmts()) {
      const id = f.trackId || "";
      if (!m.has(id)) m.set(id, { id, name: f.track || "Audio", isDefault: !id, lang: trackLang(f), fmts: [] });
      const t = m.get(id); t.fmts.push(f);
      if (f.track) t.name = f.track;
      if (f.isDefault) t.isDefault = true;
    }
    return [...m.values()];
  }
  function extraTracks(primary) {
    const ts = tracks().filter(t => t.id !== (primary.trackId || ""));
    const namedDefault = ts.some(t => t.isDefault && t.id);
    return ts.filter(t => t.id || !namedDefault);
  }
  const pickForTrack = (t, itag) => t.fmts.find(f => f.itag === itag) ||
    t.fmts.slice().sort((a, b) => (b.averageBitrate || b.bitrate || 0) - (a.averageBitrate || a.bitrate || 0))[0] || null;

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

  function status(msg, err) {
    if (!statusEl) return;
    statusEl.textContent = msg || "";
    statusEl.classList.toggle("err", !!err);
  }

  function buildCM() {
    if (cm) return;
    if (!document.getElementById("ytaf-cm-css")) {
      const st = document.createElement("style");
      st.id = "ytaf-cm-css";
      st.textContent = `
#ytaf-root .ytaf-cm{margin:6px 8px 10px;border:1px solid var(--hair2);border-radius:14px;background:var(--chip);overflow:hidden}
#ytaf-root .ytaf-cm-head{display:flex;align-items:center;gap:8px;width:100%;padding:10px 12px;font-size:12.5px;font-weight:600;color:var(--txt);text-align:left;cursor:pointer}
#ytaf-root .ytaf-cm-badge{font-size:9px;font-weight:800;letter-spacing:.1em;padding:2px 7px;border-radius:999px;color:var(--onAcc);background:linear-gradient(135deg,var(--acc),var(--acc2))}
#ytaf-root .ytaf-cm-chev{margin-left:auto;color:var(--sub);transition:transform .2s}
#ytaf-root .ytaf-cm.open .ytaf-cm-chev{transform:rotate(180deg)}
#ytaf-root .ytaf-cm-body{padding:2px 12px 12px;display:flex;flex-direction:column;gap:10px}
#ytaf-root .ytaf-cm-lbl{display:block;font-size:10px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--sub);margin-bottom:4px}
#ytaf-root .ytaf-cm select{width:100%;height:32px;background:var(--chip);color:var(--txt);border:1px solid var(--hair2);border-radius:8px;padding:0 8px;font-size:12px;outline:none}
#ytaf-root .ytaf-cm select:focus{border-color:var(--acc)}
#ytaf-root .ytaf-cm-chks{display:flex;flex-wrap:wrap;gap:6px}
#ytaf-root .ytaf-cm-chk{display:flex;align-items:center;gap:6px;padding:5px 10px;border:1px solid var(--hair2);border-radius:999px;font-size:12px;color:var(--txt);cursor:pointer}
#ytaf-root .ytaf-cm-chk.on{border-color:var(--acc);background:var(--chip)}
#ytaf-root .ytaf-cm-chk input{accent-color:var(--acc);margin:0}
#ytaf-root .ytaf-cm-mini{font-size:10.5px;color:var(--acc);cursor:pointer;margin-left:8px}
#ytaf-root .ytaf-cm-foot{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
#ytaf-root .ytaf-cm-info{flex:1;min-width:140px;font-size:11px;color:var(--sub)}
#ytaf-root .ytaf-cm-go{height:36px;border-radius:999px;padding:0 16px;font-weight:700;font-size:12.5px;color:var(--onAcc);background:linear-gradient(135deg,var(--acc),var(--acc2));cursor:pointer}
#ytaf-root .ytaf-cm-go.busy{opacity:.6;pointer-events:none}
#ytaf-root .ytaf-cm-note{font-size:10.5px;color:var(--sub)}
#ytaf-root .ytaf-cm-status{font-size:11.5px;color:var(--acc);min-height:14px}
#ytaf-root .ytaf-cm-status.err{color:#ff7b7b}`;
      document.head.appendChild(st);
    }
    cm = document.createElement("div");
    cm.className = "ytaf-cm";
    cm.innerHTML =
      `<button type="button" class="ytaf-cm-head" data-cm="toggle">🧩 <span>Custom Merge — video + audio pilihanmu, gabung otomatis ke MP4</span><span class="ytaf-cm-badge">BARU</span><span class="ytaf-cm-chev">▾</span></button>
      <div class="ytaf-cm-body" hidden>
        <div><span class="ytaf-cm-lbl">🎞 Video (video-only)</span><select id="ytaf-cm-v"></select></div>
        <div><span class="ytaf-cm-lbl">🔊 Audio utama (audio-only)</span><select id="ytaf-cm-a"></select></div>
        <div id="ytaf-cm-tw" hidden><span class="ytaf-cm-lbl">🗣 Audio tambahan — centang per bahasa</span><div class="ytaf-cm-chks" id="ytaf-cm-t"></div></div>
        <div id="ytaf-cm-sw" hidden><span class="ytaf-cm-lbl">💬 Subtitle — centang per bahasa<a class="ytaf-cm-mini" data-cm="subs-all">semua</a><a class="ytaf-cm-mini" data-cm="subs-none">kosongkan</a></span><div class="ytaf-cm-chks" id="ytaf-cm-s"></div></div>
        <div class="ytaf-cm-foot"><div class="ytaf-cm-info" id="ytaf-cm-i"></div><button type="button" class="ytaf-cm-go" data-cm="go">⬇ Unduh &amp; Gabung (.mp4)</button></div>
        <div class="ytaf-cm-note">Merge lokal (ffmpeg.wasm) · tanpa re-encode — codec asli · tanpa server/API eksternal · 1 entri unduhan</div>
        <div class="ytaf-cm-status" id="ytaf-cm-st"></div>
      </div>`;
    body = cm.querySelector(".ytaf-cm-body");
    vSel = cm.querySelector("#ytaf-cm-v"); aSel = cm.querySelector("#ytaf-cm-a");
    tracksWrap = cm.querySelector("#ytaf-cm-tw"); tracksBox = cm.querySelector("#ytaf-cm-t");
    subsWrap = cm.querySelector("#ytaf-cm-sw"); subsBox = cm.querySelector("#ytaf-cm-s");
    info = cm.querySelector("#ytaf-cm-i"); statusEl = cm.querySelector("#ytaf-cm-st");
    goBtn = cm.querySelector(".ytaf-cm-go");
    cm.addEventListener("click", ev => {
      const b = ev.target.closest("[data-cm]"); if (!b) return;
      const a = b.dataset.cm;
      if (a === "toggle") { open = !open; body.hidden = !open; cm.classList.toggle("open", open); }
      else if (a === "subs-all") { (data && data.captions || []).forEach(c => checkedSubs.add(subKey(c))); renderSubs(); renderInfo(); }
      else if (a === "subs-none") { checkedSubs.clear(); renderSubs(); renderInfo(); }
      else if (a === "go") go();
    });
    cm.addEventListener("change", ev => {
      const t = ev.target;
      if (t === vSel) { selV = t.value; renderInfo(); }
      else if (t === aSel) { selA = t.value; renderExtras(); renderInfo(); }
      else if (t.dataset.cmTrack != null) { t.checked ? checkedTracks.add(t.dataset.cmTrack) : checkedTracks.delete(t.dataset.cmTrack); t.closest(".ytaf-cm-chk").classList.toggle("on", t.checked); renderInfo(); }
      else if (t.dataset.cmSub != null) { t.checked ? checkedSubs.add(t.dataset.cmSub) : checkedSubs.delete(t.dataset.cmSub); t.closest(".ytaf-cm-chk").classList.toggle("on", t.checked); renderInfo(); }
    });
  }

  function renderExtras() {
    const a = primaryAudioList().find(f => fkey(f) === selA);
    const ts = a ? extraTracks(a) : [];
    for (const id of [...checkedTracks]) if (!ts.some(t => t.id === id)) checkedTracks.delete(id);
    tracksWrap.hidden = !ts.length;
    tracksBox.innerHTML = ts.map(t => {
      const f = a && pickForTrack(t, a.itag), on = checkedTracks.has(t.id);
      return `<label class="ytaf-cm-chk${on ? " on" : ""}" title="${esc(f ? aq(f) + " · #" + f.itag + " · " + size(f.clen) : "")}"><input type="checkbox" data-cm-track="${esc(t.id)}"${on ? " checked" : ""}>🗣 ${esc(t.name)}${t.lang ? " (" + esc(t.lang) + ")" : ""}${t.isDefault ? " ★" : ""}</label>`;
    }).join("");
  }
  function renderSubs() {
    const cs = (data && data.captions) || [];
    for (const k of [...checkedSubs]) if (!cs.some(c => subKey(c) === k)) checkedSubs.delete(k);
    subsWrap.hidden = !cs.length;
    subsBox.innerHTML = cs.map(c => {
      const k = subKey(c), on = checkedSubs.has(k);
      return `<label class="ytaf-cm-chk${on ? " on" : ""}"><input type="checkbox" data-cm-sub="${esc(k)}"${on ? " checked" : ""}>💬 ${esc(c.name)}${c.lang ? " (" + esc(c.lang) + ")" : ""}${c.kind === "asr" ? " · auto" : ""}</label>`;
    }).join("");
  }
  function renderInfo() {
    const v = videoFmts().find(f => fkey(f) === selV);
    const a = primaryAudioList().find(f => fkey(f) === selA);
    let tot = (v && v.clen || 0) + (a && a.clen || 0), na = 1;
    if (a) for (const t of extraTracks(a)) if (checkedTracks.has(t.id)) { const f = pickForTrack(t, a.itag); if (f) { tot += f.clen || 0; na++; } }
    const h264 = v && (v.vcodec || "").indexOf("avc1") === 0, aac = a && (a.acodec || "").indexOf("mp4a") === 0;
    info.innerHTML = (v && a ? `≈ <b>${size(tot)}</b> · ${na} audio · ${checkedSubs.size} subtitle<br>` : "Pilih video & audio dulu.") +
      (data && data.isLive ? "⚠ Live stream tidak bisa diunduh." : h264 && aac ? "H.264 + AAC — paling kompatibel untuk MP4 ✔" : v && a ? `${FRIENDLY(v.vcodec)} + ${FRIENDLY(a.acodec)} tetap disalin apa adanya ke MP4 (player lawas lebih cocok H.264+AAC).` : "");
    goBtn.style.display = v && a && !(data && data.isLive) ? "" : "none";
  }
  function renderCM() {
    if (!cm || !data) return;
    const vs = videoFmts(), as = primaryAudioList();
    vSel.innerHTML = vs.map(f => `<option value="${esc(fkey(f))}">${esc(vq(f) + " · " + FRIENDLY(f.vcodec) + " · #" + f.itag + " · " + size(f.clen))}</option>`).join("");
    if (!vs.some(f => fkey(f) === selV)) selV = vs.length ? fkey(vs[0]) : "";
    vSel.value = selV;
    aSel.innerHTML = as.map(f => `<option value="${esc(fkey(f))}">${esc(aq(f) + " · #" + f.itag + " · " + size(f.clen) + (f.track ? " · " + f.track + (f.isDefault ? " ★" : "") : ""))}</option>`).join("");
    if (!as.some(f => fkey(f) === selA)) { const p = as.find(f => f.itag === 140 && f.isDefault) || as.find(f => f.isDefault) || as[0]; selA = p ? fkey(p) : ""; }
    aSel.value = selA;
    renderExtras(); renderSubs(); renderInfo();
  }

  async function go() {
    if (busy || !data) return;
    if (data.isLive) return status("Live stream tidak bisa diunduh.", true);
    const v = videoFmts().find(f => fkey(f) === selV);
    const a = primaryAudioList().find(f => fkey(f) === selA);
    if (!v || !a) return status("Pilih video dan audio dulu.", true);
    const extras = [];
    for (const t of extraTracks(a)) if (checkedTracks.has(t.id)) { const f = pickForTrack(t, a.itag); if (f) extras.push({ t, f }); }
    const subs = (data.captions || []).filter(c => checkedSubs.has(subKey(c)));
    const key = "merge:" + data.videoId + ":" + v.itag + ":" + a.itag + "|" + (a.trackId || "") + ":" + extras.map(x => x.t.id).join(",") + ":" + subs.map(subKey).join(",");
    if (dlItems.find(x => x.key === key && x.state !== "done" && x.state !== "error")) return status("Sudah ada di daftar unduhan.");
    busy = true; goBtn.classList.add("busy"); status("Menyiapkan URL…");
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
      await push(a, "audio", aq(a) + (a.track ? " · " + a.track : ""), trackLang(a), true);
      for (const x of extras) {
        try { await push(x.f, "audio", aq(x.f) + " · " + x.t.name, x.t.lang || trackLang(x.f), false); }
        catch (e) { status("Audio " + x.t.name + " dilewati (URL gagal).", true); }
      }
      const name = sanitize(data.title) + " [" + vq(v) + "+" + br(a.averageBitrate || a.bitrate) + " merge].mp4";
      const r = await sendCmd("add-merge", { item: { key, vid: data.videoId, name, mime: "video/mp4",
        durationS: data.durationS || 0, parts, subs: subs.map(c => ({ url: c.baseUrl, lang: c.lang, name: c.name, kind: c.kind })) } });
      if (!r || !r.ok) throw new Error((r && r.error) || "Gagal menambah unduhan");
      status("Ditambahkan ✔ semua bagian diunduh → merge .mp4 otomatis (1 entri).");
      const tab = document.querySelector('#ytaf-root .ytaf-tab[data-view="dl"]');
      if (tab) tab.click();
    } catch (e) { status(String(e && e.message || e), true); }
    finally { busy = false; goBtn.classList.remove("busy"); }
  }

  // Sisipkan diri sebagai baris pertama grup "Video + Audio", tahan re-render panel.
  function ensure() {
    const root = document.getElementById("ytaf-root");
    if (!root) return;
    if (obsRoot !== root) {
      if (obs) obs.disconnect();
      obs = new MutationObserver(() => ensure());
      obs.observe(root, { childList: true, subtree: true });
      obsRoot = root;
    }
    const tbl = root.querySelector(".ytaf-tbl");
    if (!tbl || !data) return;
    buildCM();
    if (!videoFmts().length || !audioFmts().length) {   // merge mustahil → sembunyikan
      if (cm.parentElement) cm.remove();
      return;
    }
    const sec = tbl.querySelector('section.ytaf-sec[data-label="Video + Audio"]');
    if (sec) {
      if (cm.parentElement !== sec) {
        const h3 = sec.querySelector("h3");
        sec.insertBefore(cm, h3 ? h3.nextSibling : sec.firstChild);
        renderCM();
      }
    } else if (cm.parentElement !== tbl) {
      tbl.insertBefore(cm, tbl.firstChild);             // mandiri di puncak daftar
      renderCM();
    }
  }

  window.addEventListener("message", ev => {
    if (ev.origin !== location.origin || !ev.data || ev.data[TAG] !== 1) return;
    const d = ev.data;
    if (d.type === "data") { try { data = d.data ? JSON.parse(d.data) : null; } catch (e) { data = null; } renderCM(); }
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