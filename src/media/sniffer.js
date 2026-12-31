import { parseMpd } from "./manifest/dash.js";
import { parseM3u8 } from "./manifest/hls.js";
import { createEntry, createSource, ENTRY_KIND, SOURCE_PROTOCOL } from "./types.js";
import {
  containerFromMime, mimeFromContainer, qualityLabel,
  dashVariantToEntry, hlsVariantToEntry, hlsRenditionToEntry, hlsMediaToEntry
} from "./normalize.js";
import { toAbsoluteUrl, fileNameFromUrl } from "../core/utils/url.js";

const DIRECT_EXT = /\.(mp4|m4v|mov|webm|mkv|avi|flv|m4a|mp3|aac|ogg|opus|wav|flac)$/i;
const SUBTITLE_EXT = /\.(vtt|srt|ass|ssa|ttml|dfxp)$/i;
const SEGMENT_EXT = /\.(m4s|mp4s|ts|m4f|cmfv|cmfa)$/i;
const AUDIO_CONTAINERS = new Set(["m4a", "mp3", "aac", "ogg", "opus", "wav", "flac"]);
const MAX_ENTRIES = 300;

const EMBED_HOSTS = [
  /youtube(?:-nocookie)?\.com\/embed\//i, /youtube\.com\/shorts\//i,
  /player\.vimeo\.com\/video\//i, /dailymotion\.com\/embed\//i,
  /facebook\.com\/plugins\/video/i, /streamable\.com\/e\//i,
  /bitchute\.com\/embed\//i, /rumble\.com\/embed\//i,
  /ok\.ru\/videoembed\//i, /vk\.com\/video_ext/i, /telegram\.org\/embed/i,
  /odysee\.com\/\$\/embed\//i, /kick\.com\/embed/i, /player\.twitch\.tv\//i
];

const pathOf = url => { try { return new URL(url).pathname; } catch { return ""; } };

function classify(url, contentType = "") {
  const path = pathOf(url);
  if (/\.mpd$/i.test(path) || /application\/dash\+xml/i.test(contentType)) return "dash";
  if (/\.m3u8$/i.test(path) || /mpegurl/i.test(contentType)) return "hls";
  if (SEGMENT_EXT.test(path)) return "segment";
  if (DIRECT_EXT.test(path) || /^(video|audio)\//i.test(contentType)) return "direct";
  if (SUBTITLE_EXT.test(path)) return "subtitle";
  return null;
}

export function startSniffer({ onChange, ignore = [] } = {}) {
  const entries = new Map();          // key → MediaEntry
  const manifestDirs = new Set();     // prefix folder manifest → segmen di bawahnya diabaikan
  const processedManifests = new Map(); // url → isLive (live boleh di-ingest ulang)
  const pendingTs = new Map(); // url → timer
  const embeds = [];
  let mseDetected = false, drmDetected = false, pageDurationS = null;
  let emitTimer = 0, scanTimer = 0;

  const emit = () => {
    onChange?.({
      entries: [...entries.values()],
      meta: {
        pageUrl: location.href, isTopFrame: window.top === window,
        mseDetected, drmDetected, embeds: embeds.slice(), durationS: pageDurationS
      }
    });
  };
  const scheduleEmit = () => { clearTimeout(emitTimer); emitTimer = setTimeout(emit, 400); };
  const scheduleScan = () => { clearTimeout(scanTimer); scanTimer = setTimeout(scanDom, 500); };

  function addEntry(entry) {
    if (entries.size >= MAX_ENTRIES && !entries.has(entry.key)) return;
    const existing = entries.get(entry.key);
    if (existing) {
      for (const source of entry.sources) {
        if (!existing.sources.some(s => s.id === source.id)) existing.sources.push(source);
      }
      existing.url ||= entry.url;
      existing.bytes ||= entry.bytes;
      existing.stream ||= entry.stream;
    } else entries.set(entry.key, entry);
    scheduleEmit();
  }

  /* ---------- media langsung ---------- */
  function noteDirect(url, mimeHint = "") {
    const absUrl = toAbsoluteUrl(url);
    if (!absUrl || absUrl.startsWith("blob:") || absUrl.startsWith("data:")) return;
    if (ignore.some(pattern => pattern.test(absUrl))) return;
    const ext = (pathOf(absUrl).match(DIRECT_EXT) || [])[1]?.toLowerCase();
    const container = ext || containerFromMime(mimeHint) || "mp4";
    const kind = AUDIO_CONTAINERS.has(container) ? ENTRY_KIND.AUDIO : ENTRY_KIND.VIDEO;
    const key = "file:" + absUrl;
    if (entries.has(key)) return;
    addEntry(createEntry({
      key, site: "generic", kind, protocol: SOURCE_PROTOCOL.HTTP,
      container, mime: mimeHint || mimeFromContainer(container), url: absUrl,
      sources: [createSource({ id: "direct", url: absUrl, label: "URL langsung" })],
      quality: { label: container.toUpperCase() },
      extra: { fileName: fileNameFromUrl(absUrl) }
    }));
  }

  function noteSubtitle(url) {
    const absUrl = toAbsoluteUrl(url);
    if (!absUrl) return;
    const ext = (pathOf(absUrl).match(SUBTITLE_EXT) || [])[1]?.toLowerCase() || "vtt";
    addEntry(createEntry({
      key: "sub:" + absUrl, site: "generic", kind: ENTRY_KIND.SUBTITLE,
      container: ext, mime: ext === "vtt" ? "text/vtt" : "application/octet-stream",
      url: absUrl, sources: [createSource({ id: "direct", url: absUrl, label: "URL langsung" })],
      quality: { label: ext.toUpperCase() }
    }));
  }

  function noteImage(url) {
    const absUrl = toAbsoluteUrl(url);
    if (!absUrl) return;
    const container = containerFromMime(fileNameFromUrl(absUrl).split(".").pop() === "webp" ? "image/webp" : "image/jpeg");
    addEntry(createEntry({
      key: "img:" + absUrl, site: "generic", kind: ENTRY_KIND.IMAGE,
      container, mime: mimeFromContainer(container), url: absUrl,
      sources: [createSource({ id: "direct", url: absUrl, label: "URL langsung" })],
      quality: { label: container.toUpperCase() }
    }));
  }

  /* ---------- manifest ---------- */
  async function ingestManifest(url, text, kind) {
    if (ignore.some(pattern => pattern.test(url))) return;
    if (processedManifests.has(url) && !processedManifests.get(url)) return;
    manifestDirs.add(url.slice(0, url.lastIndexOf("/") + 1));

    if (kind === "dash") {
      const mpd = parseMpd(text, url);
      processedManifests.set(url, mpd.isLive);
      pageDurationS ||= mpd.durationS;
      for (const variant of mpd.variants) {
        addEntry(dashVariantToEntry(variant, { manifestUrl: url, durationS: mpd.durationS, isLive: mpd.isLive }));
      }
    } else {
      const hls = parseM3u8(text, url);
      if (hls.isMaster) {
        // ambil playlist varian tertinggi sekali → durasi & status live untuk semua entri
        let media = null, durationS = null;
        const top = hls.variants.slice().sort((a, b) => (b.bandwidth || 0) - (a.bandwidth || 0))[0];
        if (top) {
          try {
            const res = await originalFetch(top.url, { credentials: "include" });
            const parsed = parseM3u8(await res.text(), top.url);
            if (!parsed.isMaster) { media = parsed; durationS = parsed.isLive ? null : parsed.totalDurationS; }
          } catch {}
        }
        processedManifests.set(url, !!media?.isLive);
        pageDurationS ||= durationS;
        for (const variant of hls.variants) {
          addEntry(hlsVariantToEntry(variant, {
            manifestUrl: url, media: variant === top ? media : null, durationS
          }));
        }
        for (const rendition of hls.renditions) {
          if (rendition.url && (rendition.type === "audio" || rendition.type === "subtitles")) {
            addEntry(hlsRenditionToEntry(rendition, { manifestUrl: url, durationS }));
          }
        }
      } else {
        processedManifests.set(url, hls.isLive);
        pageDurationS ||= hls.isLive ? null : hls.totalDurationS;
        addEntry(hlsMediaToEntry(hls, url));
      }
    }
  }

  function inspect(url, contentType, response) {
    try {
      const absUrl = toAbsoluteUrl(url);
      if (!absUrl || absUrl.startsWith("blob:") || absUrl.startsWith("data:")) return;
      const kind = classify(absUrl, contentType);
      if (!kind) return;
      if (kind === "segment") {
        const underManifest = () => [...manifestDirs].some(dir => absUrl.startsWith(dir));
        if (!underManifest() && /\.ts$/i.test(pathOf(absUrl)) && !pendingTs.has(absUrl)) {
          const href = location.href;
          pendingTs.set(absUrl, setTimeout(() => {
            pendingTs.delete(absUrl);
            if (location.href === href && !underManifest()) noteDirect(absUrl, "video/mp2t");
          }, 4000));
        }
        return;
      }
      if (kind === "direct") { noteDirect(absUrl, contentType); return; }
      if (kind === "subtitle") { noteSubtitle(absUrl); return; }
      response.clone().text()
        .then(text => ingestManifest(absUrl, text, kind))
        .catch(() => {});
    } catch {}
  }

  /* ---------- hook fetch & XHR (pola dari page.js v3, digeneralisasi) ---------- */
  const originalFetch = window.fetch.bind(window);
  window.fetch = async function (...args) {
    const response = await originalFetch(...args);
    try {
      const request = args[0];
      const url = typeof request === "string" ? request : request?.url || "";
      inspect(url, response.headers?.get("content-type") || "", response);
    } catch {}
    return response;
  };

  const xhrOpen = XMLHttpRequest.prototype.open;
  const xhrSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url) {
    this.__liquidUrl = url;
    return xhrOpen.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function () {
    this.addEventListener("load", () => {
      try {
        const url = this.responseURL || this.__liquidUrl || "";
        const contentType = this.getResponseHeader?.("content-type") || "";
        const kind = classify(toAbsoluteUrl(url) || "", contentType);
        if (!kind || kind === "segment") { if (kind === "segment") inspect(url, contentType, { clone: () => ({ text: () => Promise.reject() }) }); return; }
        if (kind === "direct") { noteDirect(url, contentType); return; }
        if (!this.responseType || this.responseType === "text") {
          ingestManifest(toAbsoluteUrl(url), this.responseText, kind).catch(() => {});
        } else {
          originalFetch(url, { credentials: "include" }).then(res => res.text())
            .then(text => ingestManifest(toAbsoluteUrl(url), text, kind)).catch(() => {});
        }
      } catch {}
    });
    return xhrSend.apply(this, arguments);
  };

  /* ---------- deteksi MSE (blob:) & EME (DRM) ---------- */
  if (navigator.requestMediaKeySystemAccess) {
    const originalEme = navigator.requestMediaKeySystemAccess.bind(navigator);
    navigator.requestMediaKeySystemAccess = function (keySystem, ...rest) {
      drmDetected = true; scheduleEmit();
      return originalEme(keySystem, ...rest);
    };
  }

  /* ---------- scan DOM: <video>/<audio>/<source>/poster/anchor/iframe ---------- */
  function scanEmbeds() {
    for (const frame of document.querySelectorAll("iframe[src]")) {
      const src = toAbsoluteUrl(frame.src);
      if (!src || embeds.some(embed => embed.url === src)) continue;
      if (EMBED_HOSTS.some(pattern => pattern.test(src))) {
        try { embeds.push({ url: src, host: new URL(src).hostname }); scheduleEmit(); } catch {}
      }
    }
  }

  function scanDom() {
    for (const el of document.querySelectorAll("video,audio")) {
      const src = el.currentSrc || el.src || "";
      if (src.startsWith("blob:")) { mseDetected = true; scheduleEmit(); }
      else if (src) noteDirect(src, el.tagName === "AUDIO" ? "audio/mp4" : "");
      for (const source of el.querySelectorAll("source[src]")) noteDirect(source.src, source.type || "");
      const poster = el.getAttribute("poster");
      if (poster) noteImage(poster);
    }
    for (const anchor of document.querySelectorAll("a[href]")) {
      if (DIRECT_EXT.test(pathOf(anchor.href))) noteDirect(anchor.href);
    }
    scanEmbeds();
  }

  const observer = new MutationObserver(scheduleScan);
  observer.observe(document, {
    childList: true, subtree: true, attributes: true, attributeFilter: ["src", "poster"]
  });
  document.addEventListener("loadedmetadata", scheduleScan, true);

  /* ---------- resource yang sudah terlanjur dimuat sebelum hook terpasang ---------- */
  try {
    for (const resource of performance.getEntriesByType("resource")) {
      const kind = classify(resource.name);
      if (kind === "direct") noteDirect(resource.name);
      else if (kind === "subtitle") noteSubtitle(resource.name);
      else if (kind === "dash" || kind === "hls") {
        originalFetch(resource.name, { credentials: "include" }).then(res => res.text())
          .then(text => ingestManifest(toAbsoluteUrl(resource.name), text, kind)).catch(() => {});
      }
    }
  } catch {}

  /* ---------- navigasi SPA ---------- */
  let lastHref = location.href;
  const onNavigate = () => {
    if (location.href === lastHref) return;
    lastHref = location.href;
    entries.clear(); manifestDirs.clear(); processedManifests.clear();
    embeds.length = 0; pageDurationS = null;
    scheduleScan(); scheduleEmit();
    for (const timer of pendingTs.values()) clearTimeout(timer);
    pendingTs.clear();
  };
  for (const method of ["pushState", "replaceState"]) {
    const original = history[method];
    history[method] = function (...args) { const result = original.apply(this, args); onNavigate(); return result; };
  }
  window.addEventListener("popstate", onNavigate);

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", scanDom, { once: true });
  else scanDom();

  return {
    getEntry: key => entries.get(key) || null,
    getEntries: () => [...entries.values()],
    rescan: scanDom,
    stop() {
      observer.disconnect();
      clearTimeout(emitTimer); clearTimeout(scanTimer);
      for (const timer of pendingTs.values()) clearTimeout(timer);
      pendingTs.clear();
    }
  };
}