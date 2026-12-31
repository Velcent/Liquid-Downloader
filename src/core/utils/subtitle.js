import { decodeBasicEntities } from "./text.js";

const TIMESTAMP_RE = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})[.,](\d{1,3})$/;

function normalizeTimestamp(raw) {
  const m = String(raw).trim().match(TIMESTAMP_RE);
  if (!m) return null;
  return (m[1] || "0").padStart(2, "0") + ":" + m[2].padStart(2, "0") + ":" + m[3] + "," + (m[4] + "00").slice(0, 3);
}

function* cueBlocks(vtt) {
  for (const block of String(vtt ?? "").replace(/\r/g, "").split(/\n{2,}/)) {
    const trimmed = block.trim();
    if (!trimmed || /^(WEBVTT|NOTE|STYLE|REGION)/.test(trimmed)) continue;
    const lines = trimmed.split("\n");
    const timeIndex = lines.findIndex(line => line.includes("-->"));
    if (timeIndex < 0) continue;
    yield { lines, timeIndex };
  }
}

function parseCue(lines, timeIndex) {
  const [startRaw, endRaw = ""] = lines[timeIndex].split("-->");
  return {
    start: normalizeTimestamp(startRaw),
    end: normalizeTimestamp(endRaw.trim().split(/\s+/)[0]),
    text: decodeBasicEntities(lines.slice(timeIndex + 1).join("\n").replace(/<[^>]*>/g, "")).trim()
  };
}

/** Dulu vttToSrt() duplikat di bg.js & merge.js */
export function vttToSrt(vtt) {
  const out = []; let n = 1;
  for (const { lines, timeIndex } of cueBlocks(vtt)) {
    const cue = parseCue(lines, timeIndex);
    if (!cue.start || !cue.end || !cue.text) continue;
    out.push(`${n++}\n${cue.start} --> ${cue.end}\n${cue.text}`);
  }
  return out.join("\n\n") + "\n";
}

/** Dulu vttToTxt() di bg.js */
export function vttToTxt(vtt) {
  const out = [];
  for (const { lines, timeIndex } of cueBlocks(vtt)) {
    const cue = parseCue(lines, timeIndex);
    if (cue.text) out.push(cue.text);
  }
  return out.join("\n\n") + "\n";
}