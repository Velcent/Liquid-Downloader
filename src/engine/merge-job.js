import { LIMITS } from "../core/config.js";
import { PROTOCOL } from "../core/protocol.js";
import { callOffscreen, onEvent } from "../core/bus.js";
import { childrenOf, findTask, touch, failTask, detachTask, deleteTaskData } from "./task-store.js";
import { saveBlob } from "./save-file.js";
import { fetchBundleSubtitles } from "./subtitle-fetcher.js";
import { scheduleBroadcast } from "./state-broadcast.js";

export function bundleMeta(bundle) {
  const kids = childrenOf(bundle);
  const video = kids.find(child => child.partRole === "video");
  const audioCount = kids.filter(child => child.partRole === "audio").length;
  const subtitleCount = (bundle.subtitles || []).length;
  const coverCount = kids.filter(child => child.partRole === "thumb").length;
  return [
    video?.partInfo?.label || "Video",
    audioCount ? audioCount + " audio" : "",
    subtitleCount ? subtitleCount + " subtitle" : "",
    coverCount ? "cover JPG" : "",
    "→ MP4"
  ].filter(Boolean).join(" · ");
}

export function syncBundle(bundle) {
  if (bundle.state === "removed" || bundle.state === "done") return;
  bundle.meta = bundleMeta(bundle);
  if (bundle.state === "saving" || bundle.phase === "merge") { bundle.received = bundle.total || bundle.received; return; }
  const kids = childrenOf(bundle);
  if (!kids.length) return;
  bundle.received = kids.reduce((sum, child) => sum + (child.received || 0), 0);
  bundle.total = kids.reduce((sum, child) => sum + (child.total || child.contentLength || 0), 0) || bundle.total;
  bundle.speed = kids.reduce((sum, child) => sum + (child.state === "downloading" ? child.speed || 0 : 0), 0);
  const failed = kids.find(child => child.state === "error");
  if (failed) { bundle.state = "error"; bundle.error = "Bagian gagal: " + (failed.error || ""); bundle.speed = 0; return; }
  if (kids.every(child => child.state === "done")) return;
  if (kids.every(child => child.state === "paused")) { bundle.state = "paused"; return; }
  if (kids.every(child => child.state === "waiting" || child.state === "paused")) { bundle.state = "waiting"; bundle.error = "Menunggu link baru…"; return; }
  const anyActive = kids.some(child => child.state === "downloading" || child.state === "saving");
  if (bundle.state === "queued") {
    if (anyActive) bundle.state = "downloading";
  } else if (bundle.state !== "paused") {
    bundle.state = "downloading";
  }
}

export function checkBundle(bundle) {
  if (!bundle || bundle.state === "removed" || bundle.state === "done") return;
  const kids = childrenOf(bundle);
  if (kids.length && kids.every(child => child.state === "done")) beginBundleMerge(bundle);
  else { syncBundle(bundle); touch(bundle); }
}

function beginBundleMerge(bundle) {
  if (bundle.merging || bundle.state === "done" || bundle.state === "removed") return;
  bundle.state = "saving"; bundle.phase = "merge"; bundle.error = ""; bundle.speed = 0;
  bundle.mergeMessage = "Menyiapkan merge…"; bundle.received = bundle.total || bundle.received;
  touch(bundle);
  runBundleMerge(bundle);
}

function partsPayload(kids) {
  const parts = kids.map(child => ({
    id: child.id, segmentCount: child.segments.length, role: child.partRole,
    container: child.partInfo?.container || child.container || "mp4",
    lang: child.partInfo?.lang || "", label: child.partInfo?.label || "",
    isDefault: !!child.partInfo?.isDefault, hasInit: !!child.streamInit
  }));
  parts.sort((a, b) => (a.role === "video" ? 0 : 1) - (b.role === "video" ? 0 : 1) || (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0));
  return parts;
}

async function runBundleMerge(bundle) {
  if (bundle.merging) return;
  bundle.merging = true;
  try {
    const kids = childrenOf(bundle);
    const estimatedBytes = kids.reduce((sum, child) => sum + (child.total || child.contentLength || 0), 0);
    if (estimatedBytes > LIMITS.mergeMemoryBytes) {
      throw new Error("Total ukuran melebihi batas memori merge (±1.5 GB) — unduh bagian terpisah");
    }
    if (bundle.subtitleRequest?.length) await fetchBundleSubtitles(bundle);
    const result = await callOffscreen(PROTOCOL.offscreen.MUX_RUN, {
      id: bundle.id, parts: partsPayload(kids),
      subs: bundle.subtitles || [], title: bundle.name, durationS: bundle.durationS || 0
    }, LIMITS.mergeTimeoutMs);
    if (!result?.ok || !result.blob) throw new Error(result?.error || "Merge gagal");
    if (bundle.state !== "saving") return;
    if (result.ext && result.ext !== "mp4") bundle.name = bundle.name.replace(/\.mp4$/i, "." + result.ext);
    if (result.warn) bundle.meta = bundleMeta(bundle) + " · ⚠ " + result.warn;
    bundle.mergeMessage = "Menyimpan ke folder unduhan…";
    await saveBlob(bundle, result.blob);
  } catch (error) {
    bundle.phase = "download";
    failTask(bundle, "Merge gagal: " + String(error?.message || error));
  } finally {
    bundle.merging = false;
  }
}

export async function cleanupBundle(bundle) {
  for (const child of childrenOf(bundle)) {
    child.state = "removed";
    detachTask(child);
    await deleteTaskData(child);
  }
  bundle.phase = ""; bundle.mergeMessage = "";
}

/** Stream dengan discontinuity fMP4 → remux satu bagian lewat ffmpeg sebelum disimpan. */
export async function remuxAndSave(task) {
  task.state = "saving"; task.mergeMessage = "Merapikan stream…"; touch(task);
  try {
    const result = await callOffscreen(PROTOCOL.offscreen.MUX_RUN, {
      id: task.id,
      parts: [{ id: task.id, segmentCount: task.segments.length, role: "video", container: task.container || "mp4", lang: "", label: "", isDefault: true, hasInit: !!task.streamInit }],
      subs: [], title: task.name, durationS: task.durationS || 0
    }, LIMITS.mergeTimeoutMs);
    if (!result?.ok || !result.blob) throw new Error(result?.error || "Remux gagal");
    if (result.ext && !task.name.toLowerCase().endsWith("." + result.ext)) {
      task.name = task.name.replace(/\.[a-z0-9]+$/i, "") + "." + result.ext;
    }
    await saveBlob(task, result.blob);
  } catch (error) {
    failTask(task, "Remux gagal: " + String(error?.message || error));
  }
}

export function initMergeProgress() {
  onEvent(PROTOCOL.offscreen.MUX_PROGRESS, message => {
    const task = findTask(message.id);
    if (task) { task.mergeMessage = message.message || ""; scheduleBroadcast(); }
  });
}