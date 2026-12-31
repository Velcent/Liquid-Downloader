import { initSettings, getSettings, watchSettings } from "../core/settings.js";
import { PROTOCOL } from "../core/protocol.js";
import {
  setNotifier, hydrate, allTasks, touch, childrenOf
} from "../engine/task-store.js";
import { pump, startTask, applyConnectionLimit } from "../engine/queue.js";
import { initRouter } from "../engine/router.js";
import { initMediaHub } from "../engine/media-hub.js";
import { initDownloadWatcher } from "../engine/save-file.js";
import { initMergeProgress, checkBundle } from "../engine/merge-job.js";
import { fetchBundleSubtitles } from "../engine/subtitle-fetcher.js";
import { scheduleBroadcast, manageTimers } from "../engine/state-broadcast.js";
import { updateToolbarIcon } from "../engine/toolbar-icon.js";
import { refreshTaskUrl } from "../engine/url-refresher.js";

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

async function main() {
  await initSettings();
  setNotifier(scheduleBroadcast);
  await hydrate();

  initRouter();
  initMediaHub();
  initDownloadWatcher();
  initMergeProgress();

  watchSettings(settings => {
    applyConnectionLimit();
    pump();
    updateToolbarIcon();
    scheduleBroadcast();
  });

  chrome.alarms.create("liquid-tick", { periodInMinutes: 0.5 });
  chrome.alarms.onAlarm.addListener(async alarm => {
    if (alarm.name !== "liquid-tick") return;
    await hydrate();
    for (const task of allTasks()) {
      if (task.state !== "waiting") continue;
      const refreshed = await refreshTaskUrl(task);
      if (refreshed) { task.state = "queued"; touch(task); }
    }
    pump();
    manageTimers();
    updateToolbarIcon();
  });

  chrome.runtime.onStartup.addListener(() => hydrate().then(() => { resumePersisted(); pump(); manageTimers(); }));
  chrome.runtime.onInstalled.addListener(() => hydrate().then(() => { resumePersisted(); pump(); manageTimers(); }));

  await resumePersisted();
  updateToolbarIcon();
  pump();
  manageTimers();
  scheduleBroadcast();
}

main().catch(error => console.error("[liquid] boot:", error));