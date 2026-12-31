import { PROTOCOL } from "../core/protocol.js";
import { postToPage, onPageMessage } from "../core/bus.js";
import { matchAdapters } from "../media/registry.js";
import "../media/sites/index.js";
import { setQueryParam, stripQueryParams } from "../core/utils/url.js";

if (!window.__liquidPageHook) {
  window.__liquidPageHook = true;

  const adapter = matchAdapters(location.href)[0]; // youtube di YouTube, generic di situs lain
  const ctx = {
    url: location.href,
    emit: result => postToPage(PROTOCOL.page.MEDIA_FOUND, result)
  };
  adapter.extract(ctx).catch(() => {});

  // Panel minta ekstrak ulang / client tambahan (dulu pesan "refresh"/"clients" page.js)
  onPageMessage(PROTOCOL.pageRequest.EXTRACT, payload => {
    adapter.extract(ctx, payload || {}).catch(() => {});
  });

  // Resolve URL untuk UI & engine (dulu "resolve"/"resolveVid"/"need-url" — kini satu pintu)
  onPageMessage(PROTOCOL.pageRequest.RESOLVE_URL, async ({ requestId, entryKey, sourceId, extra }) => {
    let url = null, error;
    try { url = await adapter.resolveUrl?.(entryKey, sourceId, extra); }
    catch (e) { error = String(e?.message || e); }
    postToPage(PROTOCOL.page.URL_RESOLVED, { requestId, url, error });
  });

  // Probe URL (range 0-0) — dulu pesan "test" page.js; juga untuk probe thumbnail 404
  onPageMessage(PROTOCOL.pageRequest.TEST_URL, async ({ requestId, url }) => {
    try {
      const response = await fetch(setQueryParam(stripQueryParams(url, ["range"]), "range", "0-0"));
      try { response.body?.cancel(); } catch {}
      postToPage(PROTOCOL.page.URL_TESTED, { requestId, ok: response.ok || response.status === 206, status: response.status });
    } catch {
      postToPage(PROTOCOL.page.URL_TESTED, { requestId, ok: false, status: 0 });
    }
  });
}