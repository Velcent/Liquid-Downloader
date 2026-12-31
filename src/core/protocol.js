/** Kanal & tipe pesan tunggal. Bus (Bagian 2) memakai konstanta ini. */
export const PROTOCOL = {
  channel: {
    page: "liquid:page",        // window.postMessage  (page-hook ↔ content)
    runtime: "liquid:runtime"   // chrome.runtime      (content/popup ↔ background)
  },

  /** page-hook → content */
  page: {
    MEDIA_FOUND: "media-found",     // payload: ExtractResult (media/types.js, Bagian 3)
    URL_RESOLVED: "url-resolved",   // payload: { requestId, url, error? }
    URL_TESTED: "url-tested"        // payload: { requestId, ok, status }
  },

  /** content → page-hook */
  pageRequest: {
    EXTRACT: "extract",
    RESOLVE_URL: "resolve-url",
    TEST_URL: "test-url"
  },

  /** background → content/popup (broadcast) */
  state: {
    SNAPSHOT: "state",
    NEED_URL: "need-url",
    MEDIA: "media"
  },

  /** UI/content → background (command, request/response) */
  cmd: {
    LIST: "list",
    ADD: "add",
    ADD_BUNDLE: "add-bundle",       // dulu "add-merge"
    PAUSE: "pause",
    RESUME: "resume",
    REMOVE: "remove",
    CLEAR: "clear",
    OPEN: "open",
    SHOW: "show",
    SETTINGS: "settings",
    URL_REPLY: "url-reply"          // dulu cmd "url"
  },

  /** background ↔ offscreen (MessageChannel) */
  offscreen: {
    BLOB_CREATE: "blob:create",         // dulu "make-url"
    BLOB_REVOKE: "blob:revoke",         // dulu "revoke"
    MUX_RUN: "mux:run",                 // dulu "merge"
    MUX_PROGRESS: "mux:progress",       // dulu "merge-progress"
    PARSE_MPD: "parse:mpd",             // engine SW tidak punya DOMParser
    IDLE: "offscreen:idle",             // event: offscreen → SW (minta ditutup)
    IDLE_CHECK: "offscreen:idle-check"  // request: SW → offscreen (konfirmasi sebelum tutup)
  }
};