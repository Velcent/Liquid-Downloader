import { LIMITS } from "../core/config.js";
import { getSettings } from "../core/settings.js";
import { PROTOCOL } from "../core/protocol.js";
import { broadcastEvent } from "../core/bus.js";
import { allTasks, rootTasks } from "./task-store.js";
import { syncBundle } from "./merge-job.js";
import { setBadgeCount, setActive } from "./toolbar-icon.js";
import { pump } from "./queue.js";

let broadcastTimer = 0;
let speedTimer = 0;
let keepAliveTimer = 0;

export function taskSnapshot(task) {
  return {
    id: task.id, name: task.name, state: task.state,
    received: task.received, total: task.total, speed: task.speed || 0,
    error: task.error || "", mime: task.mime, site: task.site,
    source: task.sourceId, formatId: task.formatId,
    addedAt: task.addedAt, downloadId: task.downloadId ?? null,
    segmentsDone: task.segments.filter(seg => seg.done).length,
    segmentsTotal: task.segments.length,
    kind: task.kind, phase: task.phase || "",
    meta: task.meta || "", mergeMessage: task.mergeMessage || "",
    durationS: task.durationS || 0
  };
}

export function snapshotAll() {
  for (const task of allTasks()) if (task.kind === "bundle") syncBundle(task);
  return rootTasks()
    .sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0))
    .map(taskSnapshot);
}

export function scheduleBroadcast() {
  if (broadcastTimer) return;
  broadcastTimer = setTimeout(() => { broadcastTimer = 0; doBroadcast(); }, LIMITS.broadcastMs);
}

function doBroadcast() {
  const { connectionsPerItem, parallelItems } = getSettings();
  broadcastEvent(PROTOCOL.state.SNAPSHOT, {
    tasks: snapshotAll(),
    settings: { connectionsPerItem, parallelItems }
  });
  const activeCount = rootTasks().filter(task =>
    task.state === "downloading" || task.state === "queued" || task.state === "saving").length;
  setBadgeCount(activeCount);
  setActive(rootTasks().some(task => task.state === "downloading"));
}

export function manageTimers() {
  const active = allTasks().some(task => task.state === "downloading" || task.state === "queued" || task.state === "saving");
  if (active && !speedTimer) {
    speedTimer = setInterval(() => {
      const now = Date.now();
      for (const task of allTasks()) {
        if (task.state !== "downloading") continue;
        if (!task.lastTs) { task.lastTs = now; task.lastReceived = task.received; continue; }
        const dt = (now - task.lastTs) / 1000;
        if (dt >= 0.4) {
          const instant = Math.max(0, (task.received - task.lastReceived) / dt);
          task.speed = task.speed ? task.speed * 0.6 + instant * 0.4 : instant;
          task.lastTs = now; task.lastReceived = task.received;
        }
      }
      doBroadcast();
    }, 700);
  } else if (!active && speedTimer) { clearInterval(speedTimer); speedTimer = 0; }
  if (active && !keepAliveTimer) {
    keepAliveTimer = setInterval(() => { chrome.runtime.getPlatformInfo(() => {}); }, 20000);
  } else if (!active && keepAliveTimer) { clearInterval(keepAliveTimer); keepAliveTimer = 0; }
}

export { pump };