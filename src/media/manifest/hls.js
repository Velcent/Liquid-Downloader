/** Atribut HLS: key=value, value bisa dikutip dan mengandung koma (CODECS="avc1…,mp4a…"). */
export function parseAttrList(text) {
  const out = {};
  const pattern = /([A-Z0-9-]+)=("[^"]*"|[^,]*)/g;
  let match;
  while ((match = pattern.exec(text))) out[match[1]] = match[2].replace(/^"|"$/g, "");
  return out;
}

const parseByteRange = (raw, fallbackOffset = 0) => {
  const [length, offset] = String(raw).split("@").map(Number);
  return { offset: Number.isFinite(offset) ? offset : fallbackOffset, length };
};

function nextUri(lines, from) {
  for (let i = from; i < lines.length; i++) {
    const line = lines[i];
    if (line && !line.startsWith("#")) return line;
  }
  return null;
}

/** parseM3u8(text, url) → master: {isMaster:true, variants, renditions} | media: {isMaster:false, …} */
export function parseM3u8(text, manifestUrl) {
  const lines = String(text).split(/\r?\n/).map(line => line.trim());
  if (!lines.some(line => line.startsWith("#EXTM3U"))) throw new Error("M3U8 tidak valid");
  const resolve = ref => { try { return new URL(ref, manifestUrl).toString(); } catch { return ref; } };

  if (lines.some(line => line.startsWith("#EXT-X-STREAM-INF"))) {
    const variants = [], renditions = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.startsWith("#EXT-X-STREAM-INF")) {
        const attrs = parseAttrList(line.slice(line.indexOf(":") + 1));
        const uri = nextUri(lines, i + 1);
        if (!uri) continue;
        const [width, height] = (attrs.RESOLUTION || "").split("x").map(Number);
        variants.push({
          id: "v" + variants.length, url: resolve(uri),
          bandwidth: parseInt(attrs["AVERAGE-BANDWIDTH"] || attrs.BANDWIDTH, 10) || null,
          width: width || null, height: height || null,
          fps: parseFloat(attrs["FRAME-RATE"]) || null,
          codecs: attrs.CODECS || "", audioGroup: attrs.AUDIO || "",
          subtitleGroup: attrs.SUBTITLES || "", name: attrs.NAME || ""
        });
      } else if (line.startsWith("#EXT-X-MEDIA:")) {
        const attrs = parseAttrList(line.slice(line.indexOf(":") + 1));
        renditions.push({
          type: (attrs.TYPE || "").toLowerCase(), groupId: attrs["GROUP-ID"] || "",
          name: attrs.NAME || "", lang: attrs.LANGUAGE || "",
          default: attrs.DEFAULT === "YES", forced: attrs.FORCED === "YES",
          channels: attrs.CHANNELS || "", url: attrs.URI ? resolve(attrs.URI) : null
        });
      }
    }
    return { type: "hls", isMaster: true, variants, renditions };
  }

  let targetDurationS = null, mediaSequence = 0, ended = false;
  let encryption = null, drm = false, init = null;
  let pendingDuration = 0, pendingRange = null, lastRangeEnd = -1, discontinuity = false;
  let totalDurationS = 0;
  const segments = [];

  for (const line of lines) {
    if (line.startsWith("#EXT-X-TARGETDURATION")) targetDurationS = parseFloat(line.split(":")[1]) || null;
    else if (line.startsWith("#EXT-X-MEDIA-SEQUENCE")) mediaSequence = parseInt(line.split(":")[1], 10) || 0;
    else if (line === "#EXT-X-ENDLIST") ended = true;
    else if (line.startsWith("#EXT-X-KEY:") || line.startsWith("#EXT-X-SESSION-KEY:")) {
      const attrs = parseAttrList(line.slice(line.indexOf(":") + 1));
      const method = attrs.METHOD || "NONE";
      if (method === "NONE") { encryption = null; continue; }
      encryption = { method, url: attrs.URI ? resolve(attrs.URI) : null, iv: attrs.IV || null, keyFormat: attrs.KEYFORMAT || "identity" };
      // AES-128 dengan key jelas = bisa didekripsi engine; SAMPLE-AES/Widevine = DRM
      if (method !== "AES-128" || /widevine|playready|fairplay|skd/i.test(encryption.keyFormat)) drm = true;
    }
    else if (line.startsWith("#EXT-X-MAP:")) {
      const attrs = parseAttrList(line.slice(line.indexOf(":") + 1));
      if (attrs.URI) init = { url: resolve(attrs.URI), byteRange: attrs.BYTERANGE ? parseByteRange(attrs.BYTERANGE) : null };
    }
    else if (line === "#EXT-X-DISCONTINUITY") discontinuity = true;
    else if (line.startsWith("#EXTINF")) pendingDuration = parseFloat(line.slice(8)) || 0;
    else if (line.startsWith("#EXT-X-BYTERANGE")) {
      const [length, offset] = line.split(":")[1].split("@").map(Number);
      const start = Number.isFinite(offset) ? offset : lastRangeEnd + 1;
      pendingRange = { offset: start, length };
      lastRangeEnd = start + length - 1;
    }
    else if (line && !line.startsWith("#")) {
      segments.push({
        url: resolve(line), durationS: pendingDuration, byteRange: pendingRange,
        sequence: mediaSequence + segments.length, discontinuity
      });
      totalDurationS += pendingDuration;
      pendingDuration = 0; pendingRange = null; discontinuity = false;
    }
  }
  return {
    type: "hls", isMaster: false, isLive: !ended, ended,
    targetDurationS, mediaSequence, encryption, drm, init, segments, totalDurationS
  };
}