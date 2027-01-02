import { LIMITS } from "../../../core/config.js";
import { sortEntries } from "../../normalize.js";
import {
  INNERTUBE_CLIENTS, BOOT_CLIENTS, setFetchImpl, clearPlayerCache,
  fetchPlayerResponse, getCachedPlayerResponse, cachePlayerResponse, findRawFormat
} from "./innertube.js";
import { getSolver, resetSolver, solverStatus, resolveFormatUrl } from "./player-js.js";
import {
  normalizeFormat, mergeFormatEntry, notePlaybackUrl, lookupPlaybackUrl,
  applyPlaybackSources, entryKeyFor, rawKeyFor
} from "./formats.js";
import { extractCaptionTracks, extractTranslationLanguages, captionEntries } from "./captions.js";
import { thumbnailEntries } from "./thumbnails.js";
import { ENTRY_KIND } from "../../types.js";

const state = {
  videoId: null, title: "", author: "", durationS: 0, isLive: false,
  entries: new Map(),        // key → MediaEntry (video/audio/muxed)
  rawFormats: new Map(),     // itag|trackId|client → format mentah
  playerUrls: new Map(),     // itag|lang → { url, ts }
  captionTracks: [], translations: [], clients: [], errors: []
};
let ctxRef = null, emitTimer = 0, booting = false, hooksInstalled = false, navInstalled = false;
let nativeFetch = null;

/** Dulu videoId() page.js. */
export function videoIdFromUrl(href = location.href) {
  try {
    const url = new URL(href);
    const param = url.searchParams.get("v");
    if (param) return param;
    const match = url.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]{11})/);
    return match ? match[1] : null;
  } catch { return null; }
}

function resetState(videoId) {
  state.videoId = videoId; state.title = ""; state.author = ""; state.durationS = 0; state.isLive = false;
  state.entries.clear(); state.rawFormats.clear(); state.playerUrls.clear();
  state.captionTracks = []; state.translations = []; state.clients = [];
}

/* ---------- hook fetch/XHR khusus YouTube (dulu page.js) ---------- */
function installHooks() {
  if (hooksInstalled) return;
  hooksInstalled = true;
  nativeFetch = window.fetch.bind(window);
  setFetchImpl(nativeFetch); // innertube & solver pakai fetch asli → tidak diproses hook sendiri

  const isPlayerApi = url => /\/youtubei\/v1\/player(?:[?/]|$)/.test(url);
  const isPlayback = url => /googlevideo\.com\/videoplayback/.test(url);

  window.fetch = async function (...args) {
    const response = await nativeFetch(...args);
    try {
      const request = args[0];
      const url = typeof request === "string" ? request
        : request instanceof URL ? request.href
        : request?.url || "";
      if (isPlayerApi(url)) response.clone().json().then(pr => { if (pr?.streamingData) ingest(pr, "page"); }).catch(() => {});
      else if (isPlayback(url)) notePlaybackUrl(state.playerUrls, url);
    } catch {}
    return response;
  };

  const xhrOpen = XMLHttpRequest.prototype.open, xhrSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url) { this.__liquidUrl = String(url); return xhrOpen.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function () {
    this.addEventListener("load", () => {
      try {
        const url = this.responseURL || this.__liquidUrl || "";
        if (isPlayerApi(url)) {
          const pr = this.responseType === "json" ? this.response
            : (!this.responseType || this.responseType === "text") ? JSON.parse(this.responseText) : null;
          if (pr?.streamingData) ingest(pr, "page");
        } else if (isPlayback(url)) notePlaybackUrl(state.playerUrls, url);
      } catch {}
    });
    return xhrSend.apply(this, arguments);
  };
}

/* ---------- ingest player response (dulu ingest() page.js) ---------- */
async function ingest(playerResponse, clientId) {
  const details = playerResponse.videoDetails;
  const videoId = details?.videoId;
  if (!videoId || videoId !== state.videoId) return;
  cachePlayerResponse(videoId, clientId, playerResponse);

  state.title = details.title || state.title;
  state.author = details.author || state.author;
  state.durationS = parseInt(details.lengthSeconds, 10) || state.durationS;
  state.isLive = !!details.isLive;

  const tracks = extractCaptionTracks(playerResponse);
  if (tracks.length >= state.captionTracks.length) state.captionTracks = tracks;
  const translations = extractTranslationLanguages(playerResponse);
  if (translations.length >= state.translations.length) state.translations = translations;
  if (!state.clients.includes(clientId)) state.clients.push(clientId);

  const streaming = playerResponse.streamingData || {};
  const jobs = [
    ...(streaming.formats || []).map(raw => [raw, ENTRY_KIND.MUXED]),
    ...(streaming.adaptiveFormats || []).map(raw => [raw, /^audio\//i.test(raw.mimeType || "") ? ENTRY_KIND.AUDIO : ENTRY_KIND.VIDEO])
  ];
  for (const [raw, kind] of jobs) {
    if (!raw?.itag) continue;
    const normalized = normalizeFormat(raw, kind, state.durationS);
    state.rawFormats.set(rawKeyFor(normalized.itag, normalized.trackId, clientId), raw);
    const resolved = await resolveFormatUrl(raw, nativeFetch);
    mergeFormatEntry(state.entries, videoId, normalized, clientId, resolved);
  }
  scheduleEmit();
}

/* ---------- hasil & emit ---------- */
function buildResult() {
  applyPlaybackSources(state.entries, state.playerUrls);
  const entries = [
    ...state.entries.values(),
    ...captionEntries(state.captionTracks, state.translations, state.videoId),
    ...thumbnailEntries(state.videoId)
  ];
  return {
    site: "youtube", pageUrl: location.href,
    title: state.title, author: state.author, durationS: state.durationS, isLive: state.isLive,
    entries: sortEntries(entries), embeds: [],
    flags: { mse: false, drm: false },
    extra: { videoId: state.videoId, clients: state.clients.slice(), solver: solverStatus(), errors: state.errors.slice() },
    ts: Date.now()
  };
}

function scheduleEmit() {
  clearTimeout(emitTimer);
  emitTimer = setTimeout(() => { if (state.videoId && ctxRef) ctxRef.emit(buildResult()); }, 300);
}

/* ---------- boot & navigasi SPA (dulu boot() + yt-navigate-finish) ---------- */
async function boot({ force = false, clients = null } = {}) {
  const videoId = videoIdFromUrl();
  if (!videoId) {
    state.videoId = null;
    ctxRef?.emit({ site: "youtube", pageUrl: location.href, title: "", entries: [], embeds: [], flags: {}, ts: Date.now() });
    return;
  }
  if (force) { clearPlayerCache(); resetSolver(); state.playerUrls.clear(); }
  if (state.videoId !== videoId) resetState(videoId);
  if (booting) return;
  booting = true;
  try {
    getSolver(nativeFetch); // pemanasan paralel, tidak diblok
    const initial = window.ytInitialPlayerResponse;
    if (initial?.videoDetails?.videoId === videoId && initial.streamingData) await ingest(initial, "page");
    state.errors.length = 0;
    for (const clientId of clients || BOOT_CLIENTS) {
      if (clientId !== "web" && !INNERTUBE_CLIENTS[clientId]) continue;
      try { await ingest(await fetchPlayerResponse(videoId, clientId, { force }), clientId); }
      catch (error) { state.errors.push(`${clientId}: ${String(error?.message || error)}`); }
    }
  } finally { booting = false; }
}

function installNavigationWatcher() {
  if (navInstalled) return;
  navInstalled = true;
  window.addEventListener("yt-navigate-finish", () => boot({ force: true }));
  window.addEventListener("popstate", () => boot());
}

const domReady = () => new Promise(resolve => {
  if (document.readyState !== "loading") resolve();
  else document.addEventListener("DOMContentLoaded", resolve, { once: true });
});

/* ---------- kontrak adapter (registry.js Bagian 3) ---------- */
export const youtubeAdapter = {
  id: "youtube",
  priority: 100,

  matches(url) {
    try {
      const { hostname } = new URL(url);
      return /(^|\.)youtube\.com$/.test(hostname) || hostname === "www.youtube-nocookie.com";
    } catch { return false; }
  },

  async extract(ctx, options = {}) {
    ctxRef = ctx;
    installHooks();
    installNavigationWatcher();
    if (!options.force) await domReady();
    await boot(options);
  },

  /**
   * Dipakai UI (salin/buka/unduh) DAN engine (refresh URL kedaluwarsa).
   * Menggantikan bridge "resolveVid" panel.js + "need-url" bg.js v3.
   * extra = { videoId, itag, trackId } dari task — bisa untuk video yang tidak sedang dibuka.
   */
  async resolveUrl(entryKey, sourceId, extra) {
    let info = extra;
    if (!info?.itag && entryKey?.startsWith("yt:")) {
      const [, videoId, itag, ...trackParts] = entryKey.split(":");
      info = { videoId, itag: Number(itag), trackId: trackParts.join(":") };
    }
    if (!info?.itag) return null;
    const videoId = info.videoId || videoIdFromUrl();
    const itag = Number(info.itag);
    const trackId = info.trackId || "";

    const entry = state.entries.get(entryKeyFor(videoId, itag, trackId));
    const playback = lookupPlaybackUrl(state.playerUrls, itag, trackId, entry?.track.isDefault);
    if (playback) return playback;

    const order = ["web_creator", "visionos", "tv_samsung", "tv_downgraded", "ios_producer", "web", "page"];
    const tries = [...new Set([sourceId === "player" ? null : sourceId, ...order].filter(Boolean))];

    let fallback = null;
    for (const clientId of tries) {
      const fetchable = clientId === "web" || !!INNERTUBE_CLIENTS[clientId];
      let raw = state.rawFormats.get(rawKeyFor(itag, trackId, clientId));
      if (!raw && fetchable) {
        const pr = getCachedPlayerResponse(videoId, clientId)
          || await fetchPlayerResponse(videoId, clientId).catch(() => null);
        raw = pr ? findRawFormat(pr, itag, trackId) : null;
        if (raw) state.rawFormats.set(rawKeyFor(itag, trackId, clientId), raw);
      }
      if (raw) {
        const resolved = await resolveFormatUrl(raw, nativeFetch);
        if (resolved.url && !resolved.throttled && !resolved.cipher) return resolved.url;
        if (resolved.url && !fallback) fallback = resolved.url;
      }
    }
    return fallback;
  }
};