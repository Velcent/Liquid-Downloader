let ffmpegPromise = null;
export function loadFFmpeg() {
  ffmpegPromise ||= (async () => {
    const { createFFmpeg } = self.FFmpeg;
    const ffmpeg = createFFmpeg({ log: false, corePath: chrome.runtime.getURL("lib/ffmpeg/ffmpeg-core.js") });
    await ffmpeg.load();
    return ffmpeg;
  })();
  return ffmpegPromise;
}