import { kvGet, kvPut, kvDelete, kvKeys, kvDeleteByPrefix, migrateLegacyKv } from "../core/kv-store.js";
import { createId } from "../core/utils/id.js";

const tasks = [];
let notify = () => {};
let hydrated = false;
let hydrating = null;

export function setNotifier(fn) { notify = fn; }
export const allTasks = () => tasks;
export const rootTasks = () => tasks.filter(task => !task.bundleId);
export const findTask = id => tasks.find(task => task.id === id);
export const childrenOf = bundle => tasks.filter(task => task.bundleId === bundle.id);

export const chunkKey = (taskId, index) => `chunk:${taskId}:${index}`;

export function createTask(partial = {}) {
  return {
    id: partial.id || createId("task"),
    key: partial.key || createId("key"),
    name: partial.name || "file",
    mime: partial.mime || "application/octet-stream",
    container: partial.container || "",
    kind: partial.kind || "file",              // file | stream | subtitle | image | bundle
    site: partial.site || "generic",
    pageUrl: partial.pageUrl || "",
    entryKey: partial.entryKey || "",
    sourceId: partial.sourceId || "",
    formatId: partial.formatId ?? null,
    resolveExtra: partial.resolveExtra || null,
    url: partial.url || null,
    urlUpdatedAt: partial.urlUpdatedAt || 0,
    total: partial.total ?? null,
    contentLength: partial.contentLength ?? null,
    validator: partial.validator || null,
    single: !!partial.single,
    segments: [],
    stream: partial.stream || null,
    streamInit: !!partial.streamInit,
    streamEnded: !!partial.streamEnded,
    remux: !!partial.remux,
    streamEncryption: partial.streamEncryption || null,
    state: "queued",
    received: 0,
    error: partial.error || "",
    addedAt: partial.addedAt || Date.now(),
    downloadId: partial.downloadId ?? null,
    bundleId: partial.bundleId || null,
    partRole: partial.partRole || "",
    partInfo: partial.partInfo || null,
    phase: partial.phase || "",
    mergeMessage: partial.mergeMessage || "",
    meta: partial.meta || "",
    durationS: partial.durationS || 0,
    subtitles: partial.subtitles || null,
    subtitleRequest: partial.subtitleRequest || null,
    // runtime (tidak dipersist)
    blobUrl: null, workers: 0, busy: new Set(), controllers: new Set(),
    speed: 0, lastReceived: 0, lastTs: 0, lastRefresh: 0, merging: false
  };
}

export function plain(task) {
  const { blobUrl, workers, busy, controllers, speed, lastReceived, lastTs, lastRefresh, merging, _aesKey, ...rest } = task;
  return {
    ...rest,
    segments: task.segments.map(seg => ({
      start: seg.start, end: seg.end, done: seg.done,
      partial: seg.done ? 0 : (seg.partial || 0),
      url: seg.url, byteRange: seg.byteRange, sequence: seg.sequence,
      durationS: seg.durationS, kind: seg.kind, bytes: seg.bytes || 0,
      liveNumber: seg.liveNumber ?? null,
    }))
  };
}

export async function persist(task) {
  if (task.state === "removed") return;
  await kvPut("task:" + task.id, plain(task));
}

export function touch(task) { persist(task).catch(() => {}); notify(); }
export function addTask(task) { tasks.push(task); touch(task); return task; }
export function detachTask(task) { const i = tasks.indexOf(task); if (i >= 0) tasks.splice(i, 1); }

export const doneReceived = task => task.segments.reduce((sum, seg) =>
  sum + (seg.done ? (seg.end < 0 ? (task.total || seg.bytes || 0) : seg.end - seg.start + 1) : 0), 0);
export const liveReceived = task => task.segments.reduce((sum, seg) =>
  sum + (seg.done ? (seg.end < 0 ? (task.total || seg.bytes || 0) : seg.end - seg.start + 1) : (seg.partial || 0)), 0);

export function abortControllers(task) {
  for (const controller of task.controllers) { try { controller.abort(); } catch {} }
}

export function pauseTask(task) { task.state = "paused"; task.speed = 0; abortControllers(task); touch(task); }
export function waitTask(task, message) { task.state = "waiting"; task.error = message; task.speed = 0; touch(task); }
export function failTask(task, message) {
  if (task.state === "done" || task.state === "removed") return;
  task.state = "error"; task.error = message; task.speed = 0;
  abortControllers(task); touch(task);
}

export async function deleteTaskData(task) {
  await kvDelete("task:" + task.id);
  await kvDeleteByPrefix(`chunk:${task.id}:`);
}

/* ---------- hydrate + migrasi item v3 ("item:*" → "task:*") ---------- */

const LEGACY_KIND = { "": "file", merge: "bundle", sub: "subtitle", thumb: "image" };

function fromLegacy(record) {
  const videoId = record.vid || "";
  const trackId = record.trackId || "";
  return {
    id: record.id, key: record.key, name: record.name, mime: record.mime,
    kind: LEGACY_KIND[record.kind] ?? record.kind ?? "file",
    site: videoId ? "youtube" : "generic",
    entryKey: videoId ? `yt:${videoId}:${record.itag}:${trackId}` : "",
    sourceId: record.client || "", formatId: record.itag ?? null,
    resolveExtra: videoId ? { videoId, itag: record.itag, trackId } : null,
    url: record.url, urlUpdatedAt: record.urlT || 0,
    total: record.total ?? null, contentLength: record.clen ?? null,
    validator: record.validator || null, single: !!record.single,
    segments: (record.segs || []).map(seg => ({
      start: seg.s, end: seg.e, done: !!seg.done, partial: seg.done ? 0 : (seg.part || 0),
      fails: 0, error: ""
    })),
    state: record.state, received: record.got || 0, error: record.err || "",
    addedAt: record.addedT || Date.now(), downloadId: record.downloadId ?? null,
    bundleId: record.mergeId || null, partRole: record.partRole || "", partInfo: record.partInfo || null,
    phase: record.phase || "", mergeMessage: record.mergeMsg || "", meta: record.meta || "",
    durationS: record.durationS || 0, subtitles: record.subs || null, subtitleRequest: record.subReq || null
  };
}

function rehydrate(record) {
  const task = createTask(record);
  task.state = record.state === "saving" ? "downloading" : record.state;
  task.segments = (record.segments || []).map(seg => ({
    start: seg.start, end: seg.end, done: !!seg.done, partial: seg.done ? 0 : (seg.partial || 0),
    url: seg.url, byteRange: seg.byteRange || null, sequence: seg.sequence ?? null,
    durationS: seg.durationS || 0, kind: seg.kind || "media", bytes: seg.bytes || 0,
    liveNumber: seg.liveNumber ?? null,
    fails: 0, error: ""
  }));
  task.received = task.kind === "stream"
    ? task.segments.reduce((sum, seg) => sum + (seg.done ? seg.bytes || 0 : seg.partial || 0), 0)
    : liveReceived(task);
  return task;
}

export function hydrate() {
  if (hydrated) return Promise.resolve();
  hydrating ||= (async () => {
    await migrateLegacyKv();
    const keys = await kvKeys();
    for (const key of keys) {
      if (typeof key !== "string") continue;
      if (key.startsWith("chunk:undefined:")) { await kvDelete(key); continue; }
      if (key.startsWith("task:")) {
        const record = await kvGet(key);
        if (!record?.id) { await kvDelete(key); continue; }
        tasks.push(rehydrate(record));
      } else if (key.startsWith("item:")) {
        const record = await kvGet(key);
        await kvDelete(key);
        if (!record?.id) continue;
        const task = rehydrate(fromLegacy(record));
        tasks.push(task);
        await persist(task);
      }
    }
    const ids = new Set(tasks.map(task => task.id));
    for (const key of keys) {
      if (typeof key === "string" && key.startsWith("chunk:") && !ids.has(key.split(":")[1])) await kvDelete(key);
    }
    hydrated = true;
  })();
  return hydrating;
}