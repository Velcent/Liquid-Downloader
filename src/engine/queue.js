import { getSettings } from "../core/settings.js";
import { kvDeleteByPrefix } from "../core/kv-store.js";
import {
  allTasks, rootTasks, findTask, childrenOf, createTask, addTask, touch,
  pauseTask, abortControllers, detachTask, deleteTaskData
} from "./task-store.js";
import { startHttpDownload, spawnHttpWorkers } from "./downloader.js";
import { startStreamRecord, finalizeLive } from "./stream-recorder.js";
import { syncBundle, checkBundle, remuxAndSave } from "./merge-job.js";
import { saveTask, revokeTaskBlob } from "./save-file.js";
import { scheduleBroadcast, manageTimers } from "./state-broadcast.js";

export function startTask(task) {
  if (task.kind === "bundle") {
    task.state = "downloading"; touch(task);
    for (const child of childrenOf(task)) if (child.state === "queued") startTask(child);
    syncBundle(task);
    return;
  }
  task.state = "downloading"; touch(task);
  if (task.kind === "stream") startStreamRecord(task);
  else startHttpDownload(task);
}

export function pump() {
  const { parallelItems } = getSettings();
  const roots = rootTasks();
  const active = roots.filter(task => task.state === "downloading" || task.state === "saving").length;
  let slots = Math.max(0, parallelItems - active);
  for (const task of roots) {
    if (task.kind === "bundle" && task.state === "downloading") {
      for (const child of childrenOf(task)) if (child.state === "queued") startTask(child);
      continue;
    }
    if (task.state !== "queued") continue;
    if (task.kind === "bundle") {
      if (!childrenOf(task).length) continue;
      startTask(task); slots--;
      continue;
    }
    if (slots <= 0) continue;
    startTask(task); slots--;
  }
  manageTimers();
  scheduleBroadcast();
}

export function completeTask(task) {
  if (task.state !== "downloading") return;
  if (task.bundleId) {
    task.state = "done"; task.speed = 0; touch(task);
    const parent = findTask(task.bundleId);
    if (parent) checkBundle(parent);
    pump();
    return;
  }
  if (task.remux) remuxAndSave(task);
  else saveTask(task);
}

export function pauseTaskDeep(task) {
  if (task.kind === "bundle") {
    for (const child of childrenOf(task)) pauseTaskDeep(child);
    pauseTask(task); pump();
    return;
  }
  if (!["downloading", "queued", "waiting"].includes(task.state)) return;
  if (task.kind === "stream" && task.stream?.isLive && !task.streamEnded) { finalizeLive(task); return; }
  pauseTask(task); pump();
}

export function resumeTask(task) {
  if (!["paused", "error", "waiting"].includes(task.state)) return;
  task.error = "";
  if (task.kind === "bundle") {
    for (const child of childrenOf(task)) resumeTask(child);
    task.state = "queued"; touch(task); pump();
    return;
  }
  task.segments.forEach(seg => { seg.fails = 0; seg.error = ""; });
  task.state = "queued"; touch(task); pump();
}

export async function restartTask(task) {
  await kvDeleteByPrefix(`chunk:${task.id}:`);
  task.segments = []; task.received = 0; task.single = false; task.validator = null;
  task.streamInit = false; task.streamEnded = false;
  touch(task);
  if (task.state === "downloading") startTask(task);
}

export async function removeTask(task) {
  const family = task.kind === "bundle" ? [task, ...childrenOf(task)] : [task];
  const wasDone = new Set(family.filter(t => t.state === "done").map(t => t.id));
  for (const t of family) { t.state = "removed"; t.speed = 0; abortControllers(t); }
  for (const t of family) detachTask(t);
  scheduleBroadcast();
  for (const t of family) {
    if (!wasDone.has(t.id) && t.downloadId != null) {
      try { await chrome.downloads.cancel(t.downloadId); } catch {}
      try { await chrome.downloads.erase({ id: t.downloadId }); } catch {}
    }
    await revokeTaskBlob(t);
    await deleteTaskData(t);
  }
  scheduleBroadcast();
  pump();
}

export function clearFinished() {
  for (const task of rootTasks().filter(t => t.state === "done" || t.state === "error")) removeTask(task);
}

export function applyConnectionLimit() {
  for (const task of allTasks()) {
    if (task.state === "downloading" && task.kind !== "stream" && task.kind !== "bundle") spawnHttpWorkers(task);
  }
}

export { createTask, addTask };