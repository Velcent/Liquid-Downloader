import { createEntry, createSource, ENTRY_KIND, SOURCE_PROTOCOL } from "./types.js";
import { sanitizeFileName } from "../core/utils/text.js";

/* ---------- codec & container (dulu FRIENDLY / codecText / mmFmt di panel.js) ---------- */

const CODEC_NAMES = [
  [/^avc1|^h264|^x264/i, "H.264"], [/^vp0?9/i, "VP9"], [/^av01/i, "AV1"],
  [/^hev1|^hvc1|^h265|^hevc/i, "H.265"], [/^avc3/i, "H.264"],
  [/^mp4a/i, "AAC"], [/^opus/i, "Opus"], [/^vorbis/i, "Vorbis"],
  [/^ac-3/i, "AC-3"], [/^ec-3/i, "E-AC-3"], [/^flac/i, "FLAC"], [/^mp3/i, "MP3"], [/^dtsc/i, "DTS"]
];

export function friendlyCodec(raw) {
  if (!raw) return "";
  const base = String(raw).trim().split(".")[0];
  for (const [pattern, name] of CODEC_NAMES) if (pattern.test(base)) return name;
  return base.toUpperCase();
}

const MIME_TO_CONTAINER = {
  "video/mp4": "mp4", "audio/mp4": "m4a", "audio/x-m4a": "m4a",
  "video/webm": "webm", "audio/webm": "webm", "video/x-matroska": "mkv",
  "audio/mpeg": "mp3", "audio/ogg": "ogg", "audio/opus": "opus", "video/ogg": "ogv",
  "audio/flac": "flac", "audio/wav": "wav", "video/quicktime": "mov", "video/x-flv": "flv",
  "video/mp2t": "ts", "application/dash+xml": "mpd",
  "application/vnd.apple.mpegurl": "m3u8", "application/x-mpegurl": "m3u8",
  "text/vtt": "vtt", "application/ttml+xml": "ttml",
  "image/jpeg": "jpg", "image/webp": "webp", "image/png": "png"
};
const CONTAINER_TO_MIME = Object.fromEntries(
  Object.entries(MIME_TO_CONTAINER).filter(([, container]) => !["mpd", "m3u8"].includes(container)).map(([mime, container]) => [container, mime])
);

export const containerFromMime = (mime = "") => MIME_TO_CONTAINER[mime.split(";")[0].trim().toLowerCase()] || mime.split("/")[1] || "";
export const mimeFromContainer = container => CONTAINER_TO_MIME[container] || "application/octet-stream";

export function codecsFromMime(mime = "") {
  const match = mime.match(/codecs="([^"]+)"/);
  return match ? match[1].split(",").map(part => part.trim()).filter(Boolean) : [];
}

/** Dulu codecText() panel.js */
export function codecLabel(entry) {
  return [friendlyCodec(entry.codecs.video), friendlyCodec(entry.codecs.audio)].filter(Boolean).join(" + ");
}

/* ---------- label kualitas & ukuran ---------- */

export function qualityLabel({ kind, height, fps, bitrate, label }) {
  if (label) return label;
  if (kind === ENTRY_KIND.AUDIO) return bitrate ? Math.round(bitrate / 1000) + " kbps" : "Audio";
  if (height) return height + "p" + (fps && fps > 30 ? Math.round(fps) : "");
  return bitrate ? Math.round(bitrate / 1000) + " kbps" : "?";
}

export const estimateBytes = (bitrate, durationS) =>
  bitrate && durationS ? Math.round((bitrate / 8) * durationS) : null;

/** Dulu sort formats di page.js + mmSorted di panel.js — satu aturan. */
export function sortEntries(entries) {
  return entries.slice().sort((a, b) =>
    (b.quality.height || 0) - (a.quality.height || 0) ||
    (b.quality.bitrate || 0) - (a.quality.bitrate || 0) ||
    (b.track.isDefault ? 1 : 0) - (a.track.isDefault ? 1 : 0) ||
    String(a.track.label).localeCompare(String(b.track.label)));
}

/** Dulu fileName() + urlTag() + sanitize() di panel.js */
export const urlTag = media => {
  const id = media?.extra?.videoId || "";
  return id ? ` [${id}]` : "";
};

export function fileNameFor(entry, { title, host, videoId }) {
  const quality = qualityLabel({ kind: entry.kind, ...entry.quality });
  return sanitizeFileName(title || "video") + ` [${quality}]` + (host ? ` (${host})` : "") + (videoId ? ` [${videoId}]` : "") + "." + entry.container;
}

/* ---------- konversi varian DASH/HLS → MediaEntry (dipakai sniffer & adapter generic) ---------- */

export function dashVariantToEntry(variant, { manifestUrl, durationS, isLive, site = "generic" }) {
  const kind = variant.kind === "text" ? ENTRY_KIND.SUBTITLE : variant.kind === "audio" ? ENTRY_KIND.AUDIO : ENTRY_KIND.VIDEO;
  return createEntry({
    key: `dash:${manifestUrl}:${variant.id}`,
    site, kind,
    protocol: variant.singleFile ? SOURCE_PROTOCOL.HTTP : SOURCE_PROTOCOL.DASH,
    container: variant.container, mime: variant.mimeType,
    url: variant.singleFile ? variant.fileUrl : manifestUrl,
    sources: [createSource({ id: "dash", url: manifestUrl, label: "DASH" })],
    quality: {
      label: qualityLabel({ kind, height: variant.height, fps: variant.fps, bitrate: variant.bandwidth }),
      width: variant.width, height: variant.height, fps: variant.fps, bitrate: variant.bandwidth
    },
    codecs: kind === ENTRY_KIND.AUDIO ? { audio: variant.codecs } : { video: variant.codecs },
    bytes: estimateBytes(variant.bandwidth, durationS),
    durationS,
    track: { lang: variant.lang || "", label: variant.label || "", isDefault: !!variant.isDefault },
    drm: variant.drm,
    stream: variant.singleFile ? null : {
      type: "dash", manifestUrl, isLive,
      periods: variant.periods, live: variant.live || null,
      variantId: variant.id
    }
  });
}

function hlsKindOf(codecs = "", height = null) {
  const parts = codecs.split(",").map(part => part.trim());
  const hasVideo = height || parts.some(part => /^(avc1|avc3|hvc1|hev1|vp09|av01)/i.test(part));
  const hasAudio = parts.some(part => /^(mp4a|ac-3|ec-3|opus|flac)/i.test(part));
  if (hasVideo && hasAudio) return ENTRY_KIND.MUXED;
  if (hasVideo) return ENTRY_KIND.VIDEO;
  if (hasAudio) return ENTRY_KIND.AUDIO;
  return ENTRY_KIND.MUXED;
}

export function hlsVariantToEntry(variant, { manifestUrl, media = null, durationS = null, site = "generic" }) {
  const kind = hlsKindOf(variant.codecs, variant.height);
  const parts = variant.codecs.split(",").map(part => part.trim());
  return createEntry({
    key: `hls:${variant.url}`,
    site, kind, protocol: SOURCE_PROTOCOL.HLS,
    container: "mp4", mime: "video/mp4",
    url: variant.url,
    sources: [createSource({ id: "hls", url: manifestUrl, label: "HLS" })],
    quality: {
      label: variant.name || qualityLabel({ kind, height: variant.height, fps: variant.fps, bitrate: variant.bandwidth }),
      width: variant.width, height: variant.height, fps: variant.fps, bitrate: variant.bandwidth
    },
    codecs: { video: parts[0] || null, audio: parts[1] || null },
    bytes: estimateBytes(variant.bandwidth, durationS),
    durationS,
    drm: !!media?.drm,
    stream: { type: "hls", manifestUrl: variant.url, isLive: media ? media.isLive : false, media }
  });
}

export function hlsRenditionToEntry(rendition, { manifestUrl, durationS = null, site = "generic" }) {
  const isAudio = rendition.type === "audio";
  return createEntry({
    key: `hls:${rendition.url}`,
    site, kind: isAudio ? ENTRY_KIND.AUDIO : ENTRY_KIND.SUBTITLE,
    protocol: SOURCE_PROTOCOL.HLS,
    container: isAudio ? "m4a" : "vtt", mime: isAudio ? "audio/mp4" : "text/vtt",
    url: rendition.url,
    sources: [createSource({ id: "hls", url: manifestUrl, label: "HLS" })],
    quality: { label: rendition.name || rendition.lang || (isAudio ? "Audio" : "Subtitle") },
    durationS,
    track: { lang: rendition.lang, label: rendition.name, isDefault: rendition.default },
    stream: { type: "hls", manifestUrl: rendition.url, isLive: false, media: null }
  });
}

export function hlsMediaToEntry(media, manifestUrl, { site = "generic" } = {}) {
  return createEntry({
    key: `hls:${manifestUrl}`,
    site, kind: ENTRY_KIND.MUXED, protocol: SOURCE_PROTOCOL.HLS,
    container: media.init ? "mp4" : "ts", mime: media.init ? "video/mp4" : "video/mp2t",
    url: manifestUrl,
    sources: [createSource({ id: "hls", url: manifestUrl, label: "HLS" })],
    quality: { label: media.isLive ? "LIVE" : "HLS" },
    durationS: media.isLive ? null : media.totalDurationS,
    drm: media.drm,
    stream: { type: "hls", manifestUrl, isLive: media.isLive, media }
  });
}