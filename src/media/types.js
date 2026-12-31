/**
 * Kontrak data layer media. Semua adapter (youtube/generic/…) menghasilkan bentuk ini,
 * engine & UI hanya mengenal bentuk ini — tidak ada lagi field khusus situs yang bocor
 * ke layer lain (detail situs disimpan di `extra`).
 */

export const ENTRY_KIND = { VIDEO: "video", AUDIO: "audio", MUXED: "muxed", SUBTITLE: "subtitle", IMAGE: "image" };
export const SOURCE_PROTOCOL = { HTTP: "http", HLS: "hls", DASH: "dash" };

/** Dulu "variants" per client di page.js — kini sumber URL generik per entri. */
export function createSource({ id, url = null, label = "", flags = {} }) {
  return { id, url, label, flags: { cipher: false, throttled: false, ...flags } };
}

export function createEntry(partial) {
  return {
    key: partial.key,                          // kunci dedup, stabil per halaman
    site: partial.site || "generic",
    kind: partial.kind || ENTRY_KIND.VIDEO,
    protocol: partial.protocol || SOURCE_PROTOCOL.HTTP,
    container: partial.container || "mp4",
    mime: partial.mime || "",
    url: partial.url ?? null,                  // URL utama (file langsung / manifest)
    sources: partial.sources || [],            // createSource[] — alternatif URL
    quality: { label: "", width: null, height: null, fps: null, bitrate: null, ...partial.quality },
    codecs: { video: null, audio: null, ...partial.codecs },
    bytes: partial.bytes ?? null,              // perkiraan ukuran
    durationS: partial.durationS ?? null,
    track: { id: "", lang: "", label: "", isDefault: false, ...partial.track },
    drm: !!partial.drm,                        // true → tidak bisa diunduh (Widevine dkk)
    stream: partial.stream || null,            // StreamPlan (hls/dash) — dikonsumsi engine
    extra: partial.extra || {}                 // data mentah khusus situs (itag, client, dll)
  };
}

/**
 * StreamPlan — rencana unduhan streaming untuk engine/stream-recorder (Bagian 5):
 * { type:"hls",  manifestUrl, isLive, media: ParsedMediaPlaylist|null }
 * { type:"dash", manifestUrl, isLive, periods:[{ initUrl, segments:[{url,byteRange?,durationS?}] }], live? }
 * Segmen: { url, durationS?, byteRange?:{offset,length}, sequence?, discontinuity? }
 */

/**
 * ExtractResult — payload PROTOCOL.page.MEDIA_FOUND (page-hook → content):
 * { site, pageUrl, title, author?, durationS?, isLive?,
 *   entries: MediaEntry[], embeds: [{url,host}],
 *   flags: { mse:boolean, drm:boolean }, ts }
 */