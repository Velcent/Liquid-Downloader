import { createEntry, createSource, ENTRY_KIND, SOURCE_PROTOCOL } from "../../types.js";
import { containerFromMime, codecsFromMime, mimeFromContainer, qualityLabel } from "../../normalize.js";
import { sourcePriority } from "./innertube.js";
import { LIMITS } from "../../../core/config.js";
import { toAbsoluteUrl, stripQueryParams, getQueryParam } from "../../../core/utils/url.js";

export const SOURCE_LABELS = {
  player: "Player", web_creator: "Web Creator", visionos: "visionOS",
  tv_samsung: "TV Samsung", tv_downgraded: "TV (fallback)",
  ios_producer: "iOS Producer", page: "Page", web: "Web"
};

export const entryKeyFor = (videoId, itag, trackId = "") => `yt:${videoId}:${itag}:${trackId}`;
export const rawKeyFor = (itag, trackId, clientId) => `${itag}|${trackId || ""}|${clientId}`;

/** Dulu normFormats() page.js — satu format mentah → data ternormalisasi. */
export function normalizeFormat(rawFormat, kind, videoDurationS = 0) {
  const mime = rawFormat.mimeType || "";
  const container = containerFromMime(mime);
  const codecList = codecsFromMime(mime);
  const audioTrack = rawFormat.audioTrack || null;
  const trackId = audioTrack?.id || "";
  return {
    raw: rawFormat,
    itag: rawFormat.itag, trackId, kind, container,
    mime: mime.split(";")[0] || mimeFromContainer(container),
    quality: {
      label: qualityLabel({ kind, height: rawFormat.height, fps: rawFormat.fps, bitrate: rawFormat.bitrate, label: rawFormat.qualityLabel }),
      width: rawFormat.width || null, height: rawFormat.height || null, fps: rawFormat.fps || null,
      bitrate: rawFormat.bitrate || null, averageBitrate: rawFormat.averageBitrate || null,
      sampleRate: rawFormat.audioSampleRate || null, channels: rawFormat.audioChannels || null
    },
    codecs: {
      video: kind === ENTRY_KIND.AUDIO ? null : (codecList[0] || null),
      audio: kind === ENTRY_KIND.AUDIO ? (codecList[0] || null) : (codecList[1] || null)
    },
    bytes: parseInt(rawFormat.contentLength, 10) || null,
    durationS: parseInt(rawFormat.approxDurationMs, 10) / 1000 || videoDurationS || null,
    track: {
      id: trackId,
      lang: rawFormat.language || trackId.split(".")[0] || "",
      label: audioTrack?.displayName || "",
      isDefault: !!audioTrack?.audioIsDefault
    }
  };
}

function refreshBestUrl(entry) {
  entry.sources.sort((a, b) => sourcePriority(a.id) - sourcePriority(b.id));
  const clean = entry.sources.find(s => s.url && !s.flags?.throttled && !s.flags?.cipher);
  entry.url = (clean || entry.sources.find(s => s.url))?.url || null;
}

/** Dulu loop entries/variants di ingest() page.js. */
export function mergeFormatEntry(entriesMap, videoId, normalized, clientId, resolved) {
  const key = entryKeyFor(videoId, normalized.itag, normalized.trackId);
  let entry = entriesMap.get(key);
  if (!entry) {
    entry = createEntry({
      key, site: "youtube", kind: normalized.kind, protocol: SOURCE_PROTOCOL.HTTP,
      container: normalized.container, mime: normalized.mime, url: null, sources: [],
      quality: normalized.quality, codecs: normalized.codecs,
      bytes: normalized.bytes, durationS: normalized.durationS, track: normalized.track,
      extra: { videoId, itag: normalized.itag, trackId: normalized.trackId }
    });
    entriesMap.set(key, entry);
  } else {
    if (!entry.track.label && normalized.track.label) entry.track = normalized.track;
    entry.bytes ||= normalized.bytes;
    entry.durationS ||= normalized.durationS;
  }
  const source = createSource({
    id: clientId, url: resolved.url, label: SOURCE_LABELS[clientId] || clientId,
    flags: { cipher: resolved.cipher, throttled: resolved.throttled }
  });
  const existing = entry.sources.findIndex(item => item.id === clientId);
  if (existing >= 0) { if (source.url || !entry.sources[existing].url) entry.sources[existing] = source; }
  else entry.sources.push(source);
  refreshBestUrl(entry);
  return entry;
}

/** Dulu noteMediaUrl() page.js — tangkap URL googlevideo yang sedang diputar. */
export function notePlaybackUrl(playerUrls, rawUrl) {
  try {
    const url = toAbsoluteUrl(rawUrl);
    const itag = getQueryParam(url, "itag");
    if (!itag) return;
    const xtags = getQueryParam(url, "xtags") || "";
    const lang = (xtags.match(/(?:^|:)lang=([^:]+)/) || [])[1] || "";
    playerUrls.set(itag + "|" + lang, {
      url: stripQueryParams(url, ["range", "rn", "rbuf", "ump"]), ts: Date.now()
    });
  } catch {}
}

export function lookupPlaybackUrl(playerUrls, itag, trackId = "", isDefault = false) {
  const lang = (trackId || "").split(".")[0];
  const found = playerUrls.get(itag + "|" + lang) || (isDefault ? playerUrls.get(itag + "|") : null);
  return found && Date.now() - found.ts < LIMITS.mediaUrlTtlMs ? found.url : null;
}

/** Dulu overlay playerUrls di emit() page.js — sumber "player" jadi prioritas utama. */
export function applyPlaybackSources(entriesMap, playerUrls) {
  for (const entry of entriesMap.values()) {
    const url = lookupPlaybackUrl(playerUrls, entry.extra.itag, entry.track.id, entry.track.isDefault);
    entry.sources = entry.sources.filter(source => source.id !== "player");
    if (url) entry.sources.push(createSource({ id: "player", url, label: SOURCE_LABELS.player }));
    refreshBestUrl(entry);
  }
}