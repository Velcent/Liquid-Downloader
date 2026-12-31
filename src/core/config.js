export const APP = { name: "Liquid Downloader", slug: "liquid" };

export const STORAGE_KEYS = {
  settings: "liquid.settings",
  legacySettings: "ytafSettings",   // dimigrasi sekali oleh settings.js (Bagian 2)
  legacyLangCache: "yt-af-lang"
};

export const DB = {
  name: "liquid-downloader",
  legacyName: "ytaf-dl",            // dimigrasi sekali oleh kv-store.js (Bagian 2)
  version: 1,
  store: "kv"
};

export const LIMITS = {
  segmentSize: 4 * 1024 * 1024,        // dulu SEG
  maxSegmentFails: 6,                  // dulu MAXFAIL
  retryBackoffMs: 500,                 // dulu BACKOFF
  stallMs: 20000,                      // dulu STALL_MS
  broadcastMs: 400,                    // dulu BROADCAST_MS
  mergeMemoryBytes: 1.5 * 1024 ** 3,   // dulu LIMIT di merge.js
  mergeTimeoutMs: 30 * 60 * 1000,
  urlRefreshCooldownMs: 10000,
  playerCacheMs: 120000,
  mediaUrlTtlMs: 600000
};

export const DEFAULT_SETTINGS = {
  enabled: true,
  theme: "dark",
  lang: null,                  // null = auto-detect
  connectionsPerItem: 8,       // dulu maxConn
  parallelItems: 3,            // dulu maxPar
  panelSize: "m",
  panelPos: "tr"
};