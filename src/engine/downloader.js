import { LIMITS } from "../core/config.js";
import { getSettings } from "../core/settings.js";
import { kvGet, kvPut } from "../core/kv-store.js";
import { sleep } from "../core/utils/async.js";
import { stripQueryParams } from "../core/utils/url.js";
import {
  chunkKey, touch, liveReceived, doneReceived, failTask, waitTask
} from "./task-store.js";
import { pump, completeTask, restartTask } from "./queue.js";
import { refreshTaskUrl } from "./url-refresher.js";

const PARTIAL_FLUSH_BYTES = 1024 * 1024;
const connectionsPerItem = () => getSettings().connectionsPerItem;

function concatBuffers(chunks, total) {
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { out.set(chunk, offset); offset += chunk.byteLength; }
  return out.buffer;
}

function planSegments(task) {
  task.segments = [];
  for (let start = 0; start < task.total; start += LIMITS.segmentSize) {
    task.segments.push({ start, end: Math.min(task.total, start + LIMITS.segmentSize) - 1, done: false, partial: 0, fails: 0, error: "" });
  }
}

async function probe(task) {
  const controller = new AbortController();
  task.controllers.add(controller);
  try {
    const response = await fetch(stripQueryParams(task.url, ["range"]), {
      headers: { Range: "bytes=0-0" }, credentials: "omit", signal: controller.signal
    });
    if (response.status === 403 || response.status === 410) {
      const refreshed = await refreshTaskUrl(task);
      if (refreshed) return probe(task);
      throw new Error("HTTP " + response.status);
    }
    if (!response.ok && response.status !== 206) throw new Error("HTTP " + response.status);
    const contentRange = response.headers.get("content-range");
    let total = contentRange?.includes("/") ? parseInt(contentRange.split("/")[1], 10) || null : null;
    task.validator = response.headers.get("etag") || response.headers.get("last-modified") || null;
    try { response.body?.cancel(); } catch {}
    if (!total || total <= 1) total = task.contentLength || null;
    if (response.status === 206 && total && total > 1) {
      task.total = total; task.single = false; planSegments(task);
    } else {
      task.single = true; task.total = total || task.contentLength || null;
      task.segments = [{ start: 0, end: -1, done: false, partial: 0, fails: 0, error: "" }];
    }
    task.received = doneReceived(task);
    touch(task);
  } finally { task.controllers.delete(controller); }
}

export async function startHttpDownload(task) {
  if (task.state !== "downloading") return;
  try {
    if (!task.segments.length) await probe(task);
  } catch (error) {
    failTask(task, String(error?.message || error));
    return;
  }
  if (task.state !== "downloading") return;
  spawnHttpWorkers(task);
}

const nextPending = task => task.segments.findIndex((seg, index) => !seg.done && !task.busy.has(index));

export function spawnHttpWorkers(task) {
  if (task.state !== "downloading" || !task.segments.length) return;
  if (task.segments.every(seg => seg.done)) { completeTask(task); return; }
  const target = Math.min(connectionsPerItem(), task.segments.filter(seg => !seg.done).length);
  while (task.workers < target) httpWorker(task);
}

async function httpWorker(task) {
  task.workers++;
  try {
    while (task.state === "downloading") {
      const index = nextPending(task);
      if (index < 0) break;
      task.busy.add(index);
      let result;
      try { result = await fetchSegment(task, index); } finally { task.busy.delete(index); }
      if (task.state !== "downloading") break;
      const seg = task.segments[index];
      if (result === "done") { if (task.workers > connectionsPerItem()) break; continue; }
      if (result === "changed") { await restartTask(task); break; }
      if (result === "wait") { waitTask(task, seg.error || "Link kedaluwarsa"); break; }
      if (result === "aborted") break;
      seg.fails++;
      if (seg.fails >= LIMITS.maxSegmentFails) { failTask(task, seg.error || "Gagal mengunduh"); break; }
      await sleep(LIMITS.retryBackoffMs * 2 ** Math.min(seg.fails - 1, 5));
      if (task.workers > connectionsPerItem()) break;
    }
  } finally {
    task.workers--;
    if (task.state === "downloading" && task.segments.length) {
      if (task.segments.every(seg => seg.done)) completeTask(task);
      else if (task.workers === 0) spawnHttpWorkers(task);
    }
  }
}

async function fetchSegment(task, index) {
  const seg = task.segments[index];
  const openEnded = seg.end < 0;
  const needed = openEnded ? 0 : seg.end - seg.start + 1;
  const chunks = [];
  let received = 0, flushed = 0;

  const flushPartial = async () => {
    if (openEnded || received === flushed) return;
    await kvPut(chunkKey(task.id, index), concatBuffers(chunks, received));
    flushed = received;
  };

  if (!openEnded) {
    const stored = await kvGet(chunkKey(task.id, index));
    if (stored && stored.byteLength === needed) {
      seg.done = true; seg.partial = 0; seg.fails = 0; seg.error = "";
      task.received = doneReceived(task); touch(task);
      return "done";
    }
    if (stored?.byteLength) { chunks.push(new Uint8Array(stored)); received = stored.byteLength; flushed = received; }
    seg.partial = received;
    task.received = liveReceived(task);
  }
  if (task.state !== "downloading") return "aborted";

  const url = stripQueryParams(task.url, ["range"]);
  const headers = openEnded ? {} : { Range: `bytes=${seg.start + received}-${seg.end}` };
  if (task.validator && !openEnded) headers["If-Range"] = task.validator;

  const controller = new AbortController();
  task.controllers.add(controller);
  let stallTimer = 0;
  const armStall = () => { clearTimeout(stallTimer); stallTimer = setTimeout(() => controller.abort(), LIMITS.stallMs); };

  try {
    const response = await fetch(url, { headers, credentials: "omit", signal: controller.signal });
    if (response.status === 403 || response.status === 410) {
      const refreshed = await refreshTaskUrl(task);
      if (refreshed) return "retry";
      seg.error = "Link kedaluwarsa";
      return "wait";
    }
    if (!response.ok && response.status !== 206) { seg.error = "HTTP " + response.status; return "retry"; }
    if (response.status === 200 && !openEnded) {
      try { response.body?.cancel(); } catch {}
      return "changed"; // server abaikan Range → ulang sebagai single stream
    }
    armStall();
    const reader = response.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      armStall();
      chunks.push(value);
      received += value.byteLength;
      seg.partial = received;
      task.received = liveReceived(task);
      if (received - flushed >= PARTIAL_FLUSH_BYTES) await flushPartial();
      if (task.state !== "downloading") {
        try { reader.cancel(); } catch {}
        await flushPartial();
        return "aborted";
      }
    }
    if (!openEnded && received !== needed) { seg.error = "Ukuran segmen tidak cocok"; return "retry"; }
    await kvPut(chunkKey(task.id, index), concatBuffers(chunks, received));
    seg.done = true; seg.partial = 0; seg.fails = 0; seg.error = ""; seg.bytes = received;
    if (openEnded && !task.total) task.total = received;
    task.received = doneReceived(task);
    touch(task);
    return "done";
  } catch (error) {
    await flushPartial().catch(() => {});
    if (task.state !== "downloading") return "aborted";
    seg.error = String(error?.message || error);
    return "retry";
  } finally {
    clearTimeout(stallTimer);
    task.controllers.delete(controller);
  }
}