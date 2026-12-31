import { PROTOCOL } from "./protocol.js";
import { createId } from "./utils/id.js";
import { withTimeout, sleep } from "./utils/async.js";

/* ================= Kanal halaman: page-hook ↔ content (satu frame) ================= */

export function postToPage(type, payload = null) {
  window.postMessage({ channel: PROTOCOL.channel.page, type, payload }, "*");
}

/** Mengembalikan fungsi unsubscribe. */
export function onPageMessage(type, handler) {
  const listener = event => {
    if (event.source !== window) return;
    const msg = event.data;
    if (!msg || msg.channel !== PROTOCOL.channel.page || msg.type !== type) return;
    handler(msg.payload, event);
  };
  window.addEventListener("message", listener);
  return () => window.removeEventListener("message", listener);
}

/** Request/response berkorelasi requestId (dulu pola waiters Map manual di panel.js). */
export async function requestPage(requestType, responseType, payload = {}, timeoutMs = 15000) {
  const requestId = createId("req");
  let unsubscribe;
  const reply = new Promise(resolve => {
    unsubscribe = onPageMessage(responseType, data => {
      if (data?.requestId === requestId) resolve(data);
    });
  });
  postToPage(requestType, { ...payload, requestId });
  try { return await withTimeout(reply, timeoutMs, requestType); }
  finally { unsubscribe(); }
}

/* ================= Kanal runtime: command (request/response) ================= */

/** UI/content → background. Dulu cmd() di popup.js & sendCmd() di panel.js. */
export function sendCommand(cmd, payload = {}) {
  return chrome.runtime.sendMessage({
    channel: PROTOCOL.channel.runtime, kind: "cmd", cmd, ...payload
  }).catch(() => null);
}

/** Background: satu router untuk semua command. Handler async boleh melempar error. */
export function onCommand(handler) {
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || msg.channel !== PROTOCOL.channel.runtime || msg.kind !== "cmd") return;
    Promise.resolve(handler(msg.cmd, msg, sender))
      .then(result => sendResponse(result ?? { ok: true }))
      .catch(error => sendResponse({ ok: false, error: String(error?.message || error) }));
    return true; // respons async
  });
}

/* ================= Kanal runtime: event (fire-and-forget) ================= */

export function sendEvent(type, payload = {}) {
  return chrome.runtime.sendMessage({
    channel: PROTOCOL.channel.runtime, kind: "event", type, ...payload
  }).catch(() => {}); // tidak ada penerima = wajar
}

export function onEvent(type, handler) {
  const listener = (msg, sender) => {
    if (!msg || msg.channel !== PROTOCOL.channel.runtime || msg.kind !== "event" || msg.type !== type) return;
    handler(msg, sender);
  };
  chrome.runtime.onMessage.addListener(listener);
  return () => chrome.runtime.onMessage.removeListener(listener);
}

export function sendEventToTab(tabId, type, payload = {}) {
  return chrome.tabs.sendMessage(tabId, {
    channel: PROTOCOL.channel.runtime, kind: "event", type, ...payload
  }).catch(() => {}); // tab tanpa content script = wajar
}

/** Dulu doBroadcast() yang query tab youtube saja → kini semua tab http(s). */
export async function broadcastEvent(type, payload = {}) {
  sendEvent(type, payload); // popup & offscreen
  const tabs = await chrome.tabs.query({ url: ["http://*/*", "https://*/*"] });
  for (const tab of tabs) sendEventToTab(tab.id, type, payload);
}

/* ================= Kanal offscreen: background ↔ offscreen document ================= */

let creatingOffscreen = null;

export async function ensureOffscreen() {
  const url = chrome.runtime.getURL("offscreen.html");
  const contexts = await chrome.runtime.getContexts({
    contextTypes: ["OFFSCREEN_DOCUMENT"], documentUrls: [url]
  });
  if (contexts.length) return;
  creatingOffscreen ||= chrome.offscreen.createDocument({
    url, reasons: ["BLOBS", "WORKERS"],
    justification: "Blob URL unduhan + muxing ffmpeg.wasm"
  }).finally(() => { creatingOffscreen = null; });
  await creatingOffscreen;
}

/** Dulu offscreenCall() di bg.js. */
export async function callOffscreen(type, payload = {}, timeoutMs = 60000) {
  await ensureOffscreen();
  const url = chrome.runtime.getURL("offscreen.html");
  let client = null;
  for (let i = 0; i < 30 && !client; i++) {
    client = (await clients.matchAll({ includeUncontrolled: true })).find(c => c.url === url);
    if (!client) await sleep(100);
  }
  if (!client) throw new Error("offscreen belum siap");
  const channel = new MessageChannel();
  const reply = new Promise(resolve => { channel.port1.onmessage = e => resolve(e.data); });
  client.postMessage({ channel: PROTOCOL.channel.runtime, kind: "offscreen", type, payload }, [channel.port2]);
  return withTimeout(reply, timeoutMs, type);
}

/** Sisi offscreen: daftar handler untuk callOffscreen(). */
export function onOffscreenRequest(handler) {
  navigator.serviceWorker.addEventListener("message", async event => {
    const port = event.ports?.[0];
    const msg = event.data;
    if (!port || !msg || msg.kind !== "offscreen") return;
    try { port.postMessage(await handler(msg.type, msg.payload)); }
    catch (error) { port.postMessage({ ok: false, error: String(error?.message || error) }); }
  });
  navigator.serviceWorker.startMessages?.();
}