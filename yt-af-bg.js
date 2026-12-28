// yt-af-bg.js — SW (Chrome) / event page (Firefox): relay UI <-> engine, simpan file, badge.
const UI = new Set();
const DLMAP = new Map();
const hasOffscreen = typeof chrome.offscreen !== "undefined";
let creating = null;

async function ensureEngine() {
  if (!hasOffscreen) return; // Firefox: engine sudah hidup di event page ini
  if (creating) return creating;
  creating = (async () => {
    try {
      if (chrome.offscreen.hasDocument && await chrome.offscreen.hasDocument()) return;
      await chrome.offscreen.createDocument({
        url: "yt-af-offscreen.html", reasons: ["BLOBS"],
        justification: "Mengunduh & merakit file video multi-koneksi di latar belakang."
      });
    } catch (e) { /* sudah ada */ }
  })();
  try { await creating; } finally { creating = null; }
}
const toEngine = m => { try { chrome.runtime.sendMessage(Object.assign({ to: "engine" }, m), () => void chrome.runtime.lastError); } catch (e) {} };
const toUI = m => { for (const p of UI) { try { p.postMessage(m); } catch (e) {} } };

function badge(st) {
  const n = st.items.filter(i => i.state === "downloading" || i.state === "queued" || i.state === "paused").length;
  chrome.action.setBadgeText({ text: n ? String(n) : "" });
  chrome.action.setBadgeBackgroundColor({ color: "#8f6128" });
  if (chrome.action.setBadgeTextColor) chrome.action.setBadgeTextColor({ color: "#ffffff" });
}
function focusPanel() {
  for (const p of UI) if (p.sender && p.sender.tab) {
    chrome.tabs.update(p.sender.tab.id, { active: true });
    chrome.windows.update(p.sender.tab.windowId, { focused: true });
    try { p.postMessage({ type: "open-panel" }); } catch (e) {}
    return;
  }
  chrome.tabs.create({ url: "https://www.youtube.com/" });
}

chrome.runtime.onConnect.addListener(port => {
  if (port.name !== "ytaf-ui") return;
  UI.add(port);
  port.onDisconnect.addListener(() => UI.delete(port));
  port.onMessage.addListener(async m => {
    if (!m) return;
    if (m.cmd === "hello") { port.__vid = m.vid || ""; return; }
    if (m.cmd === "focus-panel") return focusPanel();
    await ensureEngine();
    toEngine(m); // add/pause/resume/remove/clear/setconn/setpar/theme/state/resolved
  });
  ensureEngine().then(() => toEngine({ cmd: "state" }));
});

chrome.runtime.onMessage.addListener(m => {
  if (!m || m.to !== "sw") return;
  if (m.type === "state") { badge(m.state); toUI({ type: "state", state: m.state }); return; }
  if (m.type === "save") {
    chrome.downloads.download({ url: m.url, filename: m.name, conflictAction: "uniquify", saveAs: false }, id => {
      const ok = !chrome.runtime.lastError && id !== undefined;
      if (ok) DLMAP.set(id, m.id);
      toEngine({ type: "save-result", id: m.id, ok, downloadId: id });
    });
    return;
  }
  if (m.type === "resolve") { // engine minta URL segar ke tab video yang cocok
    for (const p of UI) if (p.sender && p.sender.tab && p.__vid === m.vid) {
      try { p.postMessage({ type: "resolve", reqId: m.reqId, f: m.f }); return; } catch (e) {}
    }
    toEngine({ type: "resolved", reqId: m.reqId, url: null });
    return;
  }
});

chrome.downloads.onChanged.addListener(d => {
  if (!d.state || !DLMAP.has(d.id)) return;
  if (d.state.current === "complete" || d.state.current === "interrupted") {
    toEngine({ type: "revoke", id: DLMAP.get(d.id) });
    DLMAP.delete(d.id);
  }
});
chrome.runtime.onInstalled.addListener(ensureEngine);
chrome.runtime.onStartup.addListener(ensureEngine);
ensureEngine();