import { LIMITS } from "../core/config.js";
import { PROTOCOL } from "../core/protocol.js";
import { sendEventToTab } from "../core/bus.js";
import { stripQueryParams } from "../core/utils/url.js";
import { touch } from "./task-store.js";

const pending = new Map(); // taskId → resolve(url|null)

/** Dipanggil router saat cmd URL_REPLY masuk. Respons null tidak menyelesaikan — tab lain mungkin punya URL. */
export function resolvePendingUrl(taskId, url) {
  if (!url) return;
  const resolve = pending.get(taskId);
  if (resolve) { pending.delete(taskId); resolve(url); }
}

async function candidateTabs(task) {
  const patterns = [];
  if (task.site === "youtube") patterns.push("*://*.youtube.com/*");
  if (task.pageUrl) {
    try { patterns.push(new URL(task.pageUrl).origin + "/*"); } catch {}
  }
  if (!patterns.length) patterns.push("http://*/*", "https://*/*");
  return chrome.tabs.query({ url: [...new Set(patterns)] });
}

export async function refreshTaskUrl(task) {
  const now = Date.now();
  if (task.lastRefresh && now - task.lastRefresh < LIMITS.urlRefreshCooldownMs) return false;
  task.lastRefresh = now;

  const tabs = await candidateTabs(task);
  if (!tabs.length) return false;

  const url = await new Promise(resolve => {
    const timer = setTimeout(() => { pending.delete(task.id); resolve(null); }, 12000);
    pending.set(task.id, value => { clearTimeout(timer); resolve(value); });
    for (const tab of tabs) {
      sendEventToTab(tab.id, PROTOCOL.state.NEED_URL, {
        id: task.id, entryKey: task.entryKey, sourceId: task.sourceId, resolveExtra: task.resolveExtra
      });
    }
  });
  if (!url) return false;

  try {
    const response = await fetch(stripQueryParams(url, ["range"]), { headers: { Range: "bytes=0-0" }, credentials: "omit" });
    const contentRange = response.headers.get("content-range");
    const total = contentRange?.includes("/") ? parseInt(contentRange.split("/")[1], 10) || null : null;
    try { response.body?.cancel(); } catch {}
    if (task.total && total && total !== task.total) return false;
    task.url = url; task.urlUpdatedAt = Date.now();
    touch(task);
    return true;
  } catch { return false; }
}