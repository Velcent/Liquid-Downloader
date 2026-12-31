import { setQueryParam } from "../core/utils/url.js";
import { retry } from "../core/utils/async.js";
import { vttToSrt, vttToTxt } from "../core/utils/subtitle.js";
import { touch } from "./task-store.js";

export async function fetchSubtitleText(baseUrl, fmt) {
  const url = setQueryParam(baseUrl, "fmt", fmt === "xml" ? "srv3" : "vtt");
  return retry(async () => {
    const response = await fetch(url, { credentials: "include" });
    if (!response.ok) return null;
    const text = await response.text();
    return text?.trim() ? text : null;
  }, { attempts: 3, delayMs: 400 });
}

export const convertSubtitle = (text, fmt) =>
  fmt === "srt" ? vttToSrt(text) : fmt === "txt" ? vttToTxt(text) : text;

function bytesToDataUrl(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 32768) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
  }
  return "data:application/octet-stream;base64," + btoa(binary);
}

/** Ubah item ADD ber-subtitleRequest menjadi unduhan byte langsung (single segment). */
export async function prepareSubtitleTask(item) {
  const request = item.subtitleRequest;
  item.subtitleRequest = null;
  const raw = await fetchSubtitleText(request.url, request.fmt);
  if (!raw) throw new Error("subtitle kosong — coba Refresh");
  const output = convertSubtitle(raw, request.fmt);
  const bytes = new TextEncoder().encode(output);
  item.url = bytesToDataUrl(bytes);
  item.urlUpdatedAt = Date.now();
  item.contentLength = item.total = bytes.length;
  item.single = true;
  item.segments = [{ start: 0, end: -1, done: false, partial: 0, fails: 0, error: "" }];
  return item;
}

export async function fetchBundleSubtitles(bundle) {
  const out = [];
  for (const request of bundle.subtitleRequest || []) {
    const text = await fetchSubtitleText(request.url, "vtt");
    if (text) out.push({ lang: request.lang || "", name: request.name || request.lang || "Subtitle", kind: request.kind || "", vtt: text });
  }
  bundle.subtitles = out;
  bundle.subtitleRequest = null;
  touch(bundle);
}