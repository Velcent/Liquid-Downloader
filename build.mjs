import { build, context } from "esbuild";
import { cpSync, readFileSync, existsSync } from "node:fs";

const options = {
  entryPoints: {
    "background":      "src/entries/background.js",
    "content":         "src/entries/content.js",
    "page-hook":       "src/entries/page-hook.js",
    "popup":           "src/entries/popup.js",
    "offscreen":       "src/entries/offscreen.js",
    "open-file":       "src/entries/open-file.js",
    "styles/panel":    "src/ui/styles/panel.css",
    "styles/popup":    "src/ui/styles/popup.css"
  },
  bundle: true,
  outdir: "dist",
  format: "iife",
  target: "chrome120",
  loader: { ".svg": "text" },
  logLevel: "info"
};

const ffmpegDir = "public/lib/ffmpeg";
for (const file of ["ffmpeg.js", "43.ffmpeg.js", "ffmpeg-core.js", "ffmpeg-core.wasm"]) {
  if (!existsSync(`${ffmpegDir}/${file}`)) {
    throw new Error(
      "public/lib/ffmpeg/* tidak ada. Download dengan run command di root folder :" + 
      "\nmkdir public\\lib\\ffmpeg" +
      "\ncurl.exe -L -o lib\\ffmpeg\\ffmpeg.js        https://unpkg.com/@ffmpeg/ffmpeg@0.13.0/dist/umd/ffmpeg.js" +
      "\ncurl.exe -L -o lib\\ffmpeg\\43.ffmpeg.js     https://unpkg.com/@ffmpeg/ffmpeg@0.13.0/dist/umd/43.ffmpeg.js" +
      "\ncurl.exe -L -o lib\\ffmpeg\\ffmpeg-core.js   https://unpkg.com/@ffmpeg/core@0.13.0/dist/umd/ffmpeg-core.js" +
      "\ncurl.exe -L -o lib\\ffmpeg\\ffmpeg-core.wasm https://unpkg.com/@ffmpeg/core@0.13.0/dist/umd/ffmpeg-core.wasm"
    );
  }
}
if (!readFileSync(`${ffmpegDir}/ffmpeg.js`, "utf8").includes("FFmpegWASM")) {
  throw new Error("ffmpeg.js bukan UMD 0.12+/0.13 (global FFmpegWASM tidak ada)");
}

const copyStatic = () => {
  cpSync("public", "dist", { recursive: true });
  cpSync("assets", "dist/assets", { recursive: true });
};

if (process.argv.includes("--watch")) {
  const ctx = await context(options);
  await ctx.watch();
  copyStatic();
  console.log("watching src/ … (ubah public/ & assets/ → jalankan ulang)");
} else {
  await build(options);
  copyStatic();
}