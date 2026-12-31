import { PROTOCOL } from "../core/protocol.js";
import { onCommand } from "../core/bus.js";
import { getSettings, saveSettings } from "../core/settings.js";
import { createId } from "../core/utils/id.js";
import { allTasks, findTask, addTask, createTask, touch } from "./task-store.js";
import { pump, pauseTaskDeep, resumeTask, removeTask, clearFinished } from "./queue.js";
import { snapshotAll, scheduleBroadcast } from "./state-broadcast.js";
import { resolvePendingUrl } from "./url-refresher.js";
import { prepareSubtitleTask, fetchBundleSubtitles } from "./subtitle-fetcher.js";
import { bundleMeta } from "./merge-job.js";

const isActiveDuplicate = (key, kind = null) => allTasks().find(task =>
  task.key === key && task.state !== "done" && task.state !== "error" && (kind == null || task.kind === kind));

export function initRouter(ready = Promise.resolve()) {
  onCommand(async (cmd, message) => {
    await ready;
    const { parallelItems, connectionsPerItem } = getSettings();

    if (cmd === PROTOCOL.cmd.LIST) {
      return { tasks: snapshotAll(), settings: { connectionsPerItem, parallelItems } };
    }

    if (cmd === PROTOCOL.cmd.SETTINGS) {
      const next = await saveSettings(message.set || {});
      return { settings: { connectionsPerItem: next.connectionsPerItem, parallelItems: next.parallelItems } };
    }

    if (cmd === PROTOCOL.cmd.URL_REPLY) {
      resolvePendingUrl(message.id, message.url || null);
      return { ok: true };
    }

    if (cmd === PROTOCOL.cmd.ADD) {
      const item = { ...message.item };
      const duplicate = isActiveDuplicate(item.key);
      if (duplicate) return { ok: true, id: duplicate.id, dup: true };
      if (item.subtitleRequest) await prepareSubtitleTask(item);
      if (!item.url) throw new Error("URL tidak tersedia");
      const task = createTask(item);
      if (item.single && item.segments) { task.single = true; task.segments = item.segments; }
      addTask(task);
      pump(); scheduleBroadcast();
      return { ok: true, id: task.id };
    }

    if (cmd === PROTOCOL.cmd.ADD_BUNDLE) {
      const item = message.item || {};
      const duplicate = isActiveDuplicate(item.key, "bundle");
      if (duplicate) return { ok: true, id: duplicate.id, dup: true };
      const bundleId = createId("bundle");
      const bundle = createTask({
        ...item, id: bundleId, kind: "bundle", url: null,
        mime: "video/mp4", phase: "download",
        subtitles: [], subtitleRequest: item.subtitles || [],
        total: (item.parts || []).reduce((sum, part) => sum + (part.contentLength || 0), 0) || null
      });
      addTask(bundle);
      let partIndex = 0;
      for (const part of item.parts || []) {
        partIndex++;
        addTask(createTask({
          id: bundleId + "p" + partIndex,
          key: item.key + "|p" + partIndex,
          name: item.name + ".part" + partIndex,
          mime: part.mime || "application/octet-stream",
          container: part.container || "mp4",
          kind: part.stream ? "stream" : "file",
          site: item.site || "youtube",
          pageUrl: item.pageUrl || "",
          entryKey: part.entryKey || "",
          sourceId: part.sourceId || "",
          formatId: part.formatId ?? null,
          resolveExtra: part.resolveExtra || (item.resolveExtra
            ? { ...item.resolveExtra, itag: part.formatId ?? item.resolveExtra.itag, trackId: part.trackId || "" }
            : null),
          url: part.url, urlUpdatedAt: Date.now(),
          contentLength: part.contentLength || null, total: part.contentLength || null,
          stream: part.stream || null,
          bundleId, partRole: part.role,
          partInfo: { container: part.container, lang: part.lang, label: part.label, isDefault: !!part.isDefault }
        }));
      }
      bundle.meta = bundleMeta(bundle);
      touch(bundle);
      pump(); scheduleBroadcast();
      fetchBundleSubtitles(bundle).catch(() => {});
      return { ok: true, id: bundleId };
    }

    const task = findTask(message.id);

    if (cmd === PROTOCOL.cmd.PAUSE) { if (task) pauseTaskDeep(task); return { ok: true }; }
    if (cmd === PROTOCOL.cmd.RESUME) { if (task) resumeTask(task); return { ok: true }; }
    if (cmd === PROTOCOL.cmd.REMOVE) { if (task) await removeTask(task); return { ok: true }; }
    if (cmd === PROTOCOL.cmd.CLEAR) { clearFinished(); return { ok: true }; }

    if (cmd === PROTOCOL.cmd.OPEN) {
      if (!task || task.downloadId == null) return { ok: false, error: "File belum tersimpan" };
      try { await chrome.downloads.open(task.downloadId); }
      catch {
        await chrome.tabs.create({ url: chrome.runtime.getURL("open.html") + "?id=" + task.downloadId });
      }
      return { ok: true };
    }

    if (cmd === PROTOCOL.cmd.SHOW) {
      if (task?.downloadId != null) { try { chrome.downloads.show(task.downloadId); } catch {} }
      return { ok: true };
    }

    return { ok: false, error: "Command tidak dikenal: " + cmd };
  });
}