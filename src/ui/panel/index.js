import { PROTOCOL } from "../../core/protocol.js";
import { sendCommand } from "../../core/bus.js";
import { initSettings, getSettings, watchSettings } from "../../core/settings.js";
import { initI18n, t, onChange } from "../i18n/index.js";
import { applyTheme } from "../theme.js";
import { I_LOGO, I_TAB_FMT, I_DL, I_CLOSE, I_FILTER, I_SORT, I_REFRESH, I_THEME, I_LANG, I_GEAR, I_TRASH, KIND_ICO, SORT_ICO, sizeIco } from "../icons.js";
import { DownloadList } from "../components/download-list.js";
import { openPicker, closePicker, pickerOpen, placePicker } from "../components/picker.js";
import { closeDropdown, openDropdown, dropdownOpen, dropdownElements, refreshDropdown } from "../components/dropdown.js";
import { syncSelection } from "./selection.js";
import { initRows, updateRows, updateCur } from "./rows.js";
import { initActions } from "./actions.js";
import { initLiquid } from "./liquid-glass.js";
import { initDock } from "./dock.js";
import "./messages.js";

const SIZES = { s: { w: 430, h: 400 }, m: { w: 644, h: 520 }, l: { w: 880, h: 760 } };
const SIZE_ORDER = ["s", "m", "l"];
const KIND_OPTS = [["all", "filter.all"], ["muxed", "sec.muxed"], ["video", "sec.video"], ["audio", "sec.audio"], ["subtitle", "sec.subtitle"], ["image", "sec.image"]];
const SORT_OPTS = [["quality", "sort.quality"], ["size", "sort.size"], ["bitrate", "sort.bitrate"], ["itag", "sort.itag"]];

export async function mountPanel() {
  if (window.top !== window || document.getElementById("ytaf-root")) return;
  await initSettings();

  const root = document.createElement("div");
  root.id = "ytaf-root";
  root.className = "ld-scope";
  root.insertAdjacentHTML("beforeend",
    '<canvas id="ytaf-glass"></canvas><canvas id="ytaf-fx"></canvas>' +
    '<button id="ytaf-tog" class="ytaf-glass" title="' + t("view.formats") + '"></button>' +
    '<section id="ytaf-panel" class="ytaf-glass" data-view="list"><div class="ytaf-pin">' +
      '<header class="ytaf-head">' +
        '<div class="ytaf-tabs" role="tablist">' +
          '<span class="ytaf-tabpill"></span>' +
          '<button class="ytaf-tab on" data-act="view" data-view="list" role="tab" aria-selected="true" title="' + t("view.formats") + '" aria-label="' + t("view.formats") + '">' + I_TAB_FMT + '</button>' +
          '<button class="ytaf-tab" data-act="view" data-view="dl" role="tab" aria-selected="false" title="' + t("view.downloads") + '" aria-label="' + t("view.downloads") + '">' + I_DL + '<span class="ytaf-tabb" hidden>0</span></button>' +
        '</div>' +
        '<div class="ytaf-ttl"></div>' +
        '<button class="ytaf-ib" data-act="size" title="' + t("panel.size") + '"><span class="ytaf-sizelbl"></span></button>' +
        '<button class="ytaf-ib" data-act="close" title="' + t("action.close") + '">' + I_CLOSE + '</button></header>' +
      '<div class="ytaf-views">' +
        '<div class="ytaf-view ytaf-vlist">' +
          '<div class="ytaf-bar"><input type="search" id="ytaf-q" placeholder="' + t("toolbar.search") + '">' +
            '<span class="ytaf-selwrap ytaf-selico"><button type="button" id="ytaf-fk" class="ytaf-sel ytaf-ddbtn" data-act="dd" data-dd="fk" title="' + t("toolbar.sort") + '" aria-haspopup="listbox" aria-expanded="false">' + I_FILTER + '</button></span>' +
            '<span class="ytaf-selwrap ytaf-selico"><button type="button" id="ytaf-sk" class="ytaf-sel ytaf-ddbtn" data-act="dd" data-dd="sk" title="' + t("toolbar.sort") + '" aria-haspopup="listbox" aria-expanded="false">' + I_SORT + '</button></span>' +
            '<button class="ytaf-ib" data-act="refresh" title="' + t("panel.refresh") + '">' + I_REFRESH + '</button>' +
            '<button class="ytaf-ib" data-act="theme" title="' + t("action.theme") + '">' + I_THEME + '</button>' +
            '<button class="ytaf-ib" data-act="lang" title="' + t("action.language") + '" aria-haspopup="dialog" aria-expanded="false">' + I_LANG + '</button>' +
            '<button class="ytaf-ib" data-act="settings" title="' + t("action.settings") + '" aria-haspopup="dialog" aria-expanded="false">' + I_GEAR + '</button></div>' +
          '<h3 class="ytaf-cur" id="ytaf-cur" hidden></h3><div class="ytaf-tbl"></div>' +
        '</div>' +
        '<div class="ytaf-view ytaf-vdl">' +
          '<div class="ytaf-bar ytaf-dlbar"><div class="ytaf-dlsum">' + t("list.none") + '</div>' +
            '<button class="ytaf-ib" data-act="dlclear" title="' + t("action.clear") + '">' + I_TRASH + '</button>' +
            '<button class="ytaf-ib" data-act="settings" title="' + t("action.settings") + '">' + I_GEAR + '</button></div>' +
          '<div class="ytaf-tbl ytaf-dllist"></div>' +
        '</div>' +
      '</div>' +
    '</div></section>' +
    '<div id="ytaf-scrim"></div><div id="ytaf-pop" class="ytaf-picker"></div><div id="ytaf-dd" role="listbox" tabindex="-1"></div><div id="ytaf-toast"></div>');
  document.body.appendChild(root);
  await initI18n(root);
  applyTheme(getSettings().theme, root);
  root.classList.toggle("ytaf-light", !!getSettings().theme && getSettings().theme === "light");

  const tog = root.querySelector("#ytaf-tog");
  const panel = root.querySelector("#ytaf-panel");
  const tbl = root.querySelector(".ytaf-tbl");
  const ttl = root.querySelector(".ytaf-ttl");
  const cur = root.querySelector("#ytaf-cur");
  const sizeLbl = root.querySelector(".ytaf-sizelbl");
  const tabb = root.querySelector(".ytaf-tabb");
  tog.innerHTML = '<span class="ytaf-tog-in">' + I_LOGO + "<b hidden>0</b></span>";
  const togCount = tog.querySelector("b");

  const ui = { view: "list", filter: "all", sort: "quality", q: "" };
  let media = null, tasks = [], isOpen = false, closeTimer = 0;
  let fsOn = false, fsLastT = 0, lastW = 0, dlLastT = 0, lastBadge = 0;

  /* ----- ukuran (v3) ----- */
  let sizeMode = "m";
  try { sizeMode = localStorage.getItem("yt-af-size") || "m"; } catch (e) {}
  if (!SIZES[sizeMode]) sizeMode = "m";
  function applySize() {
    const s = SIZES[sizeMode];
    const w = Math.min(s.w, innerWidth - 24);
    const h = Math.max(240, Math.min(s.h, innerHeight - 108));
    panel.style.setProperty("--pw", w + "px");
    panel.style.setProperty("--ph", h + "px");
    panel.dataset.size = sizeMode;
    sizeLbl.innerHTML = sizeIco(sizeMode);
  }
  function cycleSize() {
    closeDropdown(false);
    sizeMode = SIZE_ORDER[(SIZE_ORDER.indexOf(sizeMode) + 1) % 3];
    try { localStorage.setItem("yt-af-size", sizeMode); } catch (e) {}
    applySize(); placePicker();
  }
  applySize();

  /* ----- buka/tutup (v3) ----- */
  function openPanel() {
    if (!media || !media.entries.length) return;
    clearTimeout(closeTimer);
    isOpen = true;
    panel.style.display = "";
    panel.style.visibility = "visible";
    panel.classList.remove("ytaf-open"); void panel.offsetWidth; panel.classList.add("ytaf-open");
    applySize(); renderList();
  }
  function closePanel() {
    isOpen = false; closePicker(); closeDropdown(false);
    panel.style.transition = "transform .19s ease, opacity .19s ease";
    panel.style.transform = "translateY(14px)"; panel.style.opacity = "0";
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => {
      panel.style.visibility = "hidden";
      panel.style.display = "none";
      panel.style.transition = ""; panel.style.transform = ""; panel.style.opacity = "";
      panel.classList.remove("ytaf-open");
    }, 200);
  }
  tog.addEventListener("click", () => isOpen ? closePanel() : openPanel());

  /* ----- view tab (v3 setView + jelly pill CSS) ----- */
  const downloadList = new DownloadList(root.querySelector(".ytaf-dllist"), {
    summaryEl: root.querySelector(".ytaf-dlsum"),
    variant: "panel",
    onAction: (action, id) => sendCommand(action, { id })
  });
  function setView(v) {
    if (ui.view === v) return;
    ui.view = v; closeDropdown(false); panel.dataset.view = v;
    root.querySelectorAll(".ytaf-tab").forEach(tab => {
      const on = tab.dataset.view === v;
      tab.classList.toggle("on", on); tab.setAttribute("aria-selected", on ? "true" : "false");
    });
    if (v === "dl") downloadList.update(tasks);
  }
  function updateBadge() {
    const n = tasks.filter(x => ["downloading", "queued", "paused", "waiting", "saving"].includes(x.state)).length;
    tabb.textContent = n; tabb.hidden = n === 0;
    if (n > lastBadge) { tabb.classList.remove("pulse"); void tabb.offsetWidth; tabb.classList.add("pulse"); }
    lastBadge = n;
  }

  /* ----- rows & actions ----- */
  initRows(tbl, { media: () => media, ui: () => ui, cur });
  initActions({
    getMedia: () => media, getTasks: () => tasks,
    setView: v => setView(v === "downloads" ? "dl" : v),
    flash: id => { setView("dl"); downloadList.update(tasks); downloadList.flash(id); }
  });
  function updateTogCount() {
    const n = tbl.querySelectorAll(".ytaf-sec:not([hidden]) .ytaf-row.ytaf-mm:not([hidden])").length;
    togCount.textContent = n;
    togCount.hidden = !n;
  }
  function renderList() { syncSelection(media); updateRows(); updateTogCount(); }

  /* ----- dock & drag + liquid glass (v3) ----- */
  const isFs = () => fsOn;
  const dockCtl = initDock({ root, tog, panel, isFs });
  initLiquid({
    root,
    themeName: () => getSettings().theme,
    isEnabled: () => getSettings().enabled !== false,
    isFs,
    tick: t => {
      if (t - fsLastT > .4) {
        fsLastT = t;
        const on = !!document.fullscreenElement;
        if (on !== fsOn) {
          fsOn = on;
          root.classList.toggle("ytaf-fs", on);
          if (on) { closeDropdown(false); if (pickerOpen()) closePicker(); } else lastW = 0;
        }
      }
      const w = panel.clientWidth;
      if (w !== lastW) { lastW = w; panel.classList.toggle("ytaf-narrow", w < 540); placePicker(); updateCur(); }
      if (t - dlLastT > .4) { dlLastT = t; if (ui.view === "dl" && isOpen) downloadList.update(tasks); }
    }
  });

  /* ----- toolbar & header ----- */
  root.querySelector("#ytaf-q").addEventListener("input", e => { ui.q = e.target.value.trim().toLowerCase(); renderList(); });
  root.querySelector("#ytaf-fk").addEventListener("click", e => {
    const btn = e.currentTarget;
    openDropdown(btn, {
      options: KIND_OPTS.map(([key, labelKey]) => ({ key, label: t(labelKey), icon: KIND_ICO[key], selected: key === ui.filter })),
      onPick: opt => { ui.filter = opt.key; renderList(); }
    });
  });
  root.querySelector("#ytaf-sk").addEventListener("click", e => {
    const btn = e.currentTarget;
    const modes = SORT_OPTS.filter(([key]) => key !== "itag" || media?.site === "youtube");
    openDropdown(btn, {
      options: modes.map(([key, labelKey]) => ({ key, label: t(labelKey), icon: SORT_ICO[key], selected: key === ui.sort })),
      onPick: opt => { ui.sort = opt.key; renderList(); }
    });
  });
  panel.addEventListener("click", e => {
    const b = e.target.closest("[data-act]");
    if (!b || !panel.contains(b)) return;
    const act = b.dataset.act;
    if (act === "view") return setView(b.dataset.view);
    if (act === "size") return cycleSize();
    if (act === "close") return closePanel();
    if (act === "refresh") {
      b.classList.remove("spin"); void b.offsetWidth; b.classList.add("spin");
      window.dispatchEvent(new CustomEvent("liquid:extract", { detail: { force: true } }));
      return;
    }
    if (act === "theme" || act === "lang" || act === "settings") return openPicker(act, { root, panel: true });
    if (act === "dlclear") return sendCommand(PROTOCOL.cmd.CLEAR);
  });

  /* tutup dd/pop saat klik di luar (v3 onDown) */
  window.addEventListener("pointerdown", e => {
    const path = e.composedPath();
    const [ddEl, ddBtn] = dropdownElements();
    if (dropdownOpen() && ddEl && !path.includes(ddEl) && !path.includes(ddBtn)) closeDropdown(false);
    if (pickerOpen()) {
      const pop = root.querySelector("#ytaf-pop");
      if (!path.includes(pop) && !path.some(n => n.dataset && ["theme", "settings", "lang"].includes(n.dataset.act))) closePicker();
    }
  }, true);
  window.addEventListener("keydown", e => { if (e.key === "Escape") { closeDropdown(); closePicker(); } }, true);
  window.addEventListener("resize", () => { applySize(); placePicker(); dockCtl.place(false); });

  /* ----- data masuk ----- */
  window.addEventListener("liquid:media", e => {
    media = e.detail;
    ttl.textContent = media?.title || "";
    const n = media?.entries?.length || 0;
    tog.style.visibility = n ? "visible" : "hidden";
    if (!n && isOpen) closePanel();
    renderList();
    refreshDropdown();
    if (media?.site === "youtube") {
      for (const entry of media.entries) {
        if (entry.kind === "image" && entry.extra.available === null) {
          window.dispatchEvent(new CustomEvent("liquid:test", { detail: { url: entry.url, entryKey: entry.key } }));
        }
      }
    }
  });
  window.addEventListener("liquid:tested", e => {
    const { entryKey, ok } = e.detail || {};
    const entry = media?.entries.find(x => x.key === entryKey);
    if (entry) { entry.extra.available = ok; updateRows(); refreshDropdown(); }
  });
  window.addEventListener("liquid:state", e => {
    tasks = e.detail?.tasks || [];
    updateBadge();
    if (ui.view === "dl") downloadList.update(tasks);
  });

  /* ----- settings & i18n ----- */
  watchSettings(s => {
    const th = applyTheme(s.theme, root);
    root.classList.toggle("ytaf-light", !!th.light);
    root.classList.toggle("ytaf-off", s.enabled === false);
    downloadList.signature = ""; downloadList.update(tasks);
  });
  root.classList.toggle("ytaf-off", getSettings().enabled === false);
  onChange(() => {
    closeDropdown(false); closePicker();
    root.querySelector("#ytaf-q").placeholder = t("toolbar.search");
    renderList();
    downloadList.signature = ""; downloadList.update(tasks);
  });

  dockCtl.place(false);
  window.dispatchEvent(new CustomEvent("liquid:panel-ready"));
}