import { initSettings, watchSettings } from "../core/settings.js";
import { setNotifier, hydrate, allTasks, touch } from "../engine/task-store.js";
import { pump, startTask, applyConnectionLimit } from "../engine/queue.js";
import { initRouter } from "../engine/router.js";
import { initMediaHub } from "../engine/media-hub.js";
import { initDownloadWatcher } from "../engine/save-file.js";
import { initMergeProgress, checkBundle } from "../engine/merge-job.js";
import { PROTOCOL } from "../core/protocol.js";
import { onEvent, callOffscreen } from "../core/bus.js";
import { fetchBundleSubtitles } from "../engine/subtitle-fetcher.js";
import { scheduleBroadcast, manageTimers } from "../engine/state-broadcast.js";
import { updateToolbarIcon } from "../engine/toolbar-icon.js";
import { refreshTaskUrl } from "../engine/url-refresher.js";

const ready = (async () => {
  await initSettings();
  setNotifier(scheduleBroadcast);
  await hydrate();
})();

initRouter(ready);
initMediaHub();
initDownloadWatcher();
initMergeProgress();

onEvent(PROTOCOL.offscreen.IDLE, async () => {
  try {
    const status = await callOffscreen(PROTOCOL.offscreen.IDLE_CHECK, {}, 5000);
    if (status?.idle) await chrome.offscreen.closeDocument();
  } catch {}
});

watchSettings(() => {
  applyConnectionLimit();
  pump();
  updateToolbarIcon();
  scheduleBroadcast();
});

chrome.alarms.create("liquid-tick", { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener(async alarm => {
  if (alarm.name !== "liquid-tick") return;
  await ready;
  for (const task of allTasks()) {
    if (task.state !== "waiting") continue;
    if (await refreshTaskUrl(task)) { task.state = "queued"; touch(task); }
  }
  pump(); manageTimers(); updateToolbarIcon();
});

async function resumePersisted() {
  for (const task of allTasks()) {
    if (task.kind === "bundle") {
      if (task.subtitleRequest?.length) await fetchBundleSubtitles(task);
      if (task.downloadId != null && task.state === "saving") {
        try {
          const [download] = await chrome.downloads.search({ id: task.downloadId });
          if (download?.state === "complete") { task.state = "done"; touch(task); continue; }
          if (download?.state === "in_progress") continue;
        } catch {}
      }
      if (task.state === "downloading" || task.state === "saving") checkBundle(task);
    } else if (task.state === "downloading") {
      startTask(task);
    }
  }
}

const boot = () => ready.then(async () => {
  await resumePersisted();
  updateToolbarIcon(); pump(); manageTimers(); scheduleBroadcast();
});
chrome.runtime.onStartup.addListener(boot);
chrome.runtime.onInstalled.addListener(boot);
boot().catch(error => console.error("[liquid] boot:", error));