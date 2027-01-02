import { LIMITS } from "../../../core/config.js";
import { getSolver } from "./player-js.js";

/**
 * Profil client InnerTube. Versini mengikuti v3 — perbarui berkala bila YouTube menolak.
 * `web: null` = pakai context asli halaman (ytcfg).
 */
export const INNERTUBE_CLIENTS = {
  web_creator:   { clientName: "WEB_CREATOR", clientVersion: "1.20260707.00.00" },
  visionos:      { clientName: "VISIONOS", clientVersion: "1.02", deviceMake: "Apple", deviceModel: "RealityDevice17,1", osName: "visionOS", osVersion: "26.5.23O471" },
  tv_samsung:    { clientName: "TVHTML5", clientVersion: "5.20260707", deviceMake: "Samsung", deviceModel: "UKS9800", osName: "Tizen", osVersion: "2.4.0" },
  tv_downgraded: { clientName: "TVHTML5", clientVersion: "5.20260707" },
  ios_producer:  { clientName: "IOS_PRODUCER", clientVersion: "0.147.945", deviceMake: "Apple", deviceModel: "iPhone16,2", osName: "iPhone", osVersion: "18.3.2.22D82" },
  web: null
};

/** Dulu PRIO di page.js — urutan sumber URL terbaik. */
export const SOURCE_PRIORITY = {
  player: 0, web_creator: 1, visionos: 2, tv_samsung: 3,
  tv_downgraded: 4, ios_producer: 5, page: 6, web: 7
};
export const sourcePriority = id => SOURCE_PRIORITY[id] ?? 9;

/** Client yang di-boot otomatis (dulu urutan hardcode di boot() page.js). */
export const BOOT_CLIENTS = ["web_creator", "visionos", "tv_samsung", "tv_downgraded", "ios_producer", "web"];

const ytcfg = () => (window.ytcfg && window.ytcfg.data_) || {};
const responseCache = new Map(); // videoId|client → { ts, response }
let fetchImpl = null;

/** Adapter menyetel fetch asli (sebelum di-hook) agar tidak memproses responsnya sendiri. */
export function setFetchImpl(fn) { fetchImpl = fn; }
export function clearPlayerCache() { responseCache.clear(); }

export function cachePlayerResponse(videoId, clientId, response) {
  responseCache.set(videoId + "|" + clientId, { ts: Date.now(), response });
}

export function getCachedPlayerResponse(videoId, clientId) {
  const cached = responseCache.get(videoId + "|" + clientId);
  return cached && Date.now() - cached.ts < LIMITS.playerCacheMs ? cached.response : null;
}

/** Dulu fetchPlayer() page.js (dan salinannya di panel.js). */
export async function fetchPlayerResponse(videoId, clientId, { force = false } = {}) {
  if (!force) {
    const cached = getCachedPlayerResponse(videoId, clientId);
    if (cached) return cached;
  }
  const baseContext = ytcfg().INNERTUBE_CONTEXT
    || { client: { clientName: "WEB", clientVersion: "2.20240726.00.00", hl: "en", gl: "US" } };
  const context = JSON.parse(JSON.stringify(baseContext));

  if (clientId !== "web") {
    context.client = { ...INNERTUBE_CLIENTS[clientId], hl: "en", gl: "US", timeZone: "UTC", utcOffsetMinutes: 0 };
    const visitorData = ytcfg().VISITOR_DATA;
    if (visitorData) context.client.visitorData = visitorData;
    // FIX bug v3: dulu `client === "tv"` — tidak pernah cocok dengan tv_samsung/tv_downgraded
    if (clientId.startsWith("tv")) context.thirdParty = { embedUrl: "https://www.youtube.com/" };
  }

  const doFetch = fetchImpl || window.fetch.bind(window);
  const headers = { "Content-Type": "application/json" };
  const body = { context, videoId, contentCheckOk: true, racyCheckOk: true };
  let credentials = clientId === "web" ? "include" : "omit";

  if (clientId === "web_creator") {
    credentials = "include"; // wajib: cookie login ikut terkirim
    headers["X-Youtube-Client-Name"] = "62";
    headers["X-Youtube-Client-Version"] = INNERTUBE_CLIENTS.web_creator.clientVersion;
    Object.assign(headers, await sapisidHashHeaders());
    const { sts } = await getSolver(doFetch);
    body.playbackContext = {
      contentPlaybackContext: {
        currentUrl: location.href, vis: 0, splay: false,
        autoCaptionsDefaultOn: false, autonavState: "STATE_NONE",
        html5Preference: "HTML5_PREF_WANTS", lactMilliseconds: "-1",
        ...(sts ? { signatureTimestamp: sts } : {})
      }
    };
  }

  const apiKey = ytcfg().INNERTUBE_API_KEY;
  const url = "https://www.youtube.com/youtubei/v1/player?prettyPrint=false" + (apiKey ? "&key=" + apiKey : "");

  const response = await doFetch(url, { method: "POST", credentials, headers, body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`InnerTube ${clientId}: HTTP ${response.status}`);

  const playerResponse = await response.json();
  if (!playerResponse?.streamingData) {
    throw new Error(`InnerTube ${clientId}: ${playerResponse?.playabilityStatus?.status || "no streamingData"}`);
  }
  cachePlayerResponse(videoId, clientId, playerResponse);
  return playerResponse;
}

/** Dulu findRaw() page.js & panel.js. */
export function findRawFormat(playerResponse, itag, trackId = "") {
  const streaming = playerResponse?.streamingData || {};
  return [...(streaming.formats || []), ...(streaming.adaptiveFormats || [])]
    .find(format => format.itag === itag && ((format.audioTrack?.id) || "") === (trackId || "")) || null;
}

const getCookie = name =>
  (document.cookie.match(new RegExp("(?:^|;\\s*)" + name + "=([^;]+)")) || [])[1];

async function sapisidHashHeaders() {
  try {
    const sapisid = getCookie("__Secure-3PAPISID") || getCookie("__Secure-1PAPISID") || getCookie("SAPISID");
    if (!sapisid || !crypto?.subtle) return {};
    const ts = Math.floor(Date.now() / 1000);
    const origin = "https://www.youtube.com";
    const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(`${ts} ${sapisid} ${origin}`));
    const hash = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
    return {
      Authorization: `SAPISIDHASH ${ts}_${hash}`,
      "X-Origin": origin,
      "X-Goog-AuthUser": String(ytcfg().SESSION_INDEX ?? 0)
    };
  } catch { return {}; }
}