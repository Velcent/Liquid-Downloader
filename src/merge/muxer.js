import { kvGet } from "../core/kv-store.js";
import { chunkKey } from "../engine/task-store.js";
import { vttToSrt } from "../core/utils/subtitle.js";
import { toIso639_2 } from "../core/utils/lang-code.js";
import { sendEvent } from "../core/bus.js";
import { PROTOCOL } from "../core/protocol.js";
import { loadFFmpeg } from "./ffmpeg-loader.js";

async function assemblePart(part) {
  const chunks = [];
  for (let i = 0; i < part.segmentCount; i++) {
    const buffer = await kvGet(chunkKey(part.id, i));
    if (!buffer) throw new Error("Segmen hilang: " + part.id + "#" + i);
    chunks.push(buffer);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

export async function muxBundle({ id, parts, subs, title }) {
  const ffmpeg = await loadFFmpeg();
  const videoPart = parts.find(p => p.role === "video");
  const audioParts = parts.filter(p => p.role === "audio");
  const thumbPart = parts.find(p => p.role === "thumb");
  if (!videoPart) throw new Error("Bagian video tidak ada");

  ffmpeg.setProgress(({ ratio }) => {
    const pct = Math.round(Math.max(0, Math.min(1, ratio || 0)) * 100);
    sendEvent(PROTOCOL.offscreen.MUX_PROGRESS, { id, message: "Menggabungkan… " + pct + "%" });
  });

  const written = [];
  const write = async (name, data) => { ffmpeg.FS("writeFile", name, data); written.push(name); };
  const args = [];
  let index = 0;

  try {
    const videoName = "video." + (videoPart.container || "mp4");
    await write(videoName, await assemblePart(videoPart));
    args.push("-i", videoName); index++;

    const audioInputs = [];
    for (const part of audioParts) {
      const name = `audio${audioInputs.length}.${part.container || "m4a"}`;
      await write(name, await assemblePart(part));
      args.push("-i", name);
      audioInputs.push({ index: index++, part });
    }
    const subInputs = [];
    for (const sub of subs || []) {
      const name = `sub${subInputs.length}.srt`;
      await write(name, new TextEncoder().encode(vttToSrt(sub.vtt)));
      args.push("-i", name);
      subInputs.push({ index: index++, sub });
    }
    let thumbIndex = null;
    if (thumbPart) { await write("cover.jpg", await assemblePart(thumbPart)); args.push("-i", "cover.jpg"); thumbIndex = index++; }

    args.push("-map", "0:v");
    for (const { index: ai } of audioInputs) args.push("-map", ai + ":a");
    for (const { index: si } of subInputs) args.push("-map", si + ":s");
    if (thumbIndex != null) args.push("-map", thumbIndex + ":v");
    args.push("-c:v", "copy", "-c:a", "copy");
    if (subInputs.length) args.push("-c:s", "mov_text");

    audioInputs.forEach(({ part }, i) => {
      const lang = toIso639_2(part.lang);
      if (lang) args.push("-metadata:s:a:" + i, "language=" + lang);
      if (part.label) args.push("-metadata:s:a:" + i, "title=" + part.label);
      args.push("-disposition:a:" + i, i === 0 ? "default" : "0");
    });
    subInputs.forEach(({ sub }, i) => {
      const lang = toIso639_2(sub.lang);
      if (lang) args.push("-metadata:s:s:" + i, "language=" + lang);
      if (sub.name) args.push("-metadata:s:s:" + i, "title=" + sub.name);
    });
    if (thumbIndex != null) args.push("-c:v:1", "mjpeg", "-disposition:v:1", "attached_pic");
    if (title) args.push("-metadata", "title=" + title.replace(/\.[a-z0-9]+$/i, ""));
    args.push("-movflags", "+faststart", "output.mp4");

    let ext = "mp4", warn = "";
    try {
      await ffmpeg.run(...args);
    } catch {
      const mkvArgs = [];
      const base = args.slice(0, args.indexOf("-movflags"));
      for (let i = 0; i < base.length; i++) {
        if (base[i] === "-c:s") { mkvArgs.push("-c:s", "srt"); i++; continue; }
        if (base[i] === "-c:v:1" && base[i + 1] === "mjpeg") { i++; continue; }
        if (base[i] === "-disposition:v:1" && base[i + 1] === "attached_pic") { i++; continue; }
        mkvArgs.push(base[i]);
      }
      await ffmpeg.run(...mkvArgs, "output.mkv");
      ext = "mkv"; warn = "MP4 tidak kompatibel → MKV";
    }
    const data = ffmpeg.FS("readFile", "output." + ext);
    const blob = new Blob([data.buffer], { type: ext === "mp4" ? "video/mp4" : "video/x-matroska" });
    return { ok: true, blob, ext, warn };
  } finally {
    ffmpeg.setProgress(() => {});
    for (const name of [...written, "output.mp4", "output.mkv"]) { try { ffmpeg.FS("unlink", name); } catch {} }
  }
}