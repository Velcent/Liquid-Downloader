import { createEntry, createSource, ENTRY_KIND, SOURCE_PROTOCOL } from "../../types.js";

/** Dulu thumbEntries() hardcoded di panel.js. `available:null` = belum diprobe (UI/engine probe via TEST_URL). */
const VARIANTS = [
  { name: "maxresdefault", ext: "jpg",  width: 1280, height: 720 },
  { name: "sddefault",     ext: "jpg",  width: 640,  height: 480 },
  { name: "hqdefault",     ext: "jpg",  width: 480,  height: 360 },
  { name: "mqdefault",     ext: "jpg",  width: 320,  height: 180 },
  { name: "default",       ext: "jpg",  width: 120,  height: 90 },
  { name: "maxresdefault", ext: "webp", width: 1280, height: 720 },
  { name: "hqdefault",     ext: "webp", width: 480,  height: 360 }
];

export function thumbnailEntries(videoId) {
  return VARIANTS.map(variant => {
    const url = variant.ext === "webp"
      ? `https://i.ytimg.com/vi_webp/${videoId}/${variant.name}.webp`
      : `https://i.ytimg.com/vi/${videoId}/${variant.name}.jpg`;
    return createEntry({
      key: `yt:${videoId}:thumb:${variant.name}:${variant.ext}`,
      site: "youtube", kind: ENTRY_KIND.IMAGE, protocol: SOURCE_PROTOCOL.HTTP,
      container: variant.ext, mime: variant.ext === "webp" ? "image/webp" : "image/jpeg",
      url, sources: [createSource({ id: "ytimg", url, label: "ytimg" })],
      quality: { label: `${variant.height}p ${variant.ext.toUpperCase()}`, width: variant.width, height: variant.height },
      extra: { videoId, thumbName: variant.name, available: null }
    });
  });
}