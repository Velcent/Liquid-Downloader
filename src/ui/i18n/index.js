import { LOCALES, LOCALE_ORDER, COMMON_MESSAGES } from "./locales.js";
import { initSettings, getSettings, saveSettings, watchSettings } from "../../core/settings.js";
import { STORAGE_KEYS } from "../../core/config.js";

const catalog = new Map(Object.entries(COMMON_MESSAGES));
const listeners = new Set();
let lang = "id";
let ready = null;

/** Modul fitur (panel, engine, merge) mendaftarkan key-nya sendiri — katalog modular. */
export function registerMessages(messages) {
  for (const [key, tuple] of Object.entries(messages)) catalog.set(key, tuple);
}

export const getLang = () => lang;
export const getLocales = () => Object.values(LOCALES);
export const flagSvg = code => LOCALES[code]?.flag || "";

/** t("list.summary", { active: 2, queued: 1, done: 3 }) — fallback: bahasa aktif → en → key. */
export function t(key, vars) {
  const tuple = catalog.get(key);
  let text = tuple?.[LOCALE_ORDER.indexOf(lang)] ?? tuple?.[LOCALE_ORDER.indexOf("en")] ?? key;
  if (vars) text = text.replace(/\{(\w+)\}/g, (match, name) => vars[name] ?? match);
  return text;
}

/* ---------- deteksi bahasa: port logika detect() v3 ---------- */
function toSupportedLang(code) {
  const normalized = String(code || "").toLowerCase();
  if (/^(id|in)([-_]|$)/.test(normalized)) return "id";
  for (const code of ["zh", "ja", "ru", "ar"]) {
    if (new RegExp("^" + code + "([-_]|$)").test(normalized)) return code;
  }
  return "en";
}

function detectLang() {
  if (/(^|\.)youtube\.com$/.test(location.hostname)) {
    const htmlLang = document.documentElement.getAttribute("lang");
    if (htmlLang) return toSupportedLang(htmlLang);
    try {
      const pref = (document.cookie.match(/(?:^|;\s*)PREF=([^;]*)/) || [])[1] || "";
      const hl = (pref.match(/(?:^|&)hl=([^&]+)/) || [])[1];
      if (hl) return toSupportedLang(decodeURIComponent(hl));
    } catch {}
  }
  const browserLang = chrome.i18n?.getUILanguage?.() || navigator.language;
  return browserLang ? toSupportedLang(browserLang) : "id";
}

function readLegacyCache() {
  try {
    const cached = localStorage.getItem(STORAGE_KEYS.legacyLangCache); // v3: "yt-af-lang"
    return LOCALES[cached] ? cached : null;
  } catch { return null; }
}

let dirRoot = null;
function applyDir() {
  const root = dirRoot || document.documentElement;
  root.setAttribute("dir", LOCALES[lang].dir);
  root.setAttribute("lang", lang);
}

const emit = () => { for (const listener of listeners) listener(lang); };

export function initI18n(root = null) {
  dirRoot = root;
  ready ||= (async () => {
    const settings = await initSettings();
    lang = LOCALES[settings.lang] ? settings.lang : (readLegacyCache() || detectLang());
    applyDir();
    watchSettings(next => {
      if (LOCALES[next.lang] && next.lang !== lang) { lang = next.lang; applyDir(); emit(); }
    });
    return lang;
  })();
  return ready;
}

export async function setLang(code) {
  if (!LOCALES[code] || code === lang) return;
  lang = code; applyDir(); emit();
  await saveSettings({ lang: code });
  try { localStorage.removeItem(STORAGE_KEYS.legacyLangCache); } catch {}
}

/** Komponen berlangganan → re-render dengan t() baru. Mengembalikan unsubscribe. */
export function onChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}