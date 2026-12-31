import { PROTOCOL } from "../core/protocol.js";
import { onPageMessage, postToPage, requestPage, sendEvent, sendCommand, onEvent } from "../core/bus.js";
import { mountPanel } from "../ui/panel/index.js";

const isTopFrame = window.top === window;
const emit = (name, detail) => window.dispatchEvent(new CustomEvent(name, { detail }));
let lastMedia = null, lastState = null;

onPageMessage(PROTOCOL.page.MEDIA_FOUND, result => sendEvent(PROTOCOL.state.MEDIA, { result }));

onEvent(PROTOCOL.state.MEDIA, message => {
  if (!isTopFrame || !message.result) return;
  lastMedia = message.result;
  emit("liquid:media", lastMedia);
});
onEvent(PROTOCOL.state.SNAPSHOT, message => {
  lastState = message;
  if (isTopFrame) emit("liquid:state", message);
});
onEvent(PROTOCOL.state.NEED_URL, async message => {
  const reply = await requestPage(
    PROTOCOL.pageRequest.RESOLVE_URL, PROTOCOL.page.URL_RESOLVED,
    { entryKey: message.entryKey, sourceId: message.sourceId, extra: message.resolveExtra }, 10000
  ).catch(() => null);
  sendCommand(PROTOCOL.cmd.URL_REPLY, { id: message.id, url: reply?.url || null });
});

window.addEventListener("liquid:panel-ready", () => {
  if (lastMedia) emit("liquid:media", lastMedia);
  if (lastState) emit("liquid:state", lastState);
});
window.addEventListener("liquid:extract", event => postToPage(PROTOCOL.pageRequest.EXTRACT, event.detail || {}));
window.addEventListener("liquid:resolve", async event => {
  const detail = event.detail || {};
  const reply = await requestPage(PROTOCOL.pageRequest.RESOLVE_URL, PROTOCOL.page.URL_RESOLVED, detail, 15000).catch(() => null);
  emit("liquid:resolved", { ...detail, url: reply?.url || null, error: reply?.error || null });
});
window.addEventListener("liquid:test", async event => {
  const detail = event.detail || {};
  const reply = await requestPage(PROTOCOL.pageRequest.TEST_URL, PROTOCOL.page.URL_TESTED, detail, 10000).catch(() => null);
  emit("liquid:tested", { ...detail, ok: !!reply?.ok, status: reply?.status || 0 });
});

mountPanel().catch(() => {});