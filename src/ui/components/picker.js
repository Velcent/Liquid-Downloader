import { THEMES, THEME_ORDER } from "../theme.js";
import { getLocales, getLang, setLang, t } from "../i18n/index.js";
import { getSettings, saveSettings, watchSettings } from "../../core/settings.js";
import { icon } from "../icons.js";
import { escapeHtml } from "../../core/utils/text.js";

let open = null;

export function closePicker() {
  if (!open) return;
  open.unwatch?.();
  open.pop.classList.remove("open");
  open.scrim.classList.remove("open");
  document.removeEventListener("keydown", open.keys, true);
  open.onClose?.();
  open = null;
}
export const pickerOpen = () => !!open;
export const pickerKind = () => open?.kind || "";

/** placePop() v3 — pop di tengah panel. */
export function placePicker() {
  if (!open || !open.panelMode) return;
  const panel = open.root.querySelector("#ytaf-panel");
  if (!panel) return;
  const r = panel.getBoundingClientRect();
  open.pop.style.width = Math.min(300, Math.max(230, r.width - 24)) + "px";
  open.pop.style.maxHeight = Math.max(180, r.height - 20) + "px";
  open.pop.style.left = (r.left + r.width / 2) + "px";
  open.pop.style.top = (r.top + r.height / 2) + "px";
}

const head = title =>
  `<div class="popttl">${escapeHtml(title)}<button type="button" class="pk-x" data-act="closepop" title="${escapeHtml(t("action.close"))}" aria-label="${escapeHtml(t("action.close"))}">${icon("close")}</button></div>`;

function render() {
  const { kind, pop } = open;
  const s = getSettings();
  if (kind === "settings") {
    const chips = (attr, cur) => { let h = ""; for (let n = 1; n <= 8; n++) h += `<button type="button" class="chip${n === cur ? " sel" : ""}" data-${attr}="${n}" title="${n}">${n}</button>`; return h; };
    pop.innerHTML = `<div class="pk-set">${head(t("action.settings"))}
      <div class="setsec"><div class="setlbl">${escapeHtml(t("settings.connections"))}<span>${escapeHtml(t("settings.max"))}</span></div><div class="chips">${chips("conn", s.connectionsPerItem)}</div></div>
      <div class="setsec"><div class="setlbl">${escapeHtml(t("settings.parallel"))}<span>${escapeHtml(t("settings.max"))}</span></div><div class="chips">${chips("par", s.parallelItems)}</div></div>
      <div class="setnote">${escapeHtml(t("settings.note"))}</div></div>`;
    return;
  }
  if (kind === "lang") {
    const cur = getLang();
    pop.innerHTML = `<div class="pk-grid">${head(t("action.language"))}` + getLocales().map(l => {
      const fl = String(l.flag || "").replace("<svg ", '<svg preserveAspectRatio="xMidYMid slice" ');
      return `<button type="button" class="sw${l.code === cur ? " sel" : ""}" data-lang="${l.code}" title="${escapeHtml(l.tip || l.label)}">
        <span class="dotwrap"><span class="dot pk-flag">${fl}</span><span class="ck">${icon("check")}</span></span><span>${escapeHtml(l.label)}</span></button>`;
    }).join("") + "</div>";
    return;
  }
  pop.innerHTML = `<div class="pk-grid">${head(t("action.theme"))}` + THEME_ORDER.map(k => {
    const th = THEMES[k];
    return `<button type="button" class="sw${k === s.theme ? " sel" : ""}" data-theme="${k}" title="${escapeHtml(th.name)}">
      <span class="dotwrap"><span class="dot" style="background:linear-gradient(135deg,${th.acc},${th.tint},${th.acc2})"></span><span class="ck">${icon("check")}</span></span><span>${escapeHtml(th.name)}</span></button>`;
  }).join("") + "</div>";
}

export function openPicker(kind, { root, panel = false, onClose } = {}) {
  if (open && open.kind === kind) return closePicker();
  closePicker();
  const scope = root || document.documentElement;
  let pop, scrim;
  if (panel) {
    pop = scope.querySelector("#ytaf-pop");
    scrim = scope.querySelector("#ytaf-scrim");
  } else {
    pop = document.getElementById("pop");
    scrim = document.getElementById("scrim");
  }
  if (!pop || !scrim) return;
  const keys = event => { if (event.key === "Escape") closePicker(); };
  open = { kind, pop, scrim, keys, onClose, root: scope, panelMode: panel };
  render();
  open.unwatch = watchSettings(() => { if (open) { render(); placePicker(); } });
  scrim.onclick = closePicker;
  pop.onclick = async event => {
    const button = event.target.closest("button");
    if (!button) return;
    const d = button.dataset;
    if (d.act === "closepop") return closePicker();
    if (d.theme) { await saveSettings({ theme: d.theme }); render(); return; }
    if (d.lang) { await setLang(d.lang); closePicker(); return; }
    if (d.conn) { await saveSettings({ connectionsPerItem: +d.conn }); render(); return; }
    if (d.par) { await saveSettings({ parallelItems: +d.par }); render(); return; }
  };
  document.addEventListener("keydown", keys, true);
  placePicker();
  pop.classList.add("open");
  scrim.classList.add("open");
  pop.querySelector("button")?.focus({ preventScroll: true });
}