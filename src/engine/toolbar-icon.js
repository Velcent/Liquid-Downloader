import { drawBrandIcon } from "../ui/brand.js";
import { iconPalette, getTheme } from "../ui/theme.js";
import { getSettings } from "../core/settings.js";

const FRAME_MS = 150;
let timer = 0;

function frame() {
  const settings = getSettings();
  const palette = iconPalette(settings.theme, settings.enabled !== false);
  const time = Date.now() / 1000;
  const imageData = {};
  for (const px of [16, 24, 32, 48]) imageData[px] = drawBrandIcon(px, palette, time);
  chrome.action.setIcon({ imageData }).catch(() => {});
}

function restart() {
  if (timer) { clearInterval(timer); timer = 0; }
  frame();
  timer = setInterval(frame, FRAME_MS);
}

export function setActive() {}

export function updateToolbarIcon() {
  const settings = getSettings();
  const title = settings.enabled !== false
    ? "Liquid Downloader · " + getTheme(settings.theme).name
    : "Liquid Downloader · Nonaktif";
  chrome.action.setTitle({ title }).catch(() => {});
  restart();
}

export function setBadgeCount(count) {
  const settings = getSettings();
  const palette = iconPalette(settings.theme, settings.enabled !== false);
  chrome.action.setBadgeText({ text: count ? String(count) : "" }).catch(() => {});
  chrome.action.setBadgeBackgroundColor({ color: palette.acc }).catch(() => {});
  chrome.action.setBadgeTextColor({ color: palette.light ? "#ffffff" : "#141210" }).catch(() => {});
}