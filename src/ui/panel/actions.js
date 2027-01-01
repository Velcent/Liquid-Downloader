import { PROTOCOL } from "../../core/protocol.js";
import { sendCommand } from "../../core/bus.js";
import { formatBytes } from "../../core/utils/format.js";
import { sanitizeFileName } from "../../core/utils/text.js";
import { setQueryParam } from "../../core/utils/url.js";
import { codecLabel, qualityLabel, fileNameFor, urlTag } from "../../media/normalize.js";
import { buildCaptionUrl } from "../../media/sites/youtube/captions.js";
import { t } from "../i18n/index.js";
import { toast } from "../components/toast.js";
import { sel, lists } from "./selection.js";

let ctx = null;
export function initActions(context) { ctx = context; }

function resolveViaPage(entry, sourceId) {
  return new Promise(resolve => {
    const detail = { entryKey: entry.key, sourceId: sourceId || "", extra: entry.extra };
    const handler = event => {
      const reply = event.detail || {};
      if (reply.entryKey !== detail.entryKey || reply.sourceId !== detail.sourceId) return;
      window.removeEventListener("liquid:resolved", handler);
      clearTimeout(timer);
      resolve(reply.url || entry.url || null);
    };
    const timer = setTimeout(() => { window.removeEventListener("liquid:resolved", handler); resolve(entry.url || null); }, 16000);
    window.addEventListener("liquid:resolved", handler);
    window.dispatchEvent(new CustomEvent("liquid:resolve", { detail }));
  });
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast(t("toast.copied")); }
  catch {
    const area = document.createElement("textarea");
    area.value = text; document.body.appendChild(area); area.select();
    try { document.execCommand("copy"); toast(t("toast.copied")); } catch { toast(t("toast.copyFail"), { error: true }); }
    area.remove();
  }
}

function duplicate(key) {
  const found = ctx.getTasks().find(task => task.key === key && task.state !== "done" && task.state !== "error");
  if (found) { ctx.setView("downloads"); ctx.flash(found.id); toast(t("toast.already")); return true; }
  return false;
}

async function addItem(item) {
  const response = await sendCommand(PROTOCOL.cmd.ADD, { item });
  if (!response?.ok) throw new Error(response?.error || t("toast.addFail"));
  toast(t("toast.added"));
  ctx.setView("downloads");
}

function mediaItem(entry, sourceId) {
  const media = ctx.getMedia();
  const source = entry.sources.find(s => s.id === sourceId) || entry.sources.find(s => s.url) || entry.sources[0];
  const url = source?.url || entry.url;
  const key = "f:" + entry.key + ":" + (source?.id || "direct");
  return {
    key, name: fileNameFor(entry, { title: media.title, host: media.site === "youtube" ? "" : new URL(media.pageUrl).hostname, videoId: media.extra?.videoId || "" }),
    mime: entry.mime, container: entry.container,
    kind: entry.protocol === "http" ? "file" : "stream",
    site: media.site, pageUrl: media.pageUrl,
    entryKey: entry.key, sourceId: source?.id || "", formatId: entry.extra.itag ?? null,
    resolveExtra: media.site === "youtube" ? { videoId: media.extra.videoId, itag: entry.extra.itag, trackId: entry.track.id } : null,
    url, contentLength: entry.bytes, durationS: media.durationS || entry.durationS || 0,
    stream: entry.stream || null,
    meta: codecLabel(entry) + " · " + formatBytes(entry.bytes) + (entry.extra.itag ? " · #" + entry.extra.itag : "")
  };
}

export async function runAction(row, kind) {
  const media = ctx.getMedia();
  if (!media) return;
  const L = lists(media);

  if (row === "sub") {
    const option = L.subOptions.find(o => o.key === sel.sub);
    if (!option) return toast(t("pick.lang"), { error: true });
    const fmt = sel.subFmt;
    const baseUrl = option.tl ? setQueryParam(option.src.url, "tlang", option.lang) : option.entry.url;
    if (kind === "copy") return copyText(option.entry.site === "youtube" ? buildCaptionUrl(baseUrl, { fmt }) : baseUrl);
    if (kind === "open") { window.open(baseUrl, "_blank"); return; }
    const key = "sub:" + option.key + ":" + fmt;
    if (duplicate(key)) return;
    const name = sanitizeFileName(media.title) + ` [${option.lang || "sub"} ${fmt}]` + urlTag(media) + "." + fmt;
    try {
      if (option.entry.site === "youtube") {
        await addItem({
          key, name, mime: fmt === "vtt" ? "text/vtt" : "application/octet-stream", container: fmt,
          kind: "subtitle", site: "youtube", pageUrl: media.pageUrl,
          subtitleRequest: { url: baseUrl, fmt }, formatId: null,
          meta: (option.tl ? t("sub.auto") : t("sub.original")) + " · " + fmt.toUpperCase()
        });
      } else {
        await addItem({
          key, name, mime: option.entry.mime, container: option.entry.container,
          kind: option.entry.protocol === "http" ? "file" : "stream",
          site: media.site, pageUrl: media.pageUrl, entryKey: option.entry.key,
          url: baseUrl, contentLength: option.entry.bytes, stream: option.entry.stream || null,
          meta: fmt.toUpperCase()
        });
      }
    } catch (error) { toast(String(error.message || error), { error: true }); }
    return;
  }

  if (row === "thumb") {
    const entry = L.thumbs.find(item => item.key === sel.thumb);
    if (!entry) return toast(t("pick.thumb"), { error: true });
    if (entry.extra.available === false) return toast(t("thumb.missing"), { error: true });
    if (kind === "copy") return copyText(entry.url);
    if (kind === "open") { window.open(entry.url, "_blank"); return; }
    const key = "thumb:" + entry.key;
    if (duplicate(key)) return;
    try {
      await addItem({
        key, name: sanitizeFileName(media.title) + ` [${entry.quality.label}]` + urlTag(media) + "." + entry.container,
        mime: entry.mime, container: entry.container, kind: "image",
        site: media.site, pageUrl: media.pageUrl, entryKey: entry.key,
        url: entry.url, contentLength: entry.bytes, meta: entry.quality.label
      });
    } catch (error) { toast(String(error.message || error), { error: true }); }
    return;
  }

  const entry = L[row].find(item => item.key === sel[row]);
  if (!entry) return toast(t(row === "audio" ? "pick.audio" : "pick.quality"), { error: true });
  if (media.isLive) return toast(t("toast.live"), { error: true });
  const sourceId = sel.source[row];
  if (kind === "dl") {
    const item = mediaItem(entry, sourceId);
    if (duplicate(item.key)) return;
    if (!item.url && entry.protocol === "http") return toast(t("toast.urlLocked"), { error: true });
    try { await addItem(item); } catch (error) { toast(String(error.message || error), { error: true }); }
    return;
  }
  const url = await resolveViaPage(entry, sourceId);
  if (!url) return toast(t("toast.urlLocked"), { error: true });
  if (kind === "copy") return copyText(url);
  if (kind === "open") window.open(url, "_blank");
}

export async function mergeGo() {
  const media = ctx.getMedia();
  if (!media) return;
  if (media.isLive) return toast(t("toast.live"), { error: true });
  const L = lists(media);
  const video = L.video.find(item => item.key === sel.mergeVideo);
  const audios = L.mergeAudios.filter(item => sel.mergeAudios.has(item.key));
  if (!video) return toast(t("merge.hint"), { error: true });

  const subs = [];
  for (const key of sel.mergeSubs) {
    const option = L.subOptions.find(o => o.key === key);
    if (!option) continue;
    subs.push({
      url: option.tl ? setQueryParam(option.src.url, "tlang", option.lang) : option.entry.url,
      lang: option.lang, name: option.name, kind: option.kind
    });
  }
  const thumb = L.thumbs.find(item => item.key === sel.mergeThumb && item.container === "jpg" && item.extra.available !== false);
  const key = "merge:" + video.key + ":" + audios.map(a => a.key).join(",") + ":" + [...sel.mergeSubs].join(",") + ":" + (thumb?.key || "");
  if (duplicate(key)) return;

  const partOf = async (entry, role, isDefault = false) => {
    const sourceId = entry.sources.find(s => s.url)?.id || entry.sources[0]?.id || "";
    const url = entry.sources.find(s => s.url)?.url || entry.url || await resolveViaPage(entry, sourceId);
    return {
      role, entryKey: entry.key, sourceId,
      formatId: entry.extra.itag ?? null, trackId: entry.track.id || "",
      url, contentLength: entry.bytes, mime: entry.mime, container: entry.container,
      label: qualityLabel({ kind: entry.kind, ...entry.quality }) + (entry.track.label ? " · " + entry.track.label : ""),
      lang: entry.track.lang || "", isDefault, stream: entry.stream || null
    };
  };
  const parts = await Promise.all([
    partOf(video, "video"),
    ...audios.map((audio, i) => partOf(audio, "audio", i === 0)),
    ...(thumb ? [partOf(thumb, "thumb")] : [])
  ]);
  // stream (HLS/DASH) tidak butuh url — engine pakai stream.manifestUrl
  if (parts.some(part => !part.url && !part.stream)) return toast(t("toast.urlLocked"), { error: true });

  const q = qualityLabel({ kind: "video", ...video.quality });
  const audioTag = audios.length
    ? "+" + Math.round((audios[0].quality.averageBitrate || audios[0].quality.bitrate || 0) / 1000) + "k" + (audios.length > 1 ? " ×" + audios.length : "")
    : "";
  const name = sanitizeFileName(media.title) + ` [${q}${audioTag}]` + urlTag(media) + ".mp4";
  try {
    const response = await sendCommand(PROTOCOL.cmd.ADD_BUNDLE, {
      item: {
        key, name, site: media.site, pageUrl: media.pageUrl, durationS: media.durationS || 0,
        resolveExtra: media.site === "youtube" ? { videoId: media.extra.videoId } : null,
        parts, subtitles: subs
      }
    });
    if (!response?.ok) throw new Error(response?.error || t("toast.addFail"));
    toast(t("toast.addedBundle"));
    ctx.setView("downloads");
  } catch (error) { toast(String(error.message || error), { error: true }); }
}