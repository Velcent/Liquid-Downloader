import { PROTOCOL } from "../core/protocol.js";
import { onEvent, sendEventToTab } from "../core/bus.js";

const byTab = new Map(); // tabId → { pageUrl, frames: Map(frameId → result) }
const mergeTimers = new Map();

function mergeTab(record) {
  const frames = [...record.frames.values()];
  const main = record.frames.get(0) || frames[0];
  const entries = new Map();
  for (const frameResult of frames) {
    for (const entry of frameResult.entries || []) entries.set(entry.key, entry);
  }
  return {
    site: main?.site || "generic",
    pageUrl: record.pageUrl,
    title: main?.title || "",
    author: main?.author || "",
    durationS: main?.durationS || null,
    isLive: frames.some(frameResult => frameResult.isLive),
    entries: [...entries.values()],
    embeds: frames.flatMap(frameResult => frameResult.embeds || []),
    flags: {
      mse: frames.some(frameResult => frameResult.flags?.mse),
      drm: frames.some(frameResult => frameResult.flags?.drm)
    },
    extra: main?.extra || {},
    ts: Date.now()
  };
}

function scheduleMerge(tabId) {
  if (mergeTimers.has(tabId)) return;
  mergeTimers.set(tabId, setTimeout(() => {
    mergeTimers.delete(tabId);
    const record = byTab.get(tabId);
    if (record) sendEventToTab(tabId, PROTOCOL.state.MEDIA, { result: mergeTab(record) });
  }, 300));
}

export function initMediaHub() {
  onEvent(PROTOCOL.state.MEDIA, (message, sender) => {
    const tabId = sender.tab?.id;
    if (tabId == null || !message.result) return;
    const result = message.result;
    const frameId = sender.frameId || 0;
    let record = byTab.get(tabId);
    if (!record || (frameId === 0 && record.pageUrl !== result.pageUrl)) {
      record = { pageUrl: result.pageUrl, frames: new Map() };
      byTab.set(tabId, record);
    }
    record.frames.set(frameId, result);
    scheduleMerge(tabId);
  });
  chrome.tabs.onRemoved.addListener(tabId => {
    byTab.delete(tabId);
    clearTimeout(mergeTimers.get(tabId));
    mergeTimers.delete(tabId);
  });
}