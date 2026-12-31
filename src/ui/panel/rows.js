import { escapeHtml } from "../../core/utils/text.js";
import { formatBytes } from "../../core/utils/format.js";
import { friendlyCodec, codecLabel, qualityLabel } from "../../media/normalize.js";
import { I_DL, I_COPY, I_OPEN } from "../icons.js";
import { t } from "../i18n/index.js";
import { openDropdown, dropdownOpen, dropdownElements } from "../components/dropdown.js";
import { sel, lists, sortFor } from "./selection.js";
import { runAction, mergeGo } from "./actions.js";

const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
const SUB_FORMATS = [["srt", "SRT"], ["vtt", "VTT"], ["txt", "TXT"], ["xml", "XML"]];
const MM_SECS = [["sec.muxed", ["merge", "muxed"]], ["sec.video", ["video"]], ["sec.audio", ["audio"]], ["sec.subtitle", ["sub"]], ["sec.image", ["thumb"]]];

let tbl = null, cur = null, getMedia = () => null, getUi = () => ({});
const mmRows = {}, mmSecs = {};
let lastMedia = null, emptyEl = null;

const labelOf = e => e ? qualityLabel({ kind: e.kind, ...e.quality }) : "";
const sourceMark = s => !s?.url ? "🔒" : s.flags?.throttled ? "🐌" : "";
const esc = escapeHtml;

const mmDD = (row, kind, lbl) => `<span class="ytaf-selwrap"><button type="button" class="ytaf-sel ytaf-ddbtn" data-mm="${row}:${kind}" aria-haspopup="listbox" aria-expanded="false"><span class="ytaf-ddlbl">${esc(lbl)}</span></button></span>`;
const mmIB = (row, kind, ico, tip) => `<button type="button" class="ytaf-ib" data-mm="${row}:${kind}" title="${esc(tip)}">${ico}</button>`;

function mmRowEl(row) {
  const el = document.createElement("div");
  el.className = "ytaf-row ytaf-mm";
  el.dataset.mmRow = row;
  const sels = row === "merge" ? mmDD("merge", "v", "Video") + mmDD("merge", "a", "Audio") + mmDD("merge", "s", "Subtitle") + mmDD("merge", "t", "Thumbnail")
    : row === "sub" ? mmDD("sub", "lang", t("row.language")) + mmDD("sub", "fmt", "SRT")
    : row === "thumb" ? mmDD("thumb", "q", t("row.quality"))
    : mmDD(row, "q", row === "audio" ? "Audio" : t("row.quality")) + mmDD(row, "src", t("row.source"));
  const acts = row === "merge" ? mmIB("merge", "go", I_DL, t("merge.go"))
    : mmIB(row, "copy", I_COPY, t("action.copyUrl")) + mmIB(row, "open", I_OPEN, t("action.openInTab")) + mmIB(row, "dl", I_DL, t("action.download"));
  el.innerHTML =
    '<div class="ytaf-info">' +
      '<div class="ytaf-meta ytaf-mmtitle"></div>' +
      '<div class="ytaf-mm-sels">' + sels + '</div>' +
      '<div class="ytaf-meta"></div>' +
    '</div>' +
    '<div class="ytaf-act">' + acts + '</div>';
  el.addEventListener("click", ev => {
    const b = ev.target.closest("[data-mm]"); if (!b || !el.contains(b)) return;
    const [r, kind] = b.dataset.mm.split(":");
    if (kind === "go") return mergeGo();
    if (kind === "copy" || kind === "open" || kind === "dl") return runAction(r, kind);
    openSelect(r, kind, b);
  });
  el.addEventListener("keydown", ev => {
    const b = ev.target.closest?.(".ytaf-ddbtn"); if (!b) return;
    if (ev.key !== "ArrowDown" && ev.key !== "ArrowUp") return;
    ev.preventDefault();
    const [ddEl, ddBtn] = dropdownElements();
    if (dropdownOpen() && ddBtn === b) { ddEl?.focus({ preventScroll: true }); return; }
    const [r, kind] = b.dataset.mm.split(":");
    openSelect(r, kind, b);
  });
  return el;
}

export function initRows(container, { media, ui, cur: curEl }) {
  getMedia = media; getUi = ui; tbl = container; cur = curEl;
  for (const r of ["merge", "muxed", "video", "audio", "sub", "thumb"]) mmRows[r] = mmRowEl(r);
  for (const [labelKey, rows] of MM_SECS) {
    const sec = document.createElement("section");
    sec.className = "ytaf-sec";
    sec.dataset.label = t(labelKey);
    sec.innerHTML = `<h3>${esc(t(labelKey))} <b>0</b></h3>`;
    for (const r of rows) sec.appendChild(mmRows[r]);
    mmSecs[labelKey] = sec;
  }
  emptyEl = document.createElement("div");
  emptyEl.className = "ytaf-empty";
  emptyEl.textContent = t("panel.empty");
  tbl.addEventListener("scroll", updateCur, { passive: true });
  tbl.addEventListener("click", ev => {
    const b = ev.target.closest("[data-fmt]"); if (!b || !tbl.contains(b)) return;
    const { fmt, key, act } = b.dataset;
    if (act === "src" || act === "sfmt") return openFormatSelect(b);
    if (fmt === "sub") sel.sub = key;
    else if (fmt === "thumb") sel.thumb = key;
    else sel[fmt] = key;
    runAction(fmt, act);
  });
}

/* ---------- dropdown selektor mm (gaya v3 mmOpen) ---------- */
function openSelect(row, kind, anchor) {
  const media = getMedia(); if (!media) return;
  const ui = getUi(); const L = lists(media);
  const match = text => !ui.q || String(text).toLowerCase().includes(ui.q);
  let multi = false;

  const qualityOptions = (arr, selectedKey, set) => sortFor(ui.sort, arr)
    .filter(e => match(labelOf(e) + " " + codecLabel(e) + " " + (e.track.label || "")))
    .map(e => ({
      key: e.key,
      label: labelOf(e) + " · " + friendlyCodec(e.kind === "audio" ? e.codecs.audio : e.codecs.video) + (e.extra.itag ? " · #" + e.extra.itag : "") + (e.track.label ? " · " + e.track.label + (e.track.isDefault ? " ★" : "") : ""),
      mark: formatBytes(e.bytes),
      selected: set ? set.has(e.key) : e.key === selectedKey
    }));
  const subOptions = (selectedKey, set) => {
    const orig = L.subOptions.filter(o => !o.tl && match(o.name)), tl = L.subOptions.filter(o => o.tl && match(o.name));
    const item = o => ({ key: o.key, label: o.name + (o.lang ? " (" + o.lang + ")" : ""), mark: o.kind === "asr" ? "ASR" : o.tl ? "auto" : "", selected: set ? set.has(o.key) : o.key === selectedKey });
    return [
      ...(orig.length ? [{ group: true, label: t("sub.origGroup"), keys: orig.map(o => o.key), part: set && orig.some(o => set.has(o.key)) && !orig.every(o => set.has(o.key)), selected: set ? orig.every(o => set.has(o.key)) : false }] : []),
      ...orig.map(item),
      ...(tl.length ? [{ group: true, label: t("sub.autoGroup"), keys: tl.map(o => o.key), part: set && tl.some(o => set.has(o.key)) && !tl.every(o => set.has(o.key)), selected: set ? tl.every(o => set.has(o.key)) : false }] : []),
      ...tl.map(item)
    ];
  };

  const build = () => {
    if (kind === "q" && row !== "thumb") return qualityOptions(L[row], sel[row]);
    if (kind === "src") {
      const entry = L[row].find(e => e.key === sel[row]);
      return (entry?.sources || []).map(s => ({ key: s.id, label: s.label + " " + sourceMark(s), mark: s.flags?.cipher ? "cipher" : "", selected: s.id === sel.source[row], disabled: !s.url && s.flags?.cipher }));
    }
    if (kind === "v") return qualityOptions(L.video, sel.mergeVideo);
    if (kind === "a") { multi = true; return qualityOptions(L.mergeAudios, null, sel.mergeAudios); }
    if (kind === "s") { multi = true; return subOptions(null, sel.mergeSubs); }
    if (kind === "t") return [{ key: "", label: t("row.thumbnail") + " —", selected: !sel.mergeThumb }]
      .concat(L.thumbs.filter(x => x.container === "jpg" && match(x.quality.label)).map(x => ({ key: x.key, label: x.quality.label, mark: x.extra.available === false ? "404" : "JPG", disabled: x.extra.available === false, selected: x.key === sel.mergeThumb })));
    if (kind === "lang") return subOptions(sel.sub);
    if (kind === "fmt") return SUB_FORMATS.map(([value, label]) => ({ key: value, label, selected: value === sel.subFmt }));
    if (kind === "q" && row === "thumb") return L.thumbs.filter(x => match(x.quality.label)).map(x => ({ key: x.key, label: x.quality.label, mark: x.extra.available === false ? "404" : "", disabled: x.extra.available === false, selected: x.key === sel.thumb }));
    return [];
  };

  const toggle = (set, key) => set.has(key) ? set.delete(key) : set.add(key);
  const onPick = opt => {
    if (opt.group) {
      const all = opt.keys.every(k => sel.mergeSubs.has(k));
      for (const k of opt.keys) all ? sel.mergeSubs.delete(k) : sel.mergeSubs.add(k);
    }
    else if (kind === "q" && row !== "thumb") sel[row] = opt.key;
    else if (kind === "src") sel.source[row] = opt.key;
    else if (kind === "v") sel.mergeVideo = opt.key;
    else if (kind === "a") toggle(sel.mergeAudios, opt.key);
    else if (kind === "s") toggle(sel.mergeSubs, opt.key);
    else if (kind === "t") sel.mergeThumb = opt.key;
    else if (kind === "lang") sel.sub = opt.key;
    else if (kind === "fmt") sel.subFmt = opt.key;
    else if (kind === "q" && row === "thumb") sel.thumb = opt.key;
    updateRows();
  };
  let options = build();
  if (!options.length) options = [{ key: "", label: "—", disabled: true }];
  openDropdown(anchor, { options, multi, onPick, refresh: build });
}

/* ---------- baris per-format (gaya v3 rowHtml/subRowHtml) ---------- */
const animAttr = (i, anim) => anim ? ` ytaf-anim" style="animation-delay:${Math.min(i * 22, 360)}ms` : "";

function formatRow(e, kind, i, anim) {
  const el = document.createElement("div");
  el.className = "ytaf-row" + (anim ? " ytaf-anim" : "");
  if (anim) el.style.animationDelay = Math.min(i * 22, 360) + "ms";
  const track = e.track?.label ? `<span class="ytaf-badge">${esc(e.track.label)}${e.track.isDefault ? " ★" : ""}</span>` : "";
  const meta = [codecLabel(e), e.container || "?", e.extra.itag ? "#" + e.extra.itag : "", formatBytes(e.bytes)].filter(Boolean).join(" · ");
  const src = (e.sources || []).find(s => s.id === sel.source[kind]) || (e.sources || [])[0];
  const lbl = src ? esc(src.label) + (sourceMark(src) ? " " + sourceMark(src) : "") : "?";
  el.innerHTML =
    `<div class="ytaf-info"><div class="ytaf-q"><span class="ytaf-num">${esc(labelOf(e))}</span>${track}</div><div class="ytaf-meta">${esc(meta)}</div></div>` +
    `<span class="ytaf-selwrap ytaf-srcwrap"><button type="button" class="ytaf-sel ytaf-src ytaf-ddbtn" data-fmt="${kind}" data-key="${esc(e.key)}" data-act="src" title="${esc(t("row.source"))}" aria-haspopup="listbox" aria-expanded="false"><span class="ytaf-ddlbl">${lbl}</span></button></span>` +
    `<div class="ytaf-act"><button class="ytaf-ib" data-fmt="${kind}" data-key="${esc(e.key)}" data-act="dl" title="${esc(t("action.download"))}">${I_DL}</button>` +
    `<button class="ytaf-ib" data-fmt="${kind}" data-key="${esc(e.key)}" data-act="copy" title="${esc(t("action.copyUrl"))}">${I_COPY}</button>` +
    `<button class="ytaf-ib" data-fmt="${kind}" data-key="${esc(e.key)}" data-act="open" title="${esc(t("action.openInTab"))}">${I_OPEN}</button></div>`;
  return el;
}

function subRow(o, i, anim) {
  const el = document.createElement("div");
  el.className = "ytaf-row" + (anim ? " ytaf-anim" : "");
  if (anim) el.style.animationDelay = Math.min(i * 22, 360) + "ms";
  const badge = o.tl ? esc(o.lang) + " · auto" : esc(o.lang || "") + (o.kind === "asr" ? " · auto" : "");
  const meta = o.tl ? [t("sub.auto"), o.src?.name || ""].filter(Boolean).join(" · ")
    : [t("sec.subtitle"), o.kind === "asr" ? t("sub.asr") : t("sub.original")].join(" · ");
  const fmtLbl = (SUB_FORMATS.find(([v]) => v === sel.subFmt) || SUB_FORMATS[0])[1];
  el.innerHTML =
    `<div class="ytaf-info"><div class="ytaf-q"><span class="ytaf-num">${esc(o.name)}</span><span class="ytaf-badge">${badge}</span></div><div class="ytaf-meta">${esc(meta)}</div></div>` +
    `<span class="ytaf-selwrap ytaf-srcwrap"><button type="button" class="ytaf-sel ytaf-src ytaf-ddbtn" data-fmt="sub" data-key="${esc(o.key)}" data-act="sfmt" title="${esc(t("row.subFormat"))}" aria-haspopup="listbox" aria-expanded="false"><span class="ytaf-ddlbl">${esc(fmtLbl)}</span></button></span>` +
    `<div class="ytaf-act"><button class="ytaf-ib" data-fmt="sub" data-key="${esc(o.key)}" data-act="dl" title="${esc(t("action.download"))}">${I_DL}</button>` +
    `<button class="ytaf-ib" data-fmt="sub" data-key="${esc(o.key)}" data-act="copy" title="${esc(t("action.copyUrl"))}">${I_COPY}</button>` +
    `<button class="ytaf-ib" data-fmt="sub" data-key="${esc(o.key)}" data-act="open" title="${esc(t("action.openInTab"))}">${I_OPEN}</button></div>`;
  return el;
}

function thumbRow(e, i, anim) {
  const el = document.createElement("div");
  el.className = "ytaf-row" + (anim ? " ytaf-anim" : "");
  if (anim) el.style.animationDelay = Math.min(i * 22, 360) + "ms";
  const meta = [e.container?.toUpperCase(), formatBytes(e.bytes), e.extra.available === false ? "404" : ""].filter(Boolean).join(" · ");
  el.innerHTML =
    `<div class="ytaf-info"><div class="ytaf-q"><span class="ytaf-num">${esc(e.quality.label)}</span></div><div class="ytaf-meta">${esc(meta)}</div></div>` +
    `<div class="ytaf-act"><button class="ytaf-ib" data-fmt="thumb" data-key="${esc(e.key)}" data-act="dl"${e.extra.available === false ? " disabled" : ""} title="${esc(t("action.download"))}">${I_DL}</button>` +
    `<button class="ytaf-ib" data-fmt="thumb" data-key="${esc(e.key)}" data-act="copy" title="${esc(t("action.copyUrl"))}">${I_COPY}</button>` +
    `<button class="ytaf-ib" data-fmt="thumb" data-key="${esc(e.key)}" data-act="open" title="${esc(t("action.openInTab"))}">${I_OPEN}</button></div>`;
  return el;
}

function openFormatSelect(b) {
  const media = getMedia(); if (!media) return;
  const L = lists(media);
  const { fmt, key, act } = b.dataset;
  if (act === "sfmt") {
    const build = () => SUB_FORMATS.map(([value, label]) => ({ key: value, label, selected: value === sel.subFmt }));
    openDropdown(b, { options: build(), onPick: opt => { sel.sub = key; sel.subFmt = opt.key; updateRows(); }, refresh: build });
    return;
  }
  const entry = L[fmt].find(e => e.key === key);
  const build = () => (entry?.sources || []).map(s => ({ key: s.id, label: s.label + " " + sourceMark(s), selected: s.id === sel.source[fmt], disabled: !s.url && s.flags?.cipher }));
  const options = build();
  if (!options.length) return;
  openDropdown(b, { options, onPick: opt => { sel[fmt] = key; sel.source[fmt] = opt.key; updateRows(); }, refresh: build });
}

function section(label, count) {
  const sec = document.createElement("section");
  sec.className = "ytaf-sec";
  sec.dataset.label = label; sec.dataset.count = count;
  sec.innerHTML = `<h3>${esc(label)} <span>${count}</span></h3>`;
  return sec;
}

/* ---------- render utama ---------- */
export function updateRows() {
  const media = getMedia();
  const ui = getUi();
  const L = lists(media);
  const anim = !RM && media && media !== lastMedia;
  lastMedia = media;
  tbl.innerHTML = "";
  if (!media || !media.entries.length) { tbl.appendChild(emptyEl); updateCur(); return; }

  const match = text => !ui.q || String(text).toLowerCase().includes(ui.q);
  const visible = {
    merge: (ui.filter === "all" || ui.filter === "muxed") && !ui.q && L.video.length && L.mergeAudios.length,
    muxed: (ui.filter === "all" || ui.filter === "muxed") && L.muxed.some(e => match(labelOf(e))),
    video: (ui.filter === "all" || ui.filter === "video") && L.video.some(e => match(labelOf(e))),
    audio: (ui.filter === "all" || ui.filter === "audio") && L.audio.some(e => match(labelOf(e) + (e.track.label || ""))),
    sub: (ui.filter === "all" || ui.filter === "subtitle") && L.subOptions.some(o => match(o.name)),
    thumb: (ui.filter === "all" || ui.filter === "image") && L.thumbs.some(e => match(e.quality.label))
  };

  let any = false;
  for (const [labelKey, rows] of MM_SECS) {
    const sec = mmSecs[labelKey];
    let n = 0;
    for (const r of rows) { mmRows[r].hidden = !visible[r]; if (visible[r]) n++; }
    sec.hidden = !n;
    sec.dataset.count = n;
    sec.querySelector("h3 b").textContent = n;
    if (n) { tbl.appendChild(sec); any = true; }
  }
  for (const r of ["merge", "muxed", "video", "audio", "sub", "thumb"]) {
    mmRows[r].querySelector(".ytaf-mmtitle").textContent = media.title || "";
    mmRows[r].querySelector(".ytaf-mmtitle").title = media.title || "";
  }

  /* label & meta baris mm */
  const setLabel = (row, kind, text) => { const b = mmRows[row].querySelector(`[data-mm="${row}:${kind}"] .ytaf-ddlbl`); if (b) b.textContent = text; };
  const setMeta = (row, text, title = "") => { const el = mmRows[row].querySelector(".ytaf-meta:not(.ytaf-mmtitle)"); el.textContent = text; el.title = title || text; };

  const mergeVideo = L.video.find(e => e.key === sel.mergeVideo);
  const mergeAudios = L.mergeAudios.filter(e => sel.mergeAudios.has(e.key));
  const mergeThumb = L.thumbs.find(e => e.key === sel.mergeThumb);
  setLabel("merge", "v", mergeVideo ? "Video · " + labelOf(mergeVideo) : "Video");
  setLabel("merge", "a", mergeAudios.length ? "Audio · " + mergeAudios.length : "Audio");
  setLabel("merge", "s", sel.mergeSubs.size ? "Subtitle · " + sel.mergeSubs.size : "Subtitle");
  setLabel("merge", "t", mergeThumb ? "Thumbnail · " + mergeThumb.quality.label : "Thumbnail");
  mmRows.merge.querySelector('[data-mm="merge:s"]').closest(".ytaf-selwrap").hidden = !L.subOptions.length;
  mmRows.merge.querySelector('[data-mm="merge:t"]').closest(".ytaf-selwrap").hidden = !L.thumbs.length;
  const mergeBytes = (mergeVideo?.bytes || 0) + mergeAudios.reduce((s, a) => s + (a.bytes || 0), 0);
  setMeta("merge", media.isLive ? t("toast.live")
    : mergeVideo && mergeAudios.length
      ? "≈ " + formatBytes(mergeBytes) + " · " + mergeAudios.length + " audio · " + sel.mergeSubs.size + " subtitle · " + friendlyCodec(mergeVideo.codecs.video) + " → MP4"
      : t("merge.hint"), t("merge.note"));
  mmRows.merge.querySelector('[data-mm="merge:go"]').disabled = !(mergeVideo && mergeAudios.length && !media.isLive);

  for (const row of ["muxed", "video", "audio"]) {
    const entry = L[row].find(e => e.key === sel[row]);
    setLabel(row, "q", entry ? labelOf(entry) + (row === "audio" && entry.track.label ? " · " + entry.track.label : "") : t("row.quality"));
    const source = (entry?.sources || []).find(s => s.id === sel.source[row]);
    if (source) setLabel(row, "src", source.label + " " + sourceMark(source));
    setMeta(row, !entry ? t(row === "audio" ? "pick.audio" : "pick.quality")
      : media.isLive ? t("toast.live")
      : codecLabel(entry) + " · ≈ " + formatBytes(entry.bytes) + (entry.extra.itag ? " · #" + entry.extra.itag : ""));
    for (const b of mmRows[row].querySelectorAll("[data-mm]")) if (!b.dataset.mm.endsWith(":q") && !b.dataset.mm.endsWith(":src")) b.disabled = !entry || media.isLive;
  }
  const subOption = L.subOptions.find(o => o.key === sel.sub);
  setLabel("sub", "lang", subOption ? subOption.name : t("row.language"));
  setLabel("sub", "fmt", (SUB_FORMATS.find(([v]) => v === sel.subFmt) || ["", "SRT"])[1]);
  setMeta("sub", !subOption ? t("pick.lang") : (subOption.tl ? t("sub.auto") : subOption.kind === "asr" ? t("sub.asr") : t("sub.original")) + " · " + sel.subFmt.toUpperCase());
  for (const b of mmRows.sub.querySelectorAll("[data-mm]")) if (!b.dataset.mm.endsWith(":lang") && !b.dataset.mm.endsWith(":fmt")) b.disabled = !subOption;
  const thumb = L.thumbs.find(e => e.key === sel.thumb);
  setLabel("thumb", "q", thumb ? thumb.quality.label + (thumb.extra.available === false ? " (404)" : "") : t("row.quality"));
  setMeta("thumb", !thumb ? t("pick.thumb") : thumb.extra.available === false ? t("thumb.missing") : thumb.quality.label + " · " + thumb.container.toUpperCase());
  for (const b of mmRows.thumb.querySelectorAll("[data-mm]")) if (!b.dataset.mm.endsWith(":q")) b.disabled = !thumb || thumb.extra.available === false;

  /* daftar per-format di bawah selektor (v3 renderList) */
  let idx = 0;
  for (const [kind, labelKey] of [["muxed", "sec.muxed"], ["video", "sec.video"], ["audio", "sec.audio"]]) {
    if (ui.filter !== "all" && ui.filter !== kind) continue;
    const rows = sortFor(ui.sort, L[kind]).filter(e => match(labelOf(e) + " " + codecLabel(e) + " " + (e.track.label || "")));
    if (!rows.length) continue;
    const sec = section(t(labelKey), rows.length);
    for (const e of rows) sec.appendChild(formatRow(e, kind, idx++, anim));
    tbl.appendChild(sec); any = true;
  }
  if (ui.filter === "all" || ui.filter === "subtitle") {
    const rows = L.subOptions.filter(o => match(o.name));
    if (rows.length) {
      const sec = section(t("sec.subtitle"), rows.length);
      for (const o of rows) sec.appendChild(subRow(o, idx++, anim));
      tbl.appendChild(sec); any = true;
    }
  }
  if (ui.filter === "all" || ui.filter === "image") {
    const rows = L.thumbs.filter(e => match(e.quality.label));
    if (rows.length) {
      const sec = section(t("sec.image"), rows.length);
      for (const e of rows) sec.appendChild(thumbRow(e, idx++, anim));
      tbl.appendChild(sec); any = true;
    }
  }
  if (!any) tbl.appendChild(emptyEl);
  updateCur();
}

/* ---------- header seksi berjalan (v3 updateCur) ---------- */
export function updateCur() {
  if (!tbl || !cur) return;
  const secs = tbl.querySelectorAll(".ytaf-sec:not([hidden])");
  if (!secs.length) { cur.hidden = true; cur.dataset.key = ""; return; }
  cur.hidden = false;
  const top = tbl.getBoundingClientRect().top;
  let active = secs[0];
  for (const s of secs) {
    const h = s.querySelector("h3");
    const edge = (h && h.offsetHeight ? h : s).getBoundingClientRect().bottom;
    if (edge <= top + 1) active = s; else break;
  }
  const key = active.dataset.label + "|" + active.dataset.count;
  if (cur.dataset.key === key) return;
  cur.dataset.key = key;
  cur.innerHTML = esc(active.dataset.label) + " <span>" + active.dataset.count + "</span>";
  cur.classList.remove("ytaf-swap"); void cur.offsetWidth; cur.classList.add("ytaf-swap");
}