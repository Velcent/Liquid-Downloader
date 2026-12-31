import { escapeHtml } from "../../core/utils/text.js";
import { formatBytes } from "../../core/utils/format.js";
import { friendlyCodec, codecLabel, qualityLabel } from "../../media/normalize.js";
import { icon } from "../icons.js";
import { t } from "../i18n/index.js";
import { openDropdown } from "../components/dropdown.js";
import { sel, lists, sortFor } from "./selection.js";
import { runAction, mergeGo } from "./actions.js";

const ROWS = ["merge", "muxed", "video", "audio", "sub", "thumb"];
const SECTIONS = [["merge", "sec.merge"], ["muxed", "sec.muxed"], ["video", "sec.video"], ["audio", "sec.audio"], ["sub", "sec.subtitle"], ["thumb", "sec.image"]];
const SUB_FORMATS = [["srt", "SRT"], ["vtt", "VTT"], ["txt", "TXT"], ["xml", "XML"]];

let root = null, rowEls = {}, secEls = {}, emptyEl = null, getMedia = () => null, getUi = () => ({});

const labelOf = entry => entry ? qualityLabel({ kind: entry.kind, ...entry.quality }) : "";
const sourceMark = source => !source?.url ? "🔒" : source.flags?.throttled ? "🐌" : "";

function selectButton(row, kind, label) {
  return `<span class="ld-selwrap"><button type="button" class="ld-ddbtn" data-row="${row}" data-sel="${kind}"><span>${escapeHtml(label)}</span>${icon("close").replace('viewBox="0 0 24 24"', 'viewBox="0 0 24 24" class="ld-caret"')}</button></span>`;
}
function actionButtons(row) {
  if (row === "merge") return `<button type="button" class="ld-ib ld-go" data-row="merge" data-act="go" title="${escapeHtml(t("merge.go"))}">${icon("download")}</button>`;
  return `<button type="button" class="ld-ib" data-row="${row}" data-act="copy" title="${escapeHtml(t("action.copyUrl"))}">${icon("copy")}</button>
    <button type="button" class="ld-ib" data-row="${row}" data-act="open" title="${escapeHtml(t("action.openInTab"))}">${icon("openExternal")}</button>
    <button type="button" class="ld-ib ld-go" data-row="${row}" data-act="dl" title="${escapeHtml(t("action.download"))}">${icon("download")}</button>`;
}

export function initRows(container, { media: mediaGetter, ui: uiGetter }) {
  getMedia = mediaGetter; getUi = uiGetter;
  root = container;
  for (const [row, secKey] of SECTIONS) {
    const section = document.createElement("section");
    section.className = "ld-sec";
    section.innerHTML = `<h3>${escapeHtml(t(secKey))}<b>0</b></h3>`;
    const el = document.createElement("div");
    el.className = "ld-mrow";
    el.dataset.row = row;
    const selects =
      row === "merge" ? selectButton("merge", "v", "Video") + selectButton("merge", "a", "Audio") + selectButton("merge", "s", "Subtitle") + selectButton("merge", "t", "Thumbnail")
      : row === "sub" ? selectButton("sub", "lang", t("row.language")) + selectButton("sub", "fmt", "SRT")
      : row === "thumb" ? selectButton("thumb", "q", t("row.quality"))
      : selectButton(row, "q", t("row.quality")) + selectButton(row, "src", t("row.source"));
    el.innerHTML = `<div class="ld-pinfo"><div class="ld-ptitle"></div><div class="ld-psels">${selects}</div><div class="ld-pmeta"></div></div><div class="ld-pact">${actionButtons(row)}</div>`;
    section.appendChild(el);
    rowEls[row] = el; secEls[row] = section;
    el.addEventListener("click", event => {
      const button = event.target.closest("button");
      if (!button || !el.contains(button)) return;
      if (button.dataset.act === "go") return mergeGo();
      if (button.dataset.act) return runAction(button.dataset.row, button.dataset.act);
      if (button.dataset.sel) openSelect(button.dataset.row, button.dataset.sel, button);
    });
  }
  emptyEl = document.createElement("div");
  emptyEl.className = "ld-empty";
  emptyEl.innerHTML = icon("download") + `<div>${escapeHtml(t("panel.empty"))}</div>`;
}

function openSelect(row, kind, anchor) {
  const media = getMedia();
  if (!media) return;
  const ui = getUi();
  const L = lists(media);
  const match = text => !ui.q || String(text).toLowerCase().includes(ui.q);
  let options = [], multi = false, onPick = () => {};

  const qualityOptions = (arr, selectedKey) => sortFor(ui.sort, arr).filter(entry => match(labelOf(entry) + " " + codecLabel(entry) + " " + (entry.track.label || ""))).map(entry => ({
    key: entry.key, label: labelOf(entry) + (entry.track.label ? " · " + entry.track.label : ""),
    sub: codecLabel(entry) + " · " + formatBytes(entry.bytes),
    badge: entry.extra.itag ? "#" + entry.extra.itag : "", selected: entry.key === selectedKey
  }));

  if (kind === "q" && row !== "thumb") {
    options = qualityOptions(L[row], sel[row]);
    onPick = opt => { sel[row] = opt.key; updateRows(); };
  } else if (kind === "src") {
    const entry = L[row].find(item => item.key === sel[row]);
    options = (entry?.sources || []).map(source => ({
      key: source.id, label: source.label + " " + sourceMark(source),
      sub: source.flags?.cipher ? t("mark.cipher") : source.flags?.throttled ? t("mark.throttled") : "",
      selected: source.id === sel.source[row], disabled: !source.url && source.flags?.cipher
    }));
    onPick = opt => { sel.source[row] = opt.key; updateRows(); };
  } else if (kind === "v") {
    options = qualityOptions(L.video, sel.mergeVideo);
    onPick = opt => { sel.mergeVideo = opt.key; updateRows(); };
  } else if (kind === "a") {
    multi = true;
    options = qualityOptions(L.mergeAudios, null).map(opt => ({ ...opt, selected: sel.mergeAudios.has(opt.key) }));
    onPick = opt => { sel.mergeAudios.has(opt.key) ? sel.mergeAudios.delete(opt.key) : sel.mergeAudios.add(opt.key); updateRows(); };
  } else if (kind === "s") {
    multi = true;
    const orig = L.subOptions.filter(o => !o.tl && match(o.name)), tl = L.subOptions.filter(o => o.tl && match(o.name));
    options = [
      ...(orig.length ? [{ group: t("sub.origGroup") }] : []),
      ...orig.map(o => ({ key: o.key, label: o.name, sub: o.kind === "asr" ? t("sub.asr") : "", selected: sel.mergeSubs.has(o.key) })),
      ...(tl.length ? [{ group: t("sub.autoGroup") }] : []),
      ...tl.map(o => ({ key: o.key, label: o.name, sub: t("sub.auto"), selected: sel.mergeSubs.has(o.key) }))
    ];
    onPick = opt => { sel.mergeSubs.has(opt.key) ? sel.mergeSubs.delete(opt.key) : sel.mergeSubs.add(opt.key); updateRows(); };
  } else if (kind === "t") {
    options = L.thumbs.filter(tn => tn.container === "jpg" && match(tn.quality.label)).map(tn => ({
      key: tn.key, label: tn.quality.label, badge: tn.extra.available === false ? "404" : "",
      disabled: tn.extra.available === false, selected: tn.key === sel.mergeThumb
    }));
    onPick = opt => { sel.mergeThumb = sel.mergeThumb === opt.key ? "" : opt.key; updateRows(); };
  } else if (kind === "lang") {
    const orig = L.subOptions.filter(o => !o.tl && match(o.name)), tl = L.subOptions.filter(o => o.tl && match(o.name));
    options = [
      ...(orig.length ? [{ group: t("sub.origGroup") }] : []),
      ...orig.map(o => ({ key: o.key, label: o.name + (o.lang ? " (" + o.lang + ")" : ""), sub: o.kind === "asr" ? t("sub.asr") : t("sub.original"), selected: o.key === sel.sub })),
      ...(tl.length ? [{ group: t("sub.autoGroup") }] : []),
      ...tl.map(o => ({ key: o.key, label: o.name, sub: t("sub.auto"), selected: o.key === sel.sub }))
    ];
    onPick = opt => { sel.sub = opt.key; updateRows(); };
  } else if (kind === "fmt") {
    options = SUB_FORMATS.map(([value, label]) => ({ key: value, label, selected: value === sel.subFmt }));
    onPick = opt => { sel.subFmt = opt.key; updateRows(); };
  } else if (kind === "q" && row === "thumb") {
    options = L.thumbs.filter(tn => match(tn.quality.label)).map(tn => ({
      key: tn.key, label: tn.quality.label, badge: tn.extra.available === false ? "404" : "",
      disabled: tn.extra.available === false, selected: tn.key === sel.thumb
    }));
    onPick = opt => { sel.thumb = opt.key; updateRows(); };
  }
  if (!options.length) options = [{ key: "", label: "—", disabled: true }];
  openDropdown(anchor, { options, multi, onPick });
}

function setLabel(row, kind, text) {
  const button = rowEls[row].querySelector(`[data-sel="${kind}"] span`);
  if (button) button.textContent = text;
}
function setMeta(row, text, title = "") {
  const el = rowEls[row].querySelector(".ld-pmeta");
  el.textContent = text; el.title = title || text;
}

export function updateRows() {
  const media = getMedia();
  const ui = getUi();
  const L = lists(media);
  root.innerHTML = "";
  if (!media || !media.entries.length) { root.appendChild(emptyEl); return; }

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
  for (const [row] of SECTIONS) {
    const section = secEls[row], el = rowEls[row];
    el.hidden = !visible[row];
    section.hidden = !visible[row];
    section.querySelector("h3 b").textContent = visible[row] ? "1" : "0";
    if (visible[row]) { root.appendChild(section); any = true; }
    el.querySelector(".ld-ptitle").textContent = media.title || "";
    el.querySelector(".ld-ptitle").title = media.title || "";
  }
  if (!any) root.appendChild(emptyEl);

  const mergeVideo = L.video.find(e => e.key === sel.mergeVideo);
  const mergeAudios = L.mergeAudios.filter(e => sel.mergeAudios.has(e.key));
  const mergeThumb = L.thumbs.find(e => e.key === sel.mergeThumb);
  setLabel("merge", "v", mergeVideo ? "Video · " + labelOf(mergeVideo) : "Video");
  setLabel("merge", "a", mergeAudios.length ? "Audio · " + mergeAudios.length : "Audio");
  setLabel("merge", "s", sel.mergeSubs.size ? "Subtitle · " + sel.mergeSubs.size : "Subtitle");
  setLabel("merge", "t", mergeThumb ? "Thumbnail · " + mergeThumb.quality.label : "Thumbnail");
  rowEls.merge.querySelector('[data-sel="s"]').closest(".ld-selwrap").hidden = !L.subOptions.length;
  rowEls.merge.querySelector('[data-sel="t"]').closest(".ld-selwrap").hidden = !L.thumbs.length;
  const mergeBytes = (mergeVideo?.bytes || 0) + mergeAudios.reduce((sum, a) => sum + (a.bytes || 0), 0);
  setMeta("merge", media.isLive ? t("toast.live")
    : mergeVideo && mergeAudios.length
      ? "≈ " + formatBytes(mergeBytes) + " · " + mergeAudios.length + " audio · " + sel.mergeSubs.size + " subtitle · " + friendlyCodec(mergeVideo.codecs.video) + " → MP4"
      : t("merge.hint"), t("merge.note"));
  const goButton = rowEls.merge.querySelector('[data-act="go"]');
  goButton.disabled = !(mergeVideo && mergeAudios.length && !media.isLive);

  for (const row of ["muxed", "video", "audio"]) {
    const entry = L[row].find(item => item.key === sel[row]);
    setLabel(row, "q", entry ? labelOf(entry) + (row === "audio" && entry.track.label ? " · " + entry.track.label : "") : t("row.quality"));
    const sourceWrap = rowEls[row].querySelector('[data-sel="src"]').closest(".ld-selwrap");
    const sources = entry?.sources || [];
    sourceWrap.hidden = sources.length < 2;
    const source = sources.find(s => s.id === sel.source[row]);
    if (source) setLabel(row, "src", source.label + " " + sourceMark(source));
    setMeta(row, !entry ? t(row === "audio" ? "pick.audio" : "pick.quality")
      : media.isLive ? t("toast.live")
      : codecLabel(entry) + " · ≈ " + formatBytes(entry.bytes) + (entry.extra.itag ? " · #" + entry.extra.itag : ""));
    for (const button of rowEls[row].querySelectorAll("[data-act]")) button.disabled = !entry || media.isLive;
  }

  const subOption = L.subOptions.find(o => o.key === sel.sub);
  setLabel("sub", "lang", subOption ? subOption.name : t("row.language"));
  setLabel("sub", "fmt", (SUB_FORMATS.find(([value]) => value === sel.subFmt) || ["", "SRT"])[1]);
  setMeta("sub", !subOption ? t("pick.lang") : (subOption.tl ? t("sub.auto") : subOption.kind === "asr" ? t("sub.asr") : t("sub.original")) + " · " + sel.subFmt.toUpperCase());
  for (const button of rowEls.sub.querySelectorAll("[data-act]")) button.disabled = !subOption;

  const thumb = L.thumbs.find(item => item.key === sel.thumb);
  setLabel("thumb", "q", thumb ? thumb.quality.label + (thumb.extra.available === false ? " (404)" : "") : t("row.quality"));
  setMeta("thumb", !thumb ? t("pick.thumb") : thumb.extra.available === false ? t("thumb.missing") : thumb.quality.label + " · " + thumb.container.toUpperCase());
  for (const button of rowEls.thumb.querySelectorAll("[data-act]")) button.disabled = !thumb || thumb.extra.available === false;
}