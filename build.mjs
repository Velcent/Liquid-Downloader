import { build, context } from "esbuild";
import { cpSync } from "node:fs";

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