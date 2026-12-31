const TAG = "__YTAF_DL__";
const SEG = 4 * 1048576;
const MAXFAIL = 6;
const BACKOFF = 500;
const STALL_MS = 20000;
const BROADCAST_MS = 400;

let maxConn = 8, maxPar = 3;
const items = [];
const pendingUrl = new Map();
let hydrated = false, hydrating = null;
let bcTimer = 0, speedTimer = 0, keepTimer = 0;

// ---------- util ----------
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
function setParam(u, n, v) { const re = new RegExp("([?&])" + n + "=[^&]*"); const e = encodeURIComponent(v);
  return re.test(u) ? u.replace(re, (m, p) => p + n + "=" + e) : u + (u.indexOf("?") < 0 ? "?" : "&") + n + "=" + e; }
function stripParam(u, names) { const i = u.indexOf("?"); if (i < 0) return u;
  const q = u.slice(i + 1).split("&").filter(kv => names.indexOf(kv.split("=")[0]) < 0);
  return u.slice(0, i) + (q.length ? "?" + q.join("&") : ""); }
const rangeUrl = (u, s, e) => setParam(u, "range", s + "-" + e);
function concat(chunks, n) { const out = new Uint8Array(n); let o = 0; for (const c of chunks) { out.set(c, o); o += c.byteLength; } return out.buffer; }
const calcGot = it => it.segs.reduce((a, s) => a + (s.done ? (s.e < 0 ? (it.total || 0) : s.e - s.s + 1) : 0), 0);
const calcLive = it => calcGot(it) + it.segs.reduce((a, s) => a + (s.done ? 0 : (s.part || 0)), 0);

// ---------- IndexedDB (byte segmen + metadata item; origin ekstensi) ----------
let dbp = null;
function db() { if (dbp) return dbp;
  dbp = new Promise((res, rej) => { const r = indexedDB.open("ytaf-dl", 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains("kv")) r.result.createObjectStore("kv"); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  return dbp; }
async function kvGet(k) { const d = await db(); return new Promise((res, rej) => { const t = d.transaction("kv", "readonly").objectStore("kv").get(k); t.onsuccess = () => res(t.result); t.onerror = () => rej(t.error); }); }
async function kvPut(k, v) { const d = await db(); return new Promise((res, rej) => { const t = d.transaction("kv", "readwrite").objectStore("kv").put(v, k); t.onsuccess = () => res(); t.onerror = () => rej(t.error); }); }
async function kvDel(k) { const d = await db(); return new Promise((res, rej) => { const t = d.transaction("kv", "readwrite").objectStore("kv").delete(k); t.onsuccess = () => res(); t.onerror = () => rej(t.error); }); }
async function kvKeys() { const d = await db(); return new Promise((res, rej) => { const t = d.transaction("kv", "readonly").objectStore("kv").getAllKeys(); t.onsuccess = () => res(t.result || []); t.onerror = () => rej(t.error); }); }

function plain(it) { return { id: it.id, key: it.key, name: it.name, mime: it.mime, vid: it.vid, itag: it.itag,
  trackId: it.trackId, client: it.client, url: it.url, urlT: it.urlT, total: it.total, clen: it.clen,
  validator: it.validator, single: it.single, segs: it.segs.map(s => ({ s: s.s, e: s.e, done: s.done, part: s.done ? 0 : (s.part || 0) })),
  state: it.state, got: it.got, err: it.err, addedT: it.addedT, downloadId: it.downloadId || null,
  kind: it.kind || "", mergeId: it.mergeId || null, partRole: it.partRole || "", partInfo: it.partInfo || null,
  phase: it.phase || "", mergeMsg: it.mergeMsg || "", meta: it.meta || "", durationS: it.durationS || 0,
  subs: it.subs || null, subReq: it.subReq || null }; }
async function saveItem(it) { if (it.state === "removed") return; await kvPut("item:" + it.id, plain(it)); }
async function delItemData(it) { await kvDel("item:" + it.id); for (let i = 0; i < it.segs.length; i++) await kvDel("chunk:" + it.id + ":" + i); }

// ---------- settings (chrome.storage.local, tersinkron dengan panel & popup) ----------
async function loadSettings() {
  const o = await chrome.storage.local.get("ytafSettings");
  const s = o.ytafSettings || {};
  maxConn = clamp(s.maxConn || 8, 1, 8);
  maxPar = clamp(s.maxPar || 3, 1, 8);
}
chrome.storage.onChanged.addListener((ch, area) => {
  if (area !== "local" || !ch.ytafSettings) return;
  const s = ch.ytafSettings.newValue || {};
  const nc = clamp(s.maxConn || 8, 1, 8), np = clamp(s.maxPar || 3, 1, 8);
  const raised = nc > maxConn;
  maxConn = nc; maxPar = np;
  if (raised) for (const it of items) if (it.state === "downloading") spawnWorkers(it);
  pump(); broadcast();
  updateActionIcon();
});

// ---------- hydrate / restart-safe ----------
async function hydrate() {
  if (hydrated) return;
  if (hydrating) return hydrating;
  hydrating = (async () => {
    await loadSettings();
    const keys = await kvKeys();
    for (const k of keys) {
      if (typeof k === "string" && k.indexOf("chunk:undefined:") === 0) await kvDel(k);
      if (typeof k !== "string" || k.indexOf("item:") !== 0) continue;
      const p = await kvGet(k);
      if (!p) continue;
      if (!p.id) { await kvDel(k); continue; }
      const it = Object.assign({ workers: 0, busy: new Set(), ctrls: new Set(), lastRefresh: 0, speed: 0, lastGot: 0, lastT: 0 }, p);
      it.segs = (p.segs || []).map(s => ({ s: s.s, e: s.e, done: !!s.done, part: s.done ? 0 : (s.part || 0), fails: 0, err: "" }));
      it.got = calcLive(it);
      if (it.state === "downloading" || it.state === "saving") it.state = "downloading";
      items.push(it);
    }
    const ids = new Set(items.map(x => x.id));
    for (const k of keys) if (typeof k === "string" && k.indexOf("chunk:") === 0 && !ids.has(k.split(":")[1])) await kvDel(k);
    hydrated = true;
    pump();
    for (const it of items) {
      if (it.kind === "merge") {
        if (it.subReq && it.subReq.length) await fetchSubs(it);
        if (it.downloadId != null && it.state === "saving") {
          try { const ds = await chrome.downloads.search({ id: it.downloadId }); const d = ds && ds[0];
            if (d && d.state === "complete") { it.state = "done"; await cleanupMerge(it); await saveItem(it); continue; }
            if (d && d.state === "in_progress") continue;
          } catch (e) {}
        }
        if (it.state === "downloading" || it.state === "saving") checkMerge(it);
      } else if (it.state === "downloading") startItem(it);
    }
    broadcast();
  })();
  return hydrating;
}

// ---------- probe & planner ----------
function plan(it) { it.segs = []; for (let s = 0; s < it.total; s += SEG) it.segs.push({ s, e: Math.min(it.total, s + SEG) - 1, done: false, fails: 0, err: "" }); }
async function probe(it) {
  const ctrl = new AbortController(); it.ctrls.add(ctrl);
  try {
    const res = await fetch(stripParam(it.url, ["range"]), {
      headers: { Range: "bytes=0-0" }, credentials: "omit", signal: ctrl.signal
    });
    if (res.status === 403 || res.status === 410) { const ok = await tryRefresh(it); if (ok) return probe(it); throw new Error("HTTP " + res.status); }
    if (!res.ok && res.status !== 206) throw new Error("HTTP " + res.status);
    const cr = res.headers.get("content-range");
    let total = cr && cr.indexOf("/") >= 0 ? parseInt(cr.split("/")[1], 10) || null : null;
    it.validator = res.headers.get("etag") || res.headers.get("last-modified") || null;
    try { if (res.body) res.body.cancel(); } catch (e) {}
    if (!total || total <= 1) total = it.clen || null;
    if (res.status === 206 && total && total > 1) {
      it.total = total; it.single = false; plan(it);
    } else {
      it.single = true; it.total = total || it.clen || null;
      it.segs = [{ s: 0, e: -1, done: false, fails: 0, err: "" }];
    }
    it.got = calcGot(it);
    await saveItem(it); broadcast();
  } finally { it.ctrls.delete(ctrl); }
}

// ---------- worker pool ----------
function nextPending(it) { for (let i = 0; i < it.segs.length; i++) if (!it.segs[i].done && !it.busy.has(i)) return i; return -1; }
function spawnWorkers(it) {
  if (it.state !== "downloading" || !it.segs || !it.segs.length) return;
  if (it.segs.every(s => s.done)) { finishItem(it); return; }
  const target = Math.min(maxConn, it.segs.filter(s => !s.done).length);
  while (it.workers < target) worker(it);
}
async function worker(it) {
  it.workers++;
  try {
    while (it.state === "downloading") {
      const i = nextPending(it);
      if (i < 0) break;
      it.busy.add(i);
      let r;
      try { r = await fetchSeg(it, i); } finally { it.busy.delete(i); }
      if (it.state !== "downloading") break;
      const seg = it.segs[i];
      if (r === "done") { if (it.workers > maxConn) break; continue; }
      if (r === "changed") { await restartItem(it); break; }
      if (r === "fatal") { failItem(it, seg.err || "Gagal mengunduh"); break; }
      if (r === "wait") { waitItem(it, seg.err || "Link kedaluwarsa"); break; }
      seg.fails++;
      if (seg.fails >= MAXFAIL) { failItem(it, seg.err || "Gagal mengunduh"); break; }
      await sleep(BACKOFF * Math.pow(2, Math.min(seg.fails - 1, 5)));
      if (it.workers > maxConn) break;
    }
  } finally {
    it.workers--;
    if (it.state === "downloading" && it.segs) {
      if (it.segs.every(s => s.done)) finishItem(it);
      else if (it.workers === 0) spawnWorkers(it);
    }
  }
}
async function fetchSeg(it, i) {
  const seg = it.segs[i];
  const open = seg.e < 0;
  const need = open ? 0 : seg.e - seg.s + 1;
  const chunks = []; let n = 0, stored = 0, drop = false;

  if (!open) {
    const b = await kvGet("chunk:" + it.id + ":" + i);
    if (b && b.byteLength === need) {
      seg.done = true; seg.part = 0; seg.fails = 0; seg.err = "";
      it.got = calcGot(it); await saveItem(it); broadcast(); return "done";
    }
    if (b && b.byteLength > 0 && b.byteLength < need) { chunks.push(new Uint8Array(b)); n = b.byteLength; stored = n; }
    seg.part = n; it.got = calcLive(it);
  }
  if (it.state !== "downloading") return "aborted";

  const url = stripParam(it.url, ["range"]);
  const headers = open ? {} : { Range: "bytes=" + (seg.s + n) + "-" + seg.e };
  if (it.validator && !open) headers["If-Range"] = it.validator;
  const ctrl = new AbortController(); it.ctrls.add(ctrl);
  let stall = 0;
  const arm = () => { clearTimeout(stall); stall = setTimeout(() => { try { ctrl.abort(); } catch (e) {} }, STALL_MS); };
  try {
    const res = await fetch(url, { headers, credentials: "omit", signal: ctrl.signal });
    if (res.status === 403 || res.status === 410) { const ok = await tryRefresh(it); return ok ? "retry" : "wait"; }
    if (!res.ok && res.status !== 206) { seg.err = "HTTP " + res.status; return "retry"; }
    if (res.status === 200 && !open) {
      try { if (res.body) res.body.cancel(); } catch (e) {}
      drop = true;
      for (let k = 0; k < it.segs.length; k++) await kvDel("chunk:" + it.id + ":" + k);
      it.single = true; it.segs = [{ s: 0, e: -1, done: false, fails: 0, err: "" }]; it.got = 0; await saveItem(it); return "retry";
    }
    const rd = res.body.getReader();
    arm();
    for (;;) {
      const r = await rd.read();
      if (it.state !== "downloading") { try { rd.cancel(); } catch (e) {} return "aborted"; }
      if (r.done) break;
      chunks.push(r.value); n += r.value.byteLength;
      seg.part = n;
      it.got = calcGot(it) + it.segs.reduce((a, s) => a + (s.done ? 0 : (s.part || 0)), 0);
      arm();
    }
    clearTimeout(stall);
    if (it.state !== "downloading") return "aborted";
    if (open) {
      if (it.clen && n < it.clen) {
        drop = true;
        it.single = false; it.total = it.clen; plan(it); it.got = 0; await saveItem(it);
        return "changed";
      }
      it.total = n;
    }
    if (!open && n !== need) { seg.err = "pendek " + n; return "retry"; }
    await kvPut("chunk:" + it.id + ":" + i, concat(chunks, n));
    seg.done = true; seg.part = 0; seg.fails = 0; seg.err = "";
    it.got = calcGot(it);
    await saveItem(it); broadcast();
    return "done";
  } catch (e) {
    if (it.state !== "downloading") return "aborted";
    seg.err = String(e && e.message || e);
    return "retry";
  } finally {
    it.ctrls.delete(ctrl); clearTimeout(stall);
    if (!seg.done && !open && !drop && it.state !== "removed") {
      if (n > stored) {
        seg.part = n;
        try { await kvPut("chunk:" + it.id + ":" + i, concat(chunks, n)); await saveItem(it); } catch (e) {}
      }
      it.got = calcLive(it);
    }
  }
}

// ---------- mulai / jeda / lanjut / hapus ----------
async function startItem(it) {
  it.err = "";
  it.lastT = 0; it.lastGot = it.got;
  try {
    if (!it.url) {
      const ok = await tryRefresh(it);
      if (!ok) return waitItem(it, "Menyiapkan link — buka YouTube untuk lanjut");
    }
    if (!it.segs || !it.segs.length) await probe(it);
    if (it.state !== "downloading") return;
    spawnWorkers(it);
  } catch (e) {
    if (it.state !== "downloading") return;
    const m = String(e && e.message || e);
    if (/403|410/.test(m)) waitItem(it, "Link kedaluwarsa — buka YouTube untuk lanjut");
    else failItem(it, m);
  }
}
function pump() {
  let slots = maxPar - items.filter(x => x.state === "downloading" && !x.mergeId).length;
  for (const it of items) {
    if (it.state !== "queued") continue;
    if (it.mergeId) {
      const p = items.find(x => x.id === it.mergeId);
      if (p && (p.state === "downloading" || p.state === "waiting")) { it.state = "downloading"; saveItem(it); startItem(it); }
      continue;
    }
    if (slots <= 0) continue;
    it.state = "downloading"; saveItem(it); slots--;
    if (it.kind === "merge") checkMerge(it); else startItem(it);
  }
  manageTimers();
}
function pauseItem(it) {
  if (it.kind === "merge") {
    if (it.state === "done" || it.state === "removed") return;
    for (const c of childrenOf(it)) pauseItem(c);
    it.state = "paused"; it.speed = 0; saveItem(it); broadcast(); pump(); return;
  }
  if (it.state !== "downloading" && it.state !== "queued" && it.state !== "waiting") return;
  it.state = "paused"; it.speed = 0; for (const c of it.ctrls) { try { c.abort(); } catch (e) {} } saveItem(it); broadcast(); pump();
}
function resumeItem(it) {
  if (it.kind === "merge") {
    if (it.state !== "paused" && it.state !== "error" && it.state !== "waiting") return;
    it.err = "";
    for (const c of childrenOf(it)) if (c.state === "paused" || c.state === "error" || c.state === "waiting") resumeItem(c);
    it.state = "queued"; saveItem(it); pump(); broadcast(); return;
  }
  if (it.state !== "paused" && it.state !== "error" && it.state !== "waiting") return;
  it.segs.forEach(s => { s.fails = 0; s.err = ""; }); it.state = "queued"; saveItem(it); pump(); broadcast();
}
async function restartItem(it) {
  for (let i = 0; i < it.segs.length; i++) await kvDel("chunk:" + it.id + ":" + i);
  it.segs = []; it.got = 0; it.single = false; it.validator = null;
  await saveItem(it); broadcast();
  if (it.state === "downloading") startItem(it);
}
function waitItem(it, msg) { it.state = "waiting"; it.err = msg; it.speed = 0; saveItem(it); broadcast(); }
function failItem(it, msg) { if (it.state === "done" || it.state === "removed") return; it.state = "error"; it.err = msg; it.speed = 0;
  for (const c of it.ctrls) { try { c.abort(); } catch (e) {} } saveItem(it); broadcast(); pump(); }
async function removeItem(it) {
  if (it.kind === "merge") { for (const c of childrenOf(it)) await removeItem(c); }
  const wasDone = it.state === "done";
  it.state = "removed"; it.speed = 0;
  for (const c of it.ctrls) { try { c.abort(); } catch (e) {} }
  const i = items.indexOf(it); if (i >= 0) items.splice(i, 1);
  if (!wasDone && it.downloadId != null) {
    try { await chrome.downloads.cancel(it.downloadId); } catch (e) {}
    try { await chrome.downloads.erase({ id: it.downloadId }); } catch (e) {}
  }
  if (it.blobUrl) {
    try { await offscreenCall({ type: "revoke", url: it.blobUrl }); } catch (e) {}
    it.blobUrl = null;
  }
  await delItemData(it); broadcast(); pump();
}
function clearFinished() { items.filter(x => x.state === "done" || x.state === "error").forEach(removeItem); }

// ---------- refresh URL googlevideo lewat tab YouTube ----------
function askNewUrl(it) {
  return new Promise(async res => {
    const tabs = await chrome.tabs.query({ url: "*://*.youtube.com/*" });
    if (!tabs.length) { res(null); return; }
    const timer = setTimeout(() => { pendingUrl.delete(it.id); res(null); }, 12000);
    pendingUrl.set(it.id, u => { clearTimeout(timer); res(u); });
    for (const t of tabs) { try { chrome.tabs.sendMessage(t.id, { [TAG]: "need-url", id: it.id, itag: it.itag, track: it.trackId || "", client: it.client, vid: it.vid }).catch(() => {}); } catch (e) {} }
  });
}
async function tryRefresh(it) {
  const now = Date.now();
  if (it.lastRefresh && now - it.lastRefresh < 10000) return false;
  it.lastRefresh = now;
  const url = await askNewUrl(it);
  if (!url) return false;
  try {
    const res = await fetch(stripParam(url, ["range"]), { headers: { Range: "bytes=0-0" }, credentials: "omit" });
    const cr = res.headers.get("content-range");
    const total = cr && cr.indexOf("/") >= 0 ? parseInt(cr.split("/")[1], 10) || null : null;
    try { if (res.body) res.body.cancel(); } catch (e) {}
    if (it.total && total && total !== it.total) return false;
    it.url = url; it.urlT = now; await saveItem(it); return true;
  } catch (e) { return false; }
}

// ---------- simpan file: offscreen blob + chrome.downloads ----------
let creatingOff = null;
async function ensureOffscreen() {
  const url = chrome.runtime.getURL("yt-af-offscreen.html");
  const ctx = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"], documentUrls: [url] });
  if (ctx.length) return;
  if (creatingOff) { await creatingOff; return; }
  creatingOff = chrome.offscreen.createDocument({ url, reasons: ["BLOBS", "WORKERS"], justification: "Blob URL unduhan + merge ffmpeg.wasm" });
  await creatingOff; creatingOff = null;
}
async function offscreenCall(msg, timeoutMs) {
  await ensureOffscreen();
  const ourl = chrome.runtime.getURL("yt-af-offscreen.html");
  const client = (await clients.matchAll({ includeUncontrolled: true })).find(c => c.url === ourl);
  if (!client) throw new Error("offscreen tidak siap");
  const mc = new MessageChannel();
  const p = new Promise((res, rej) => { const t = setTimeout(() => rej(new Error("timeout offscreen")), timeoutMs || 60000);
    mc.port1.onmessage = e => { clearTimeout(t); res(e.data); }; });
  client.postMessage(msg, [mc.port2]);
  return p;
}
async function assemble(it) {
  const parts = [];
  for (let i = 0; i < it.segs.length; i++) { const b = await kvGet("chunk:" + it.id + ":" + i); if (!b) throw new Error("segmen hilang " + i); parts.push(b); }
  return new Blob(parts, { type: it.mime || "application/octet-stream" });
}
async function finishItem(it) {
  if (it.state !== "downloading") return;
  if (it.mergeId) {
    it.state = "done"; it.speed = 0; await saveItem(it); broadcast();
    checkMerge(items.find(x => x.id === it.mergeId)); pump(); return;
  }
  it.state = "saving"; await saveItem(it); broadcast();
  try {
    const blob = await assemble(it);
    if (it.state !== "saving") return;
    const r = await offscreenCall({ type: "make-url", blob });
    if (!r || !r.url) throw new Error("blob gagal");
    if (it.state !== "saving") {
      try { await offscreenCall({ type: "revoke", url: r.url }); } catch (e) {}
      return;
    }
    it.blobUrl = r.url;
    const id = await chrome.downloads.download({ url: r.url, filename: it.name, conflictAction: "uniquify", saveAs: false });
    if (it.state !== "saving") {
      try { await chrome.downloads.cancel(id); } catch (e) {}
      try { await chrome.downloads.erase({ id }); } catch (e) {}
      try { await offscreenCall({ type: "revoke", url: r.url }); } catch (e) {}
      return;
    }
    it.downloadId = id; await saveItem(it); broadcast();
  } catch (e) { failItem(it, "Gagal menyimpan: " + (e && e.message || e)); }
}
chrome.downloads.onChanged.addListener(async d => {
  if (!d.state) return;
  const it = items.find(x => x.downloadId === d.id);
  if (!it) return;
  if (d.state.current === "complete") {
    it.state = "done"; it.speed = 0; await saveItem(it);
    for (let i = 0; i < it.segs.length; i++) await kvDel("chunk:" + it.id + ":" + i);
    if (it.kind === "merge") { await cleanupMerge(it); await saveItem(it); }
    broadcast(); pump();
  } else if (d.state.current === "interrupted") {
    failItem(it, "Unduhan browser terputus");
  }
});
// ---------- merge job: video + audio (+multi-audio +subtitle) → 1 file .mp4 ----------
const MERGE_TIMEOUT = 30 * 60 * 1000;
function childrenOf(it) { return items.filter(x => x.mergeId === it.id); }
function mergeMeta(it) {
  const ch = childrenOf(it);
  const v = ch.find(c => c.partRole === "video");
  const na = ch.filter(c => c.partRole === "audio").length, ns = (it.subs || []).length;
  const nt = ch.filter(c => c.partRole === "thumb").length;
  return [(v && v.partInfo && v.partInfo.label) || "Video", na + " audio", ns ? ns + " subtitle" : "", nt ? "cover JPG" : "", "→ MP4 (codec asli)"].filter(Boolean).join(" · ");
}
function syncMerge(it) {
  if (it.state === "removed" || it.state === "done") return;
  it.meta = mergeMeta(it);
  if (it.state === "saving" || it.phase === "merge") { it.got = it.total || it.got; return; }
  const ch = childrenOf(it);
  if (!ch.length) return;
  it.got = ch.reduce((a, c) => a + (c.got || 0), 0);
  it.total = ch.reduce((a, c) => a + (c.total || c.clen || 0), 0) || it.total;
  it.speed = ch.reduce((a, c) => a + (c.state === "downloading" ? (c.speed || 0) : 0), 0);
  const err = ch.find(c => c.state === "error");
  if (err) { it.state = "error"; it.err = "Bagian gagal: " + (err.err || ""); it.speed = 0; return; }
  if (ch.every(c => c.state === "done")) return;
  if (ch.every(c => c.state === "paused")) { it.state = "paused"; return; }
  if (ch.every(c => c.state === "waiting" || c.state === "paused")) { it.state = "waiting"; it.err = "Menunggu link baru…"; return; }
  if (it.state !== "paused") it.state = "downloading";
}
function checkMerge(it) {
  if (!it || it.state === "removed" || it.state === "done") return;
  const ch = childrenOf(it);
  if (ch.length && ch.every(c => c.state === "done")) beginMerge(it);
  else syncMerge(it);
}
function beginMerge(it) {
  if (it._merging || it.state === "done" || it.state === "removed") return;
  it.state = "saving"; it.phase = "merge"; it.err = ""; it.speed = 0;
  it.mergeMsg = "Menyiapkan merge…"; it.got = it.total || it.got;
  saveItem(it); broadcast(); runMerge(it);
}
async function runMerge(it) {
  if (it._merging) return;
  it._merging = true;
  try {
    const parts = childrenOf(it).map(c => ({ id: c.id, segCount: c.segs.length, role: c.partRole,
      container: (c.partInfo && c.partInfo.container) || "mp4", lang: (c.partInfo && c.partInfo.lang) || "",
      label: (c.partInfo && c.partInfo.label) || "", isDefault: !!(c.partInfo && c.partInfo.isDefault) }));
    parts.sort((a, b) => (a.role === "video" ? 0 : 1) - (b.role === "video" ? 0 : 1) || (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0));
    const r = await offscreenCall({ type: "merge", id: it.id, parts, subs: it.subs || [], title: it.name, durationS: it.durationS || 0 }, MERGE_TIMEOUT);
    if (!r || !r.ok || !r.blob) throw new Error((r && r.error) || "merge gagal");
    if (it.state !== "saving") return; // dijeda/dibatalkan saat merge → blob dibuang, resume akan merge ulang
    if (r.ext && r.ext !== "mp4") it.name = it.name.replace(/\.mp4$/i, "." + r.ext);
    if (r.warn) it.meta = mergeMeta(it) + " · ⚠ " + r.warn;
    const u = await offscreenCall({ type: "make-url", blob: r.blob });
    if (!u || !u.url) throw new Error("blob gagal");
    if (it.state !== "saving") { try { await offscreenCall({ type: "revoke", url: u.url }); } catch (e) {} return; }
    it.blobUrl = u.url; it.mergeMsg = "Menyimpan ke folder unduhan…";
    const id = await chrome.downloads.download({ url: u.url, filename: it.name, conflictAction: "uniquify", saveAs: false });
    if (it.state !== "saving") { try { await chrome.downloads.cancel(id); await chrome.downloads.erase({ id }); await offscreenCall({ type: "revoke", url: u.url }); } catch (e) {} return; }
    it.downloadId = id; await saveItem(it); broadcast();
  } catch (e) { it.phase = "download"; failItem(it, "Merge gagal: " + (e && e.message || e)); }
  finally { it._merging = false; }
}
async function cleanupMerge(it) {
  for (const c of childrenOf(it)) {
    c.state = "removed";
    const i = items.indexOf(c); if (i >= 0) items.splice(i, 1);
    await delItemData(c);
  }
  it.phase = ""; it.mergeMsg = "";
}
const b64u8 = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); return btoa(s); };
async function fetchSubText(baseUrl, fmt) {
  const u = setParam(baseUrl, "fmt", fmt === "xml" ? "srv3" : "vtt");
  let txt = null;
  for (let a = 0; a < 3 && !txt; a++) {
    try { const res = await fetch(u, { credentials: "include" });
      if (res.ok) { const t = await res.text(); if (t && t.trim()) txt = t; } } catch (e) {}
    if (!txt) await sleep(400 * (a + 1));
  }
  return txt;
}
function vttToSrt(vtt) {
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
function vttToTxt(vtt) {
  return String(vtt || "").replace(/\r/g, "").split(/\n{2,}/).map(b => {
    const lines = b.trim().split("\n"); const ti = lines.findIndex(l => l.includes("-->"));
    if (ti < 0) return "";
    return lines.slice(ti + 1).join("\n").replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").trim();
  }).filter(Boolean).join("\n\n") + "\n";
}
async function fetchSubs(it) {
  const out = [];
  for (const s of it.subReq || []) {
    const txt = await fetchSubText(s.url, "vtt");
    if (txt) out.push({ lang: s.lang || "", name: s.name || s.lang || "Subtitle", kind: s.kind || "", vtt: txt });
  }
  it.subs = out; delete it.subReq;
  await saveItem(it);
}
// ---------- snapshot & broadcast ----------
function snap(it) { return { id: it.id, key: it.key, name: it.name, state: it.state, got: it.got, total: it.total, speed: it.speed || 0,
  err: it.err || "", mime: it.mime, vid: it.vid, itag: it.itag, client: it.client, addedT: it.addedT,
  downloadId: it.downloadId || null, segDone: it.segs.filter(s => s.done).length, segCount: it.segs.length,
  kind: it.kind || "", phase: it.phase || "", meta: it.meta || "", mergeMsg: it.mergeMsg || "" }; }
function snapshot() { for (const it of items) if (it.kind === "merge") syncMerge(it); return items.filter(x => !x.mergeId).map(snap); }
function broadcast() { if (bcTimer) return; bcTimer = setTimeout(() => { bcTimer = 0; doBroadcast(); }, BROADCAST_MS); }
async function doBroadcast() {
  const data = { [TAG]: "state", items: snapshot(), settings: { maxConn, maxPar } };
  try { chrome.runtime.sendMessage(data).catch(() => {}); } catch (e) {}
  try {
    const tabs = await chrome.tabs.query({ url: "*://*.youtube.com/*" });
    for (const t of tabs) { try { chrome.tabs.sendMessage(t.id, data).catch(() => {}); } catch (e) {} }
  } catch (e) {}
  badge();
}
function badge() {
  const n = items.filter(x => !x.mergeId && (x.state === "downloading" || x.state === "queued" || x.state === "saving")).length;
  try {
    const th = iconPalette();
    chrome.action.setBadgeText({ text: n ? String(n) : "" }).catch(() => {});
    chrome.action.setBadgeBackgroundColor({ color: th.acc }).catch(() => {});
    chrome.action.setBadgeTextColor({ color: th.light ? "#ffffff" : "#141210" }).catch(() => {});
  } catch (e) {}
}

// ---------- timer: kecepatan, keepalive, alarm ----------
function manageTimers() {
  const active = items.some(x => x.state === "downloading" || x.state === "queued" || x.state === "saving");
  if (active && !speedTimer) {
    speedTimer = setInterval(() => {
      const t = Date.now();
      for (const it of items) if (it.state === "downloading") {
        if (!it.lastT) { it.lastT = t; it.lastGot = it.got; continue; }
        const dt = (t - it.lastT) / 1000;
        if (dt >= 0.4) {
          const inst = Math.max(0, (it.got - it.lastGot) / dt);
          it.speed = it.speed ? it.speed * 0.6 + inst * 0.4 : inst;
          it.lastT = t; it.lastGot = it.got;
        }
      }
      doBroadcast();
    }, 700);
  } else if (!active && speedTimer) { clearInterval(speedTimer); speedTimer = 0; }
  if (active && !keepTimer) keepTimer = setInterval(() => { chrome.runtime.getPlatformInfo(() => {}); }, 20000);
  else if (!active && keepTimer) { clearInterval(keepTimer); keepTimer = 0; }
}
chrome.alarms.create("ytaf-tick", { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener(async a => {
  if (a.name !== "ytaf-tick") return;
  await hydrate();
  startIconAnim();
  for (const it of items) if (it.state === "waiting") { const ok = await tryRefresh(it); if (ok) { it.state = "queued"; saveItem(it); } }
  pump(); manageTimers();
});
chrome.runtime.onStartup.addListener(() => hydrate());
chrome.runtime.onInstalled.addListener(() => hydrate());

// ---------- ikon toolbar: "Liquid Cursor" — animasi + sinkron tema ----------
const ICON_THEMES = {
  dark:   { tint: "#0b0e13", acc: "#e9c87e", acc2: "#f6e3b4", light: false },
  light:  { tint: "#f7f3ea", acc: "#8f6128", acc2: "#b5813a", light: true },
  pink:   { tint: "#160d12", acc: "#ff7fb0", acc2: "#ffc2d8", light: false },
  green:  { tint: "#0a120d", acc: "#3ddc97", acc2: "#a9f0cf", light: false },
  purple: { tint: "#100c19", acc: "#b78cff", acc2: "#e0ccff", light: false },
  blue:   { tint: "#0a0f18", acc: "#5eb0ff", acc2: "#bcdcff", light: false },
  yellow: { tint: "#120e06", acc: "#ffcf4d", acc2: "#ffe9ad", light: false },
  orange: { tint: "#130c06", acc: "#ff9448", acc2: "#ffd0a8", light: false },
  teal:   { tint: "#071110", acc: "#38e0c8", acc2: "#b0f5ea", light: false }
};
const ICON_ANIM_MS = 150;
let iconTheme = "", iconTimer = 0;
const ICON_OFF = { tint: "#15171c", acc: "#787f8a", acc2: "#a9afba", light: false };
let iconOn = true;
const iconCvs = new Map();

const imix = (a, b, k) => {
  const A = [1, 3, 5].map(i => parseInt(a.slice(i, i + 2), 16));
  const B = [1, 3, 5].map(i => parseInt(b.slice(i, i + 2), 16));
  return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, "0")).join("");
};
const ia = (h, a) => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; };
const LIQ_CUR = new Path2D("M69.62 97 Q58 76 80.38 84.66 L97.62 91.34 Q120 100 142.38 91.34 L159.62 84.66 Q182 76 170.38 97 L131.62 167 Q120 188 108.38 167 Z");
const LIQ_SPK = new Path2D("M0 -1 Q.08 -.08 1 0 Q.08 .08 0 1 Q-.08 .08 -1 0 Q-.08 -.08 0 -1 Z");
const LIQ_SPARKS = [
  [44, 206, 1.24, .806, -8, 2.28, -50, 0],
  [198, 214, 1.08, .778, 8, 2.56, 55, 1],
  [86, 212, 1.40, .346, -5, 2.10, -40, 2],
  [156, 210, 1.16, .592, 6, 2.40, 45, 0],
  [120, 218, 1.32, .128, 0, 1.90, 30, 1]
];

function drawLiquidIcon(px, th, t) {
  let c = iconCvs.get(px);
  if (!c) { c = new OffscreenCanvas(px, px); iconCvs.set(px, c); }
  const x = c.getContext("2d"), s = px / 240;
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, px, px);
  x.setTransform(s, 0, 0, s, 0, 0);
  const top = th.light ? imix(th.tint, "#ffffff", .55) : imix(th.tint, th.acc, .10);
  const bot = th.light ? imix(th.tint, "#8f6128", .06) : imix(th.tint, "#000000", .38);
  let g = x.createLinearGradient(0, 0, 0, 240);
  g.addColorStop(0, top); g.addColorStop(.55, th.tint); g.addColorStop(1, bot);
  x.beginPath(); x.roundRect(1, 1, 238, 238, 69); x.fillStyle = g; x.fill();
  g = x.createRadialGradient(120, 150, 10, 120, 150, 120);
  g.addColorStop(0, ia(th.acc, .22)); g.addColorStop(1, ia(th.acc, 0));
  x.fillStyle = g; x.fill();
  const fl = .5 - .5 * Math.cos(6.2832 * ((t % 2.667) / 2.667));
  const rot = 1.6 * Math.sin(6.2832 * t / 4.667) * Math.PI / 180;
  x.fillStyle = ia(th.light ? "#8f6128" : imix(th.acc, "#000000", .35), .22 + .18 * fl);
  x.beginPath(); x.ellipse(120, 207, 25 + 5 * fl, 4.5, 0, 0, 6.2832); x.fill();
  x.save();
  x.translate(120, 132 + 8 * fl); x.rotate(rot); x.scale(1.3, 1.3); x.translate(-120, -132);
  x.fillStyle = th.acc; x.strokeStyle = th.acc; x.lineWidth = 9.5; x.lineJoin = "round";
  x.fill(LIQ_CUR); x.stroke(LIQ_CUR);
  x.save(); x.clip(LIQ_CUR);
  g = x.createLinearGradient(0, 70, 0, 190);
  g.addColorStop(0, ia("#ffffff", th.light ? .5 : .34));
  g.addColorStop(.45, ia(th.acc2, .2));
  g.addColorStop(1, ia(th.light ? "#ffffff" : "#000000", .14));
  x.fillStyle = g; x.fillRect(40, 60, 160, 140);
  x.restore(); x.restore();
  for (const [sx, sy, dur, off, dx, peak, rr, ci] of LIQ_SPARKS) {
    const u = ((t + off) % dur) / dur;
    const op = u < .15 ? u / .15 : u < .65 ? 1 - (u - .15) * .2 : .9 * (1 - (u - .65) / .35);
    const sc = u < .4 ? .95 + (peak - .95) * (u / .4) : peak + (.66 - peak) * ((u - .4) / .6);
    x.save();
    x.translate(sx + dx * u, sy - 150 * u);
    x.rotate(rr * u * Math.PI / 180);
    x.scale(7 * sc, 7 * sc);
    x.globalAlpha = Math.max(0, op) * .9;
    x.fillStyle = ci === 2 ? (th.light ? th.acc : "#ffffff") : ci === 1 ? th.acc : th.acc2;
    x.fill(LIQ_SPK);
    x.restore();
  }
  x.globalAlpha = 1;
  x.lineWidth = Math.max(1.6, 1.2 / s);
  x.strokeStyle = ia(th.acc, .46);
  x.beginPath(); x.roundRect(1, 1, 238, 238, 69); x.stroke();
  if (px >= 32) {
    g = x.createLinearGradient(58, 0, 182, 0);
    g.addColorStop(0, ia("#ffffff", 0)); g.addColorStop(.5, ia("#ffffff", th.light ? .9 : .55)); g.addColorStop(1, ia("#ffffff", 0));
    x.fillStyle = g; x.fillRect(58.6, 2, 122.9, 1.5);
  }
  return x.getImageData(0, 0, px, px);
}

function iconPalette() { return iconOn ? (ICON_THEMES[iconTheme] || ICON_THEMES.dark) : ICON_OFF; }
function iconFrame() {
  const th = iconPalette();
  const t = ICON_ANIM_MS && iconOn ? Date.now() / 1000 : 0, imageData = {};
  for (const px of [16, 24, 32, 48]) imageData[px] = drawLiquidIcon(px, th, t);
  chrome.action.setIcon({ imageData }).catch(() => {});
}
function stopIconAnim() { if (iconTimer) { clearInterval(iconTimer); iconTimer = 0; } }
function startIconAnim() {
  if (!iconOn) { stopIconAnim(); iconFrame(); return; }
  if (iconTimer) return;
  iconFrame();
  if (ICON_ANIM_MS) iconTimer = setInterval(iconFrame, ICON_ANIM_MS);
}
async function updateActionIcon() {
  try {
    const s = (await chrome.storage.local.get("ytafSettings")).ytafSettings || {};
    const on = s.enabled !== false;
    const name = ICON_THEMES[s.theme] ? s.theme : "dark";
    if (name !== iconTheme || on !== iconOn) {
      iconTheme = name; iconOn = on;
      await chrome.action.setTitle({ title: on
        ? "Liquid Downloader · Tema " + name.charAt(0).toUpperCase() + name.slice(1)
        : "Liquid Downloader · Nonaktif" });
      badge();
    }
    if (on) startIconAnim(); else { stopIconAnim(); iconFrame(); }
  } catch (e) {}
}

// ---------- router pesan ----------
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg[TAG] === "merge-progress") {
    const it = items.find(x => x.id === msg.id);
    if (it) { it.mergeMsg = msg.msg || ""; broadcast(); }
    return;
  }
  if (!msg || msg[TAG] !== "cmd") return;
  (async () => {
    await hydrate();
    const c = msg.cmd;
    if (c === "list") { sendResponse({ items: snapshot(), settings: { maxConn, maxPar } }); return; }
    if (c === "settings") {
      const cur = (await chrome.storage.local.get("ytafSettings")).ytafSettings || {};
      if (msg.set) await chrome.storage.local.set({ ytafSettings: Object.assign({}, cur, msg.set) });
      sendResponse({ settings: Object.assign({}, cur, msg.set || {}) }); return;
    }
    if (c === "url") { const r = pendingUrl.get(msg.id); if (r) { pendingUrl.delete(msg.id); r(msg.url || null); } sendResponse({ ok: true }); return; }
    if (c === "add") {
      const m = msg.item;
      const dup = items.find(x => x.key === m.key && x.state !== "done" && x.state !== "error");
      if (dup) { sendResponse({ ok: true, id: dup.id, dup: true }); return; }
      if (m.subFetch) {
        const sf = m.subFetch; delete m.subFetch;
        const raw = await fetchSubText(sf.url, sf.fmt);
        if (!raw) { sendResponse({ ok: false, error: "subtitle kosong — coba Refresh" }); return; }
        const out = sf.fmt === "srt" ? vttToSrt(raw) : sf.fmt === "txt" ? vttToTxt(raw) : raw;
        const bytes = new TextEncoder().encode(out);
        m.url = "data:application/octet-stream;base64," + b64u8(bytes);
        m.urlT = Date.now(); m.clen = m.total = bytes.length;
      }
      const it = Object.assign({ workers: 0, busy: new Set(), ctrls: new Set(), lastRefresh: 0, speed: 0, lastGot: 0, lastT: 0,
        state: "queued", got: 0, err: "", addedT: Date.now(), downloadId: null, segs: [] }, m);
      if (!it.id) it.id = "i" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      items.push(it); await saveItem(it); pump(); broadcast();
      sendResponse({ ok: true, id: it.id }); return;
    }
    if (c === "add-merge") {
      const m = msg.item || {};
      const dup = items.find(x => x.key === m.key && x.kind === "merge" && x.state !== "done" && x.state !== "error");
      if (dup) { sendResponse({ ok: true, id: dup.id, dup: true }); return; }
      const pid = "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      const parent = Object.assign({ workers: 0, busy: new Set(), ctrls: new Set(), lastRefresh: 0, speed: 0, lastGot: 0, lastT: 0,
        state: "queued", got: 0, err: "", addedT: Date.now(), downloadId: null, segs: [], url: null, urlT: 0,
        kind: "merge", phase: "download", mergeMsg: "", meta: "", subs: [], itag: 0, trackId: "", client: "merge", mime: "video/mp4" }, m, { id: pid });
      parent.subReq = m.subs || []; parent.subs = [];
      parent.total = (m.parts || []).reduce((a, p) => a + (p.clen || 0), 0) || null;
      items.push(parent);
      let n = 0;
      for (const p of m.parts || []) {
        n++;
        const child = { id: pid + "p" + n, key: m.key + "|p" + n, name: m.name + ".part" + n,
          mime: p.mime || "application/octet-stream", vid: m.vid, itag: p.itag, trackId: p.trackId || "", client: p.client,
          url: p.url, urlT: Date.now(), total: p.clen || null, clen: p.clen || null,
          state: "queued", got: 0, err: "", addedT: Date.now(), downloadId: null, segs: [],
          workers: 0, busy: new Set(), ctrls: new Set(), lastRefresh: 0, speed: 0, lastGot: 0, lastT: 0,
          mergeId: pid, partRole: p.role, partInfo: { container: p.container, lang: p.lang, label: p.label, isDefault: !!p.isDefault } };
        items.push(child); await saveItem(child);
      }
      await saveItem(parent);
      await fetchSubs(parent);
      parent.meta = mergeMeta(parent); await saveItem(parent);
      pump(); broadcast();
      sendResponse({ ok: true, id: pid }); return;
    }
    const it = items.find(x => x.id === msg.id);
    if (c === "pause" && it) pauseItem(it);
    else if (c === "resume" && it) resumeItem(it);
    else if (c === "remove" && it) await removeItem(it);
    else if (c === "clear") clearFinished();
    else if (c === "open" && it && it.downloadId != null) {
      try { await chrome.downloads.open(it.downloadId); }
      catch (e) { sendResponse({ ok: false, error: String(e && e.message || e) }); return; }
    }
    else if (c === "show" && it && it.downloadId != null) { try { chrome.downloads.show(it.downloadId); } catch (e) {} }
    sendResponse({ ok: true });
  })().catch(e => { try { sendResponse({ ok: false, error: String(e && e.message || e) }); } catch (x) {} });
  return true;
});

hydrate();
updateActionIcon();