import { ENTRY_KIND } from "../../media/types.js";
import { sortEntries } from "../../media/normalize.js";

export const sel = {
  muxed: "", video: "", audio: "", sub: "", thumb: "",
  mergeVideo: "", mergeAudios: new Set(), mergeSubs: new Set(), mergeThumb: "",
  subFmt: "srt", source: {}
};

export function lists(media) {
  const entries = media?.entries || [];
  const of = kind => sortEntries(entries.filter(entry => entry.kind === kind));
  const audios = of(ENTRY_KIND.AUDIO);
  const byTrack = new Map();
  for (const audio of audios) {
    const trackKey = audio.track.id || audio.track.lang || "default";
    const current = byTrack.get(trackKey);
    if (!current || (audio.quality.bitrate || 0) > (current.quality.bitrate || 0)) byTrack.set(trackKey, audio);
  }
  const subOptions = [];
  for (const entry of of(ENTRY_KIND.SUBTITLE)) {
    subOptions.push({ key: entry.key, entry, lang: entry.track.lang, name: entry.track.label || entry.track.lang, kind: entry.extra.captionKind || "", tl: false });
    for (const translation of entry.extra.translations || []) {
      subOptions.push({ key: "tl|" + translation.lang + "|" + entry.key, entry, src: entry, lang: translation.lang, name: translation.name, kind: "", tl: true });
    }
  }
  return {
    muxed: of(ENTRY_KIND.MUXED), video: of(ENTRY_KIND.VIDEO), audio: audios,
    subs: of(ENTRY_KIND.SUBTITLE), thumbs: of(ENTRY_KIND.IMAGE),
    mergeAudios: sortEntries([...byTrack.values()]), subOptions
  };
}

export function syncSelection(media) {
  const L = lists(media);
  const valid = (arr, key) => arr.some(item => item.key === key);
  if (!valid(L.muxed, sel.muxed)) sel.muxed = L.muxed[0]?.key || "";
  if (!valid(L.video, sel.video)) sel.video = L.video[0]?.key || "";
  if (!valid(L.audio, sel.audio)) sel.audio = (L.audio.find(a => a.extra.itag === 140 && a.track.isDefault) || L.audio.find(a => a.track.isDefault) || L.audio[0])?.key || "";
  if (!valid(L.video, sel.mergeVideo)) sel.mergeVideo = L.video[0]?.key || "";
  for (const key of [...sel.mergeAudios]) if (!valid(L.mergeAudios, key)) sel.mergeAudios.delete(key);
  if (!sel.mergeAudios.size) {
    const preferred = L.mergeAudios.find(a => a.extra.itag === 140 && a.track.isDefault) || L.mergeAudios.find(a => a.track.isDefault) || L.mergeAudios[0];
    if (preferred) sel.mergeAudios.add(preferred.key);
  }
  for (const key of [...sel.mergeSubs]) if (!L.subOptions.some(o => o.key === key)) sel.mergeSubs.delete(key);
  if (!L.subOptions.some(o => o.key === sel.sub)) sel.sub = L.subOptions[0]?.key || "";
  if (!valid(L.thumbs, sel.thumb)) sel.thumb = L.thumbs[0]?.key || "";
  if (!L.thumbs.some(t => t.key === sel.mergeThumb && t.container === "jpg")) sel.mergeThumb = "";
  for (const row of ["muxed", "video", "audio"]) {
    const entry = L[row === "muxed" ? "muxed" : row].find(item => item.key === sel[row]);
    const sources = entry?.sources || [];
    if (!sources.some(s => s.id === sel.source[row])) sel.source[row] = sources.find(s => s.url)?.id || sources[0]?.id || "";
  }
  return L;
}

export function sortFor(mode, entries) {
  const arr = entries.slice();
  if (mode === "size") arr.sort((a, b) => (b.bytes || 0) - (a.bytes || 0));
  else if (mode === "bitrate") arr.sort((a, b) => (b.quality.bitrate || 0) - (a.quality.bitrate || 0));
  else if (mode === "itag") arr.sort((a, b) => (a.extra.itag || 0) - (b.extra.itag || 0));
  else arr.sort((a, b) => (b.quality.height || 0) - (a.quality.height || 0) || (b.quality.bitrate || 0) - (a.quality.bitrate || 0));
  return arr;
}