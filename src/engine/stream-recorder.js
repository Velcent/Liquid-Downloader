import { LIMITS } from "../core/config.js";
import { kvPut } from "../core/kv-store.js";
import { sleep } from "../core/utils/async.js";
import { byteRangeHeader } from "../core/utils/url.js";
import { parseM3u8 } from "../media/manifest/hls.js";
import { fillTemplate } from "../media/manifest/dash.js";
import { PROTOCOL } from "../core/protocol.js";
import { callOffscreen } from "../core/bus.js";
import { chunkKey, touch, failTask, waitTask, abortControllers } from "./task-store.js";
import { completeTask } from "./queue.js";
import { saveTask } from "./save-file.js";

const STREAM_CONCURRENCY = 3;

const streamReceived = task => task.segments.reduce((sum, seg) => sum + (seg.done ? seg.bytes || 0 : seg.partial || 0), 0);
const segKey = seg => seg.url + (seg.byteRange ? `@${seg.byteRange.offset}+${seg.byteRange.length}` : "");
const initKeyOf = period => period.initUrl
  ? period.initUrl + (period.initByteRange ? `@${period.initByteRange.offset}+${period.initByteRange.length}` : "")
  : null;

function pushSegment(task, { url, byteRange = null, sequence = null, durationS = 0, kind = "media" }) {
  task.segments.push({
    start: task.segments.length, end: task.segments.length,
    url, byteRange, sequence, durationS, kind,
    done: false, partial: 0, bytes: 0, fails: 0, error: ""
  });
}

function concatBuffers(chunks, total) {
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { out.set(chunk, offset); offset += chunk.byteLength; }
  return out.buffer;
}

/* ---------- HLS ---------- */

async function loadHlsPlaylist(task) {
  const response = await fetch(task.stream.manifestUrl, { credentials: "include" });
  if (!response.ok) throw new Error("Manifest HTTP " + response.status);
  const parsed = parseM3u8(await response.text(), task.stream.manifestUrl);
  if (parsed.isMaster) {
    const top = parsed.variants.slice().sort((a, b) => (b.bandwidth || 0) - (a.bandwidth || 0))[0];
    if (!top) throw new Error("Master playlist kosong");
    task.stream.manifestUrl = top.url;
    return loadHlsPlaylist(task);
  }
  return parsed;
}

function planHls(task, parsed) {
  if (parsed.drm) throw new Error("Stream terenkripsi DRM — tidak bisa diunduh");
  task.streamEncryption = parsed.encryption || null;
  task.streamEnded = parsed.ended;
  if (parsed.init && !task.streamInit) {
    pushSegment(task, { url: parsed.init.url, byteRange: parsed.init.byteRange, kind: "init" });
    task.streamInit = true;
  }
  if (parsed.segments.some(seg => seg.discontinuity) && parsed.init) task.remux = true;
  const maxSequence = task.segments.reduce((max, seg) => Math.max(max, seg.sequence ?? -1), -1);
  const seenUrls = new Set(task.segments.map(segKey));
  for (const seg of parsed.segments) {
    if (task.stream.isLive) {
      if (seg.sequence <= maxSequence) {
        const existing = task.segments.find(item => item.sequence === seg.sequence && !item.done);
        if (existing) existing.url = seg.url; // URL bertanda tangan diperbarui
        continue;
      }
    } else if (seenUrls.has(segKey(seg))) continue;
    pushSegment(task, { url: seg.url, byteRange: seg.byteRange, sequence: seg.sequence, durationS: seg.durationS });
    seenUrls.add(segKey(seg));
  }
}

/* ---------- DASH ---------- */

async function loadDashMpd(task) {
  const response = await fetch(task.stream.manifestUrl, { credentials: "include" });
  if (!response.ok) throw new Error("Manifest HTTP " + response.status);
  const text = await response.text();
  return callOffscreen(PROTOCOL.offscreen.PARSE_MPD, { text, url: task.stream.manifestUrl }, 30000);
}

function planDash(task, mpd) {
  const variant = mpd.variants.find(item => item.id === task.stream.variantId) || mpd.variants[0];
  if (!variant) throw new Error("Representasi DASH tidak ditemukan");
  if (variant.drm) throw new Error("Stream terenkripsi DRM — tidak bisa diunduh");
  task.streamEnded = !mpd.isLive;
  const seenUrls = new Set(task.segments.map(segKey));
  variant.periods.forEach((period, periodIndex) => {
    const initKey = initKeyOf(period);
    if (initKey && !seenUrls.has(initKey)) {
      pushSegment(task, { url: period.initUrl, byteRange: period.initByteRange || null, kind: "init" });
      seenUrls.add(initKey);
      task.streamInit = true;
      if (periodIndex > 0) task.remux = true;
    }
    for (const seg of period.segments) {
      if (seenUrls.has(segKey(seg))) continue;
      pushSegment(task, { url: seg.url, byteRange: seg.byteRange || null, durationS: seg.durationS || 0 });
      seenUrls.add(segKey(seg));
    }
  });
  // live $Number$ tanpa timeline: hasilkan nomor segmen dari jam dinding
  const live = variant.live;
  if (mpd.isLive && live?.mode === "number" && mpd.availabilityStartTime) {
    const segDurS = live.duration / live.timescale;
    const currentNumber = live.startNumber + Math.floor((Date.now() - mpd.availabilityStartTime) / 1000 / segDurS);
    const lastNumber = task.segments.reduce((max, seg) => Math.max(max, seg.liveNumber ?? -1), currentNumber - 1);
    for (let number = lastNumber + 1; number <= currentNumber; number++) {
      const url = new URL(fillTemplate(live.mediaTpl, {
        RepresentationID: variant.id, Bandwidth: variant.bandwidth || 0, Number: number, Time: (number - live.startNumber) * live.duration
      }), task.stream.manifestUrl).toString();
      if (seenUrls.has(url)) continue;
      pushSegment(task, { url, durationS: segDurS });
      task.segments[task.segments.length - 1].liveNumber = number;
      seenUrls.add(url);
    }
  }
}

async function refreshStreamManifest(task) {
  if (task.stream.type === "hls") {
    const parsed = await loadHlsPlaylist(task);
    planHls(task, parsed);
  } else {
    const mpd = await loadDashMpd(task);
    planDash(task, mpd);
  }
  touch(task);
  return true;
}

/* ---------- dekripsi AES-128 (WebCrypto, PKCS7 ditangani native) ---------- */

async function getAesKey(task) {
  task._aesKey ||= fetch(task.streamEncryption.url, { credentials: "include" })
    .then(response => { if (!response.ok) throw new Error("Key HTTP " + response.status); return response.arrayBuffer(); })
    .then(buffer => crypto.subtle.importKey("raw", buffer, { name: "AES-CBC" }, false, ["decrypt"]));
  return task._aesKey;
}

async function decryptSegment(task, data, sequence) {
  const encryption = task.streamEncryption;
  const key = await getAesKey(task);
  const iv = new Uint8Array(16);
  if (encryption.iv) {
    const hex = encryption.iv.replace(/^0x/i, "").padStart(32, "0");
    for (let i = 0; i < 16; i++) iv[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  } else {
    new DataView(iv.buffer).setBigUint64(8, BigInt(sequence));
  }
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-CBC", iv }, key, data));
}

/* ---------- eksekusi segmen ---------- */

async function fetchStreamSegment(task, index) {
  const seg = task.segments[index];
  const controller = new AbortController();
  task.controllers.add(controller);
  let stallTimer = 0;
  const armStall = () => { clearTimeout(stallTimer); stallTimer = setTimeout(() => controller.abort(), LIMITS.stallMs); };
  try {
    const headers = {};
    if (seg.byteRange) headers.Range = byteRangeHeader(seg.byteRange);
    const response = await fetch(seg.url, { headers, credentials: "include", signal: controller.signal });
    if (response.status === 403 || response.status === 410) {
      const refreshed = await refreshStreamManifest(task).catch(() => false);
      if (refreshed) return "retry";
      seg.error = "Segmen kedaluwarsa";
      return "wait";
    }
    if (!response.ok && response.status !== 206) { seg.error = "HTTP " + response.status; return "retry"; }
    armStall();
    const reader = response.body.getReader();
    const chunks = [];
    let received = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      armStall();
      chunks.push(value); received += value.byteLength; seg.partial = received;
      if (task.state !== "downloading") { try { reader.cancel(); } catch {} return "aborted"; }
    }
    let bytes = concatBuffers(chunks, received);
    if (task.streamEncryption?.method === "AES-128" && seg.kind !== "init") {
      bytes = await decryptSegment(task, bytes, seg.sequence ?? index);
    }
    await kvPut(chunkKey(task.id, index), bytes);
    seg.done = true; seg.bytes = bytes.byteLength; seg.partial = 0; seg.fails = 0; seg.error = "";
    task.received = streamReceived(task);
    touch(task);
    return "done";
  } catch (error) {
    if (task.state !== "downloading") return "aborted";
    seg.error = String(error?.message || error);
    return "retry";
  } finally {
    clearTimeout(stallTimer);
    task.controllers.delete(controller);
  }
}

async function drainSegments(task, concurrency) {
  const worker = async () => {
    while (task.state === "downloading") {
      const index = task.segments.findIndex((seg, i) => !seg.done && !task.busy.has(i));
      if (index < 0) return;
      task.busy.add(index);
      let result;
      try { result = await fetchStreamSegment(task, index); } finally { task.busy.delete(index); }
      if (task.state !== "downloading") return;
      const seg = task.segments[index];
      if (result === "done") continue;
      if (result === "wait") { waitTask(task, seg.error || "Segmen kedaluwarsa"); return; }
      if (result === "aborted") return;
      seg.fails++;
      if (seg.fails >= LIMITS.maxSegmentFails) { failTask(task, seg.error || "Gagal mengunduh stream"); return; }
      await sleep(LIMITS.retryBackoffMs * 2 ** Math.min(seg.fails - 1, 5));
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
}

const pollInterval = task =>
  Math.max(1000, ((task.stream.type === "hls" ? task.stream.targetDurationS : 0) || 4) * 500);

async function recordLive(task) {
  let idlePolls = 0;
  while (task.state === "downloading") {
    await refreshStreamManifest(task).catch(() => {});
    if (task.state !== "downloading") break;
    if (task.segments.some(seg => !seg.done)) {
      await drainSegments(task, 1);
      idlePolls = 0;
    } else if (task.streamEnded) break;
    else if (++idlePolls > 120) break;
    if (task.state !== "downloading") break;
    await sleep(pollInterval(task));
  }
  if (task.state === "downloading" && task.segments.length && task.segments.every(seg => seg.done)) completeTask(task);
}

export async function startStreamRecord(task) {
  if (task.state !== "downloading") return;
  try {
    if (!task.segments.length) {
      if (task.stream.type === "hls") {
        const parsed = await loadHlsPlaylist(task);
        task.stream.targetDurationS = parsed.targetDurationS;
        planHls(task, parsed);
      } else if (task.stream.periods?.length && !task.stream.isLive) {
        const seen = new Set();
        task.stream.periods.forEach(period => {
          const initKey = initKeyOf(period);
          if (initKey && !seen.has(initKey)) {
            pushSegment(task, { url: period.initUrl, byteRange: period.initByteRange || null, kind: "init" });
            seen.add(initKey);
            task.streamInit = true;
          }
          for (const seg of period.segments) { const k = segKey(seg); if (!seen.has(k)) { pushSegment(task, { url: seg.url, byteRange: seg.byteRange || null, durationS: seg.durationS || 0 }); seen.add(k); } }
        });
        task.streamEnded = true;
      } else {
        const mpd = await loadDashMpd(task);
        planDash(task, mpd);
      }
      touch(task);
    }
    if (!task.segments.length) throw new Error("Tidak ada segmen ditemukan");
    if (task.stream.isLive && !task.streamEnded) await recordLive(task);
    else {
      await drainSegments(task, STREAM_CONCURRENCY);
      if (task.state === "downloading" && task.segments.every(seg => seg.done)) completeTask(task);
    }
  } catch (error) {
    failTask(task, String(error?.message || error));
  }
}

/** Pause pada live = stop rekaman & simpan yang sudah terekam. */
export function finalizeLive(task) {
  abortControllers(task);
  task.streamEnded = true;
  if (!task.segments.some(seg => seg.done)) { failTask(task, "Belum ada segmen terekam"); return; }
  task.segments = task.segments.filter(seg => seg.done);
  task.received = streamReceived(task);
  saveTask(task);
}