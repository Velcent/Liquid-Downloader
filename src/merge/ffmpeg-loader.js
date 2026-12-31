let ffmpegPromise = null;
let instance = null;

async function load() {
  const FFmpegClass = self.FFmpegWASM?.FFmpeg;
  if (typeof FFmpegClass !== "function") {
    throw new Error("ffmpeg.wasm UMD 0.12+/0.13 diperlukan (FFmpegWASM.FFmpeg tidak ada) — periksa public/lib/ffmpeg/ffmpeg.js");
  }
  const ffmpeg = new FFmpegClass();
  const base = chrome.runtime.getURL("lib/ffmpeg/");
  await ffmpeg.load({
    coreURL: base + "ffmpeg-core.js",
    wasmURL: base + "ffmpeg-core.wasm",
    classWorkerURL: base + "43.ffmpeg.js" // eksplisit — jangan andalkan auto-deteksi path webpack di halaman ekstensi
  });
  instance = ffmpeg;
  return ffmpeg;
}

export function loadFFmpeg() {
  if (!ffmpegPromise) {
    ffmpegPromise = load().catch(error => { ffmpegPromise = null; throw error; });
  }
  return ffmpegPromise;
}

/** Worker bisa korup pasca gagal/OOM/timeout → buang instance, merge berikutnya load ulang. */
export async function resetFFmpeg() {
  const ffmpeg = instance;
  instance = null;
  ffmpegPromise = null;
  try { ffmpeg?.terminate(); } catch {}
}