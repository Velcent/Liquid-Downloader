import { logoSvg } from "./brand.js";

export const grad = id => `<defs><linearGradient id="${id}" x1="3" y1="4" x2="21" y2="21" gradientUnits="userSpaceOnUse"><stop style="stop-color:var(--acc)"/><stop offset="1" style="stop-color:var(--acc2)"/></linearGradient></defs>`;
const ico = s => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${s}</svg>`;

/* --- set panel v3 (gradien) --- */
export const I_LOGO = logoSvg({});
export const I_THEME = `<svg viewBox="0 0 24 24" fill="none">${grad("ytg-t")}<path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" stroke="url(#ytg-t)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="13.5" cy="6.5" r="1.1" style="fill:var(--acc)"/><circle cx="17.5" cy="10.5" r="1.1" style="fill:var(--acc2)"/><circle cx="8.5" cy="7.5" r="1.1" style="fill:var(--acc2)"/><circle cx="6.5" cy="12.5" r="1.1" style="fill:var(--acc)"/></svg>`;
export const I_REFRESH = `<svg viewBox="0 0 24 24" fill="none">${grad("ytg-r")}<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" stroke="url(#ytg-r)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M21 3v5h-5" stroke="url(#ytg-r)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
export const I_LANG = `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">${grad("ytg-lang")}<path d="M13.8 4.2H6.6a3.4 3.4 0 0 0-3.4 3.4v5.2a3.4 3.4 0 0 0 3.4 3.4h1v2.9c0 .55.64.85 1.06.5l3.94-3.4h4.8a3.4 3.4 0 0 0 3.4-3.4v-2.6" stroke="url(#ytg-lang)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M9.3 13.4 12 7.4l2.7 6M10.2 11.4h3.6" stroke="url(#ytg-lang)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M18.4 2.2 19.5 4.3 21.6 5.4 19.5 6.5 18.4 8.6 17.3 6.5 15.2 5.4 17.3 4.3Z" fill="url(#ytg-lang)"/></svg>`;
export const I_GEAR = `<svg viewBox="0 0 24 24" fill="none" stroke="url(#ytg-g)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${grad("ytg-g")}<circle cx="12" cy="12" r="3.1"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`;
export const I_FILTER = `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">${grad("ytg-f")}<path d="M4.5 5.5h15l-5.8 6.8v5.2l-3.4 1.9v-7.1Z" stroke="url(#ytg-f)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
export const I_SORT = `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">${grad("ytg-s")}<path d="M4 6h11M4 12h8M4 18h5" stroke="url(#ytg-s)" stroke-width="1.6" stroke-linecap="round"/><path d="M18.5 8v10m0 0 3-3m-3 3-3-3" stroke="url(#ytg-s)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/* --- set currentColor v3 (popup I + panel I_*) --- */
export const I_DL = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v10m0 0 4-4m-4 4-4-4"/><path d="M4 16.5v1A3.5 3.5 0 0 0 7.5 21h9a3.5 3.5 0 0 0 3.5-3.5v-1"/></svg>`;
export const I_COPY = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="3"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
export const I_OPEN = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>`;
export const I_FOLDER = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>`;
export const I_CLOSE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>`;
export const I_CHECK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5.5 5.5L20 6.5"/></svg>`;
export const I_PAUSE = `<svg viewBox="0 0 24 24" fill="currentColor"><rect x="7" y="5" width="3.6" height="14" rx="1.8"/><rect x="13.4" y="5" width="3.6" height="14" rx="1.8"/></svg>`;
export const I_PLAY = `<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M8.2 5.6v12.8L18.6 12Z"/></svg>`;
export const I_TRASH = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9.5 7V5.6A1.6 1.6 0 0 1 11.1 4h1.8a1.6 1.6 0 0 1 1.6 1.6V7"/><path d="m6.3 7 .8 11.3a2 2 0 0 0 2 1.9h5.8a2 2 0 0 0 2-1.9L17.7 7"/><path d="M10 11.2v5M14 11.2v5"/></svg>`;
export const I_POWER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 3.5v7.5"/><path d="M7.2 6.2a7.5 7.5 0 1 0 9.6 0"/></svg>';
export const I_YT = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21.6 7.2a2.8 2.8 0 0 0-2-2C17.9 4.8 12 4.8 12 4.8s-5.9 0-7.6.4a2.8 2.8 0 0 0-2 2A29 29 0 0 0 2 12a29 29 0 0 0 .4 4.8 2.8 2.8 0 0 0 2 2c1.7.4 7.6.4 7.6.4s5.9 0 7.6-.4a2.8 2.8 0 0 0 2-2A29 29 0 0 0 22 12a29 29 0 0 0-.4-4.8zM10 15.2V8.8l5.2 3.2z"/></svg>';
export const I_MINUS = ico('<path d="M5 12h14"/>');
export const I_TAB_FMT = ico('<rect x="3.5" y="4.5" width="3" height="3" rx="1"/><rect x="3.5" y="10.5" width="3" height="3" rx="1"/><rect x="3.5" y="16.5" width="3" height="3" rx="1"/><path d="M10 6h10.5M10 12h7.5M10 18h9"/>');

/* ikon popup v3 (currentColor, tanpa gradien) */
const P_THEME = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.9 0 1.6-.7 1.6-1.7 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1a1.6 1.6 0 0 1 1.6-1.7h2c3 0 5.5-2.5 5.5-5.5C22 6 17.5 2 12 2z"/><circle cx="13.5" cy="6.5" r="1.1" fill="currentColor"/><circle cx="17.5" cy="10.5" r="1.1" fill="currentColor"/><circle cx="8.5" cy="7.5" r="1.1" fill="currentColor"/></svg>';
const P_LANG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M13.8 4.2H6.6a3.4 3.4 0 0 0-3.4 3.4v5.2a3.4 3.4 0 0 0 3.4 3.4h1v2.9c0 .55.64.85 1.06.5l3.94-3.4h4.8a3.4 3.4 0 0 0 3.4-3.4v-2.6"/><path d="M9.3 13.4 12 7.4l2.7 6M10.2 11.4h3.6" stroke-width="1.5"/><path d="M18.4 2.2 19.5 4.3 21.6 5.4 19.5 6.5 18.4 8.6 17.3 6.5 15.2 5.4 17.3 4.3Z" fill="currentColor" stroke="none"/></svg>';
const P_GEAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.1"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';

export const I_K_ALL = ico('<rect x="4" y="4" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2"/>');
export const I_K_VID = ico('<rect x="3.5" y="5" width="17" height="14" rx="3.5"/><path d="M10.2 9.4v5.2l4.6-2.6Z" fill="currentColor" stroke="none"/>');
export const I_K_AUD = ico('<path d="M9.5 17.5V6.8l9-2v10.7"/><circle cx="7" cy="17.5" r="2.5"/><circle cx="16" cy="15.5" r="2.5"/>');
export const I_K_MUX = ico('<rect x="3" y="5" width="12.5" height="11.5" rx="3"/><path d="M7.4 8.4v4.7l4.1-2.35Z" fill="currentColor" stroke="none"/><path d="M20.6 15.6V6.4l-3.6.9"/><circle cx="18.8" cy="15.9" r="1.8"/>');
export const I_K_SUB = ico('<rect x="3" y="5.5" width="18" height="13" rx="3.5"/><path d="M10.6 10.4c-.5-.6-1.2-.9-2-.9-1.5 0-2.6 1.1-2.6 2.5s1.1 2.5 2.6 2.5c.8 0 1.5-.3 2-.9M17.9 10.4c-.5-.6-1.2-.9-2-.9-1.5 0-2.6 1.1-2.6 2.5s1.1 2.5 2.6 2.5c.8 0 1.5-.3 2-.9"/>');
export const I_K_THUMB = ico('<rect x="3.5" y="5" width="17" height="14" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="M3.5 16.5 8.5 12.5l3.5 3 3.5-4 5 5"/>');
export const I_S_QUA = ico('<path d="M10.5 5.5 12 9.5l4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5Z"/><path d="M18 4v4M20 6h-4"/><path d="M17.5 16.5v3M19 18h-3"/>');
export const I_S_SIZ = ico('<ellipse cx="12" cy="6" rx="7.5" ry="2.8"/><path d="M4.5 6v12c0 1.55 3.36 2.8 7.5 2.8s7.5-1.25 7.5-2.8V6"/><path d="M4.5 12c0 1.55 3.36 2.8 7.5 2.8s7.5-1.25 7.5-2.8"/>');
export const I_S_BIT = ico('<path d="M4.5 18.5a9 9 0 1 1 15 0"/><path d="M12 14.5 15.8 9.6"/><circle cx="12" cy="14.5" r="1.5"/>');
export const I_S_TAG = ico('<path d="M9.5 4.5 7.5 19.5M16.5 4.5l-2 15M4.5 9h15.5M3.5 15h15.5"/>');

export const KIND_ICO = { all: I_K_ALL, muxed: I_K_MUX, video: I_K_VID, audio: I_K_AUD, subtitle: I_K_SUB, image: I_K_THUMB };
export const SORT_ICO = { quality: I_S_QUA, size: I_S_SIZ, bitrate: I_S_BIT, itag: I_S_TAG };

export const sizeIco = m => {
  const r = { s: 2.5, m: 4, l: 5.5 }[m] || 4, x = 12 - r, w = r * 2;
  return `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">${grad("ytg-sz")}<rect x="3.5" y="3.5" width="17" height="17" rx="4.5" stroke="url(#ytg-sz)" stroke-width="1.6"/><rect x="${x}" y="${x}" width="${w}" height="${w}" rx="${r > 4 ? 2.5 : 1.6}" fill="url(#ytg-sz)" opacity=".92"/></svg>`;
};

/** Kompatibilitas API lama icon(name) — dipakai actions/entry lain. */
const MAP = {
  download: I_DL, dl: I_DL, copy: I_COPY, openExternal: I_OPEN, open: I_OPEN,
  folder: I_FOLDER, trash: I_TRASH, close: I_CLOSE, check: I_CHECK,
  pause: I_PAUSE, play: I_PLAY, palette: P_THEME, theme: P_THEME,
  language: P_LANG, lang: P_LANG, settings: P_GEAR, gear: P_GEAR,
  refresh: I_REFRESH, power: I_POWER, yt: I_YT, globe: I_YT,
  video: I_TAB_FMT, sort: I_SORT, filter: I_FILTER, minus: I_MINUS
};
export const icon = name => MAP[name] || I_DL;