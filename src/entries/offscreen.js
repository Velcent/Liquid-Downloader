import { PROTOCOL } from "../core/protocol.js";
import { onOffscreenRequest } from "../core/bus.js";
import { createBlobUrl, revokeBlobUrl, blobCount } from "../merge/blob-store.js";
import { muxBundle } from "../merge/muxer.js";
import { parseMpd } from "../media/manifest/dash.js";

let busy = 0, idleTimer = 0;
function poke() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => { if (!blobCount() && !busy) window.close(); }, 60000);
}

onOffscreenRequest(async (type, payload) => {
  poke();
  if (type === PROTOCOL.offscreen.BLOB_CREATE) return { url: createBlobUrl(payload.blob) };
  if (type === PROTOCOL.offscreen.BLOB_REVOKE) { revokeBlobUrl(payload.url); return { ok: true }; }
  if (type === PROTOCOL.offscreen.PARSE_MPD) return parseMpd(payload.text, payload.url);
  if (type === PROTOCOL.offscreen.MUX_RUN) {
    busy++;
    try { return await muxBundle(payload); } finally { busy--; poke(); }
  }
  return { ok: false, error: "Tipe tidak dikenal: " + type };
});
poke();