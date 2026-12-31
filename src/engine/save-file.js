import { PROTOCOL } from "../core/protocol.js";
import { callOffscreen } from "../core/bus.js";
import { kvGet, kvDeleteByPrefix } from "../core/kv-store.js";
import { chunkKey, allTasks, touch, failTask } from "./task-store.js";
import { cleanupBundle } from "./merge-job.js";
import { scheduleBroadcast } from "./state-broadcast.js";
import { pump } from "./queue.js";

async function assemble(task) {
  const parts = [];
  for (let index = 0; index < task.segments.length; index++) {
    const buffer = await kvGet(chunkKey(task.id, index));
    if (!buffer) throw new Error("Segmen hilang: " + index);
    parts.push(buffer);
  }
  return new Blob(parts, { type: task.mime || "application/octet-stream" });
}

export async function saveBlob(task, blob) {
  const created = await callOffscreen(PROTOCOL.offscreen.BLOB_CREATE, { blob });
  if (!created?.url) throw new Error("Blob URL gagal dibuat");
  if (task.state !== "saving") {
    await callOffscreen(PROTOCOL.offscreen.BLOB_REVOKE, { url: created.url }).catch(() => {});
    return;
  }
  task.blobUrl = created.url;
  const downloadId = await chrome.downloads.download({
    url: created.url, filename: task.name, conflictAction: "uniquify", saveAs: false
  });
  if (task.state !== "saving") {
    try { await chrome.downloads.cancel(downloadId); await chrome.downloads.erase({ id: downloadId }); } catch {}
    await revokeTaskBlob(task);
    return;
  }
  task.downloadId = downloadId;
  touch(task);
}

export async function saveTask(task) {
  if (task.state !== "downloading" && task.state !== "saving") return;
  task.state = "saving"; task.speed = 0; touch(task);
  try {
    const blob = await assemble(task);
    await saveBlob(task, blob);
  } catch (error) {
    failTask(task, "Gagal menyimpan: " + String(error?.message || error));
  }
}

export async function revokeTaskBlob(task) {
  if (!task.blobUrl) return;
  try { await callOffscreen(PROTOCOL.offscreen.BLOB_REVOKE, { url: task.blobUrl }); } catch {}
  task.blobUrl = null;
}

export function initDownloadWatcher() {
  chrome.downloads.onChanged.addListener(async delta => {
    if (!delta.state) return;
    const task = allTasks().find(item => item.downloadId === delta.id);
    if (!task) return;
    if (delta.state.current === "complete") {
      task.state = "done"; task.speed = 0; touch(task);
      await kvDeleteByPrefix(`chunk:${task.id}:`);
      await revokeTaskBlob(task);
      if (task.kind === "bundle") { await cleanupBundle(task); touch(task); }
      scheduleBroadcast(); pump();
    } else if (delta.state.current === "interrupted") {
      failTask(task, "Unduhan browser terputus");
      pump();
    }
  });
}