import { createEntry, createSource, ENTRY_KIND, SOURCE_PROTOCOL } from "../../types.js";
import { setQueryParam, toAbsoluteUrl } from "../../../core/utils/url.js";

const runsText = label => label?.simpleText || (label?.runs || []).map(run => run.text).join("") || "";

/** Dulu blok captionTracks di ingest() page.js. */
export function extractCaptionTracks(playerResponse) {
  const tracklist = playerResponse?.captions?.playerCaptionsTracklistRenderer;
  return ((tracklist?.captionTracks) || []).map(track => ({
    lang: track.languageCode || "",
    name: runsText(track.name) || track.languageCode || "Subtitle",
    kind: track.kind || "",                       // "asr" = auto-generated
    vssId: track.vssId || "",
    baseUrl: toAbsoluteUrl(track.baseUrl),
    isTranslatable: track.isTranslatable !== false
  })).filter(track => track.baseUrl);
}

/** Dulu blok translationLanguages di ingest() page.js — dedup + urut nama. */
export function extractTranslationLanguages(playerResponse) {
  const tracklist = playerResponse?.captions?.playerCaptionsTracklistRenderer;
  const seen = new Set();
  return ((tracklist?.translationLanguages) || []).map(language => ({
    lang: language.languageCode || "",
    name: runsText(language.languageName) || language.languageCode || ""
  })).filter(language => {
    if (!language.lang || seen.has(language.lang)) return false;
    seen.add(language.lang); return true;
  }).sort((a, b) => a.name.localeCompare(b.name));
}

/** Dulu mmSubUrl() panel.js + fetchSubText() bg.js — satu builder URL timedtext. */
export function buildCaptionUrl(baseUrl, { tlang, fmt } = {}) {
  let url = baseUrl;
  if (tlang) url = setQueryParam(url, "tlang", tlang);
  return setQueryParam(url, "fmt", fmt === "xml" ? "srv3" : "vtt");
}

export const CAPTION_FORMATS = ["srt", "vtt", "txt", "xml"];

/** Track → MediaEntry subtitle. Opsi terjemahan dibawa di extra (dulu subEntries() panel.js). */
export function captionEntries(tracks, translations, videoId) {
  return tracks.map(track => createEntry({
    key: `yt:${videoId}:sub:${track.vssId || track.lang}`,
    site: "youtube", kind: ENTRY_KIND.SUBTITLE, protocol: SOURCE_PROTOCOL.HTTP,
    container: "vtt", mime: "text/vtt", url: track.baseUrl,
    sources: [createSource({ id: "timedtext", url: track.baseUrl, label: "Timedtext" })],
    quality: { label: track.name },
    track: { id: track.vssId, lang: track.lang, label: track.name, isDefault: false },
    extra: {
      videoId, captionKind: track.kind, isTranslatable: track.isTranslatable,
      translations, formats: CAPTION_FORMATS
    }
  }));
}