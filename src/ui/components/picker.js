import { THEMES, THEME_ORDER } from "../theme.js";
import { getLocales, getLang, setLang, t } from "../i18n/index.js";
import { getSettings, saveSettings } from "../../core/settings.js";
import { icon } from "../icons.js";
import { escapeHtml } from "../../core/utils/text.js";

let open = null;

export function closePicker() {
  if (!open) return;
  open.scrim.remove(); open.pop.remove();
  document.removeEventListener("keydown", open.keys, true);
  open.onClose?.();
  open = null;
}

export function openPicker(kind, { root, panel = false, onClose } = {}) {
  closePicker();
  const scope = root || document.documentElement;
  const scrim = document.createElement("div");
  scrim.className = "ld-scrim open";
  const pop = document.createElement("div");
  pop.className = "ld-pop ld-scope";
  pop.style.cssText = scope.style.cssText;
  pop.classList.toggle("light", scope.classList.contains("light"));
  pop.setAttribute("role", "dialog");
  document.body.append(scrim, pop);

  const head = title =>
    `<div class="ld-popttl">${escapeHtml(title)}<button type="button" class="ld-ib ld-pk-x" data-pick="close" title="${escapeHtml(t("action.close"))}">${icon("close")}</button></div>`;
  const chips = (attr, current) => {
    let html = "";
    for (let n = 1; n <= 8; n++) html += `<button type="button" class="ld-chip${n === current ? " sel" : ""}" data-${attr}="${n}">${n}</button>`;
    return html;
  };

  function render() {
    const settings = getSettings();
    if (kind === "theme") {
      pop.innerHTML = `<div class="ld-pk-grid">${head(t("action.theme"))}` + THEME_ORDER.map(name => {
        const theme = THEMES[name];
        return `<button type="button" class="ld-sw${name === settings.theme ? " sel" : ""}" data-theme="${name}" title="${escapeHtml(theme.name)}">
          <span class="ld-dotwrap"><span class="ld-dot" style="background:linear-gradient(135deg,${theme.acc},${theme.tint},${theme.acc2})"></span><span class="ld-ck">${icon("check")}</span></span>
          <span>${escapeHtml(theme.name)}</span></button>`;
      }).join("") + "</div>";
    } else if (kind === "lang") {
      pop.innerHTML = `<div class="ld-pk-grid">${head(t("action.language"))}` + getLocales().map(locale =>
        `<button type="button" class="ld-sw${locale.code === getLang() ? " sel" : ""}" data-lang="${locale.code}" title="${escapeHtml(locale.tip)}">
          <span class="ld-dotwrap"><span class="ld-dot ld-flag">${locale.flag}</span><span class="ld-ck">${icon("check")}</span></span>
          <span>${escapeHtml(locale.label)}</span></button>`).join("") + "</div>";
    } else {
      kind = "settings";
      pop.innerHTML = `<div class="ld-pk-set">${head(t("action.settings"))}
        <div class="ld-setsec"><div class="ld-setlbl">${escapeHtml(t("settings.connections"))}<span>${escapeHtml(t("settings.max"))}</span></div><div class="ld-chips">${chips("conn", settings.connectionsPerItem)}</div></div>
        <div class="ld-setsec"><div class="ld-setlbl">${escapeHtml(t("settings.parallel"))}<span>${escapeHtml(t("settings.max"))}</span></div><div class="ld-chips">${chips("par", settings.parallelItems)}</div></div>
        ${panel ? `
        <div class="ld-setsec"><div class="ld-setlbl">${escapeHtml(t("panel.size"))}</div><div class="ld-chips ld-chips3">${["s", "m", "l"].map(s => `<button type="button" class="ld-chip${settings.panelSize === s ? " sel" : ""}" data-psize="${s}">${s.toUpperCase()}</button>`).join("")}</div></div>
        <div class="ld-setsec"><div class="ld-setlbl">${escapeHtml(t("panel.pos"))}</div><div class="ld-chips ld-chips5">${["tl", "tr", "bl", "br", "c"].map(p => `<button type="button" class="ld-chip${settings.panelPos === p ? " sel" : ""}" data-ppos="${p}" title="${escapeHtml(t("pos." + p))}">${{ tl: "◤", tr: "◥", bl: "◣", br: "◢", c: "◉" }[p]}</button>`).join("")}</div></div>` : ""}
        <div class="ld-setnote">${escapeHtml(t("settings.note"))}</div></div>`;
    }
  }

  const keys = event => { if (event.key === "Escape") closePicker(); };
  scrim.addEventListener("click", closePicker);
  pop.addEventListener("click", async event => {
    const button = event.target.closest("button");
    if (!button) return;
    const data = button.dataset;
    if (data.pick === "close") return closePicker();
    if (data.theme) { await saveSettings({ theme: data.theme }); render(); return; }
    if (data.lang) { await setLang(data.lang); closePicker(); return; }
    if (data.conn) { await saveSettings({ connectionsPerItem: +data.conn }); render(); return; }
    if (data.par) { await saveSettings({ parallelItems: +data.par }); render(); return; }
    if (data.psize) { await saveSettings({ panelSize: data.psize }); render(); return; }
    if (data.ppos) { await saveSettings({ panelPos: data.ppos }); render(); return; }
  });
  document.addEventListener("keydown", keys, true);
  open = { scrim, pop, keys, onClose };
  render();
  pop.querySelector("button")?.focus();
}