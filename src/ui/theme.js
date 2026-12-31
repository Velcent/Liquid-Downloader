import { hexToRgba } from "../core/utils/color.js";

/** Gabungan THEMES (popup.js/panel.js) + ICON_THEMES (bg.js). Satu sumber. */
export const THEMES = {
  dark:   { id:"dark",   name:"Dark",   light:false, tint:"#0b0e13", acc:"#e9c87e", acc2:"#f6e3b4", txt:"#f5f2ea", sub:"#a7a294", onAcc:"#141210" },
  light:  { id:"light",  name:"Light",  light:true,  tint:"#f7f3ea", acc:"#8f6128", acc2:"#b5813a", txt:"#241f18", sub:"#5f5747", onAcc:"#ffffff" },
  pink:   { id:"pink",   name:"Pink",   light:false, tint:"#160d12", acc:"#ff7fb0", acc2:"#ffc2d8", txt:"#ffeef5", sub:"#c98ba4", onAcc:"#2a0f1c" },
  green:  { id:"green",  name:"Green",  light:false, tint:"#0a120d", acc:"#3ddc97", acc2:"#a9f0cf", txt:"#eafcf2", sub:"#8fbfa8", onAcc:"#0a1f14" },
  purple: { id:"purple", name:"Purple", light:false, tint:"#100c19", acc:"#b78cff", acc2:"#e0ccff", txt:"#f3edff", sub:"#a795c9", onAcc:"#1d1230" },
  blue:   { id:"blue",   name:"Blue",   light:false, tint:"#0a0f18", acc:"#5eb0ff", acc2:"#bcdcff", txt:"#ecf4ff", sub:"#8fa6c9", onAcc:"#0c1a2e" },
  yellow: { id:"yellow", name:"Yellow", light:false, tint:"#120e06", acc:"#ffcf4d", acc2:"#ffe9ad", txt:"#fff8e6", sub:"#c9b586", onAcc:"#241a06" },
  orange: { id:"orange", name:"Orange", light:false, tint:"#130c06", acc:"#ff9448", acc2:"#ffd0a8", txt:"#fff2e8", sub:"#c9a184", onAcc:"#2a1408" },
  teal:   { id:"teal",   name:"Teal",   light:false, tint:"#071110", acc:"#38e0c8", acc2:"#b0f5ea", txt:"#e9fcf8", sub:"#87c2b8", onAcc:"#062421" }
};
export const THEME_ORDER = ["dark","light","pink","green","purple","blue","yellow","orange","teal"];
export const DEFAULT_THEME = "dark";

/** Dulu ICON_OFF di bg.js */
export const OFF_PALETTE = { tint:"#15171c", acc:"#787f8a", acc2:"#a9afba", light:false };

export const getTheme = name => THEMES[name] || THEMES[DEFAULT_THEME];

/** Dulu badan applyTheme() popup.js & setTheme() panel.js */
export function themeCssVars(theme) {
  return {
    "--txt": theme.txt, "--sub": theme.sub, "--acc": theme.acc, "--acc2": theme.acc2, "--onAcc": theme.onAcc,
    "--hair":  theme.light ? "rgba(70,52,28,.30)" : "rgba(255,255,255,.12)",
    "--hair2": theme.light ? "rgba(70,52,28,.16)" : "rgba(255,255,255,.07)",
    "--chip":  theme.light ? "rgba(70,52,28,.08)" : "rgba(255,255,255,.06)",
    "--surfTint": hexToRgba(theme.tint, theme.light ? .97 : .94),
    "--popTint":  hexToRgba(theme.tint, theme.light ? .99 : .97),
    "--edgeHi": theme.light ? "rgba(255,255,255,.95)" : "rgba(255,255,255,.18)",
    "--edgeIn": theme.light ? "rgba(70,52,28,.18)"   : "rgba(255,255,255,.06)",
    "--shadow":    theme.light ? "0 24px 70px rgba(70,52,28,.30)" : "0 24px 70px rgba(0,0,0,.38)",
    "--popShadow": theme.light ? "0 18px 50px rgba(70,52,28,.28)" : "0 18px 50px rgba(0,0,0,.45)"
  };
}

/** Dipakai popup (documentElement) & panel (elemen root panel). */
export function applyTheme(name, root = document.documentElement) {
  const theme = getTheme(name);
  root.classList.toggle("light", theme.light);
  root.dataset.theme = theme.id;
  for (const [key, value] of Object.entries(themeCssVars(theme))) root.style.setProperty(key, value);
  root.style.colorScheme = theme.light ? "light" : "dark";
  return theme;
}

/** Dulu iconPalette() + ICON_THEMES di bg.js — sekarang turunan dari palet yang sama. */
export function iconPalette(name, enabled = true) {
  if (!enabled) return OFF_PALETTE;
  const { tint, acc, acc2, light } = getTheme(name);
  return { tint, acc, acc2, light };
}