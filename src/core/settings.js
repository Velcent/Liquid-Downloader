import { DEFAULT_SETTINGS, STORAGE_KEYS } from "./config.js";
import { clamp } from "./utils/async.js";

let cache = { ...DEFAULT_SETTINGS };
let ready = null;
const listeners = new Set();

function normalize(raw = {}) {
  const merged = { ...DEFAULT_SETTINGS, ...raw };
  return {
    ...merged,
    enabled: merged.enabled !== false,
    connectionsPerItem: clamp(Number(merged.connectionsPerItem) || DEFAULT_SETTINGS.connectionsPerItem, 1, 8),
    parallelItems: clamp(Number(merged.parallelItems) || DEFAULT_SETTINGS.parallelItems, 1, 8)
  };
}

/** Pemetaan key v3 → v4. undefined dibuang agar tidak menimpa default. */
function fromLegacy(legacy = {}) {
  const mapped = {
    enabled: legacy.enabled,
    theme: legacy.theme,
    lang: legacy.lang ?? undefined,
    connectionsPerItem: legacy.maxConn,   // dulu maxConn
    parallelItems: legacy.maxPar,         // dulu maxPar
    panelSize: legacy.panelSize,
    panelPos: legacy.panelPos
  };
  return Object.fromEntries(Object.entries(mapped).filter(([, value]) => value !== undefined));
}

/** Panggil sekali per context (background / popup / content). Idempoten. */
export function initSettings() {
  ready ||= (async () => {
    const stored = await chrome.storage.local.get([STORAGE_KEYS.settings, STORAGE_KEYS.legacySettings]);
    let raw = stored[STORAGE_KEYS.settings];

    if (!raw && stored[STORAGE_KEYS.legacySettings]) {
      raw = normalize(fromLegacy(stored[STORAGE_KEYS.legacySettings]));
      await chrome.storage.local.set({ [STORAGE_KEYS.settings]: raw });
      await chrome.storage.local.remove(STORAGE_KEYS.legacySettings);
    }
    cache = normalize(raw || {});

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local" || !changes[STORAGE_KEYS.settings]) return;
      cache = normalize(changes[STORAGE_KEYS.settings].newValue || {});
      for (const listener of listeners) listener(cache);
    });
    return cache;
  })();
  return ready;
}

/** Snapshot sinkron — valid setelah initSettings() selesai. */
export const getSettings = () => cache;

export async function saveSettings(patch) {
  await initSettings();
  const next = normalize({ ...cache, ...patch });
  await chrome.storage.local.set({ [STORAGE_KEYS.settings]: next });
  return next; // cache & listeners ter-update lewat onChanged
}

export function watchSettings(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}