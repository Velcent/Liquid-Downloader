import { PROTOCOL } from "../../core/protocol.js";
import { sendCommand } from "../../core/bus.js";
import { initSettings, getSettings, saveSettings, watchSettings } from "../../core/settings.js";
import { initI18n, t, onChange } from "../i18n/index.js";
import { applyTheme } from "../theme.js";
import { logoSvg } from "../brand.js";
import { icon } from "../icons.js";
import { DownloadList } from "../components/download-list.js";
import { openPicker, closePicker } from "../components/picker.js";
import { closeDropdown } from "../components/dropdown.js";
import { toast } from "../components/toast.js";
import { syncSelection } from "./selection.js";
import { initRows, updateRows } from "./rows.js";
import { initActions } from "./actions.js";
import "./messages.js";

const PRESETS = { tl: { left: 16, top: 16 }, tr: { right: 16, top: 16 }, bl: { left: 16, bottom: 16 }, br: { right: 16, bottom: 16 }, c: { left: "50%", top: "50%", transform: "translate(-50%,-50%)" } };

export async function mountPanel() {
  if (window.top !== window || document.getElementById("liquid-root")) return;
  await initSettings();
  await initI18n();

  const root = document.createElement("div");
  root.id = "liquid-root";
  root.className = "ld-scope";
  document.body.appendChild(root);
  applyTheme(getSettings().theme, root);

  const dock = document.createElement("button");
  dock.type = "button";
  dock.className = "ld-dock";
  dock.innerHTML = logoSvg({ gradientId: "ld-dock-lg" }) + "<b hidden>0</b>";
  const panel = document.createElement("div");
  panel.className = "ld-panel";
  panel.hidden = true;
  panel.innerHTML = `
    <div class="ld-phead">
      <span class="ld-plogo">${logoSvg({ gradientId: "ld-panel-lg" })}</span>
      <span class="ld-pttl">Liquid Downloader</span>
      <button type="button" class="ld-ib" data-top="refresh" title="${t("panel.refresh")}">${icon("refresh")}</button>
      <button type="button" class="ld-ib" data-top="theme" title="${t("action.theme")}">${icon("palette")}</button>
      <button type="button" class="ld-ib" data-top="lang" title="${t("action.language")}">${icon("language")}</button>
      <button type="button" class="ld-ib" data-top="settings" title="${t("action.settings")}">${icon("settings")}</button>
    </div>
    <div class="ld-toolbar">
      <input class="ld-search" type="search" placeholder="${t("toolbar.search")}">
      <div class="ld-fchips">
        ${["all", "muxed", "video", "audio", "subtitle", "image"].map(f => `<button type="button" class="ld-chipbtn${f === "all" ? " sel" : ""}" data-filter="${f}">${f === "all" ? t("filter.all") : t("sec." + f)}</button>`).join("")}
      </div>
      <button type="button" class="ld-ddbtn ld-sortbtn"><span>${t("toolbar.sort")}: ${t("sort.quality")}</span>${icon("close").replace('viewBox="0 0 24 24"', 'viewBox="0 0 24 24" class="ld-caret"')}</button>
    </div>
    <div class="ld-pbody liquid-scroll" data-body="formats"></div>
    <div class="ld-pbody liquid-scroll" data-body="downloads" hidden>
      <div class="ld-sum"></div><div class="ld-list"></div>
    </div>
    <div class="ld-foot">
      <button type="button" class="ld-btn ld-viewbtn sel" data-view="formats">${icon("video")}<span>${t("view.formats")}</span></button>
      <button type="button" class="ld-btn ld-viewbtn" data-view="downloads">${icon("download")}<span>${t("view.downloads")}</span><b hidden>0</b></button>
      <button type="button" class="ld-btn ld-clearbtn" hidden>${icon("trash")}<span>${t("action.clear")}</span></button>
    </div>`;
  root.append(dock, panel);

  const ui = { view: "formats", filter: "all", sort: "quality", q: "" };
  let media = null, tasks = [];
  const formatsBody = panel.querySelector('[data-body="formats"]');
  const downloadsBody = panel.querySelector('[data-body="downloads"]');
  const downloadList = new DownloadList(panel.querySelector(".ld-list"), {
    summaryEl: panel.querySelector(".ld-sum"),
    onAction: (action, id) => sendCommand(action, { id })
  });

  initRows(formatsBody, { media: () => media, ui: () => ui });
  initActions({
    getMedia: () => media, getTasks: () => tasks,
    setView, flash: id => { setView("downloads"); downloadList.flash(id); }
  });

  function setView(view) {
    ui.view = view;
    formatsBody.hidden = view !== "formats";
    downloadsBody.hidden = view !== "downloads";
    panel.querySelector(".ld-toolbar").hidden = view !== "formats";
    panel.querySelector(".ld-clearbtn").hidden = view !== "downloads";
    for (const button of panel.querySelectorAll(".ld-viewbtn")) button.classList.toggle("sel", button.dataset.view === view);
    if (view === "downloads") downloadList.update(tasks);
  }

  function renderList() {
    syncSelection(media);
    updateRows();
  }

  /* ---------- posisi dock & panel ---------- */
  function placeDock() {
    const pos = getSettings().panelPos;
    dock.style.cssText = "";
    if (pos && typeof pos === "object") {
      dock.style.left = Math.min(Math.max(8, pos.x), innerWidth - 64) + "px";
      dock.style.top = Math.min(Math.max(8, pos.y), innerHeight - 64) + "px";
    } else {
      Object.assign(dock.style, PRESETS[pos] || PRESETS.br);
      if (pos === "c") dock.style.transform = "translate(-50%,-50%)";
    }
    placePanel();
  }
  function placePanel() {
    if (panel.hidden) return;
    const rect = dock.getBoundingClientRect();
    const width = panel.offsetWidth, height = panel.offsetHeight;
    let left = Math.min(Math.max(8, rect.right - width), innerWidth - width - 8);
    let top = rect.top - height - 10;
    if (top < 8) top = Math.min(rect.bottom + 10, innerHeight - height - 8);
    panel.style.left = left + "px";
    panel.style.top = Math.max(8, top) + "px";
  }
  function openPanel() { panel.hidden = false; placePanel(); renderList(); }
  function closePanel() { panel.hidden = true; closeDropdown(); closePicker(); }

  let drag = null;
  dock.addEventListener("pointerdown", event => {
    drag = { x: event.clientX, y: event.clientY, moved: false };
    dock.setPointerCapture(event.pointerId);
  });
  dock.addEventListener("pointermove", event => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5) return;
    drag.moved = true;
    dock.style.cssText = "";
    dock.style.left = Math.min(Math.max(8, event.clientX - 28), innerWidth - 64) + "px";
    dock.style.top = Math.min(Math.max(8, event.clientY - 28), innerHeight - 64) + "px";
    placePanel();
  });
  dock.addEventListener("pointerup", event => {
    if (!drag) return;
    const wasDrag = drag.moved;
    drag = null;
    if (wasDrag) {
      const rect = dock.getBoundingClientRect();
      saveSettings({ panelPos: { x: rect.left, y: rect.top } });
    } else {
      panel.hidden ? openPanel() : closePanel();
    }
  });
  window.addEventListener("resize", placeDock);

  /* ---------- toolbar & header ---------- */
  panel.querySelector(".ld-search").addEventListener("input", event => { ui.q = event.target.value.trim().toLowerCase(); renderList(); });
  panel.querySelector(".ld-fchips").addEventListener("click", event => {
    const button = event.target.closest("[data-filter]");
    if (!button) return;
    ui.filter = button.dataset.filter;
    for (const chip of panel.querySelectorAll(".ld-chipbtn")) chip.classList.toggle("sel", chip === button);
    renderList();
  });
  panel.querySelector(".ld-sortbtn").addEventListener("click", event => {
    const modes = ["quality", "size", "bitrate", ...(media?.site === "youtube" ? ["itag"] : [])];
    import("../components/dropdown.js").then(({ openDropdown }) => openDropdown(event.currentTarget, {
      options: modes.map(mode => ({ key: mode, label: t("sort." + mode), selected: mode === ui.sort })),
      onPick: opt => {
        ui.sort = opt.key;
        panel.querySelector(".ld-sortbtn span").textContent = t("toolbar.sort") + ": " + t("sort." + opt.key);
        renderList();
      }
    }));
  });
  panel.querySelector(".ld-phead").addEventListener("click", event => {
    const button = event.target.closest("[data-top]");
    if (!button) return;
    const action = button.dataset.top;
    if (action === "refresh") { window.dispatchEvent(new CustomEvent("liquid:extract", { detail: { force: true } })); return; }
    openPicker(action, { root, panel: true });
  });
  panel.querySelector(".ld-foot").addEventListener("click", event => {
    const viewButton = event.target.closest("[data-view]");
    if (viewButton) return setView(viewButton.dataset.view);
    if (event.target.closest(".ld-clearbtn")) sendCommand(PROTOCOL.cmd.CLEAR);
  });

  /* ---------- data masuk ---------- */
  window.addEventListener("liquid:media", event => {
    media = event.detail;
    renderList();
    if (media?.site === "youtube") {
      for (const entry of media.entries) {
        if (entry.kind === "image" && entry.extra.available === null) {
          window.dispatchEvent(new CustomEvent("liquid:test", { detail: { url: entry.url, entryKey: entry.key } }));
        }
      }
    }
  });
  window.addEventListener("liquid:tested", event => {
    const { entryKey, ok } = event.detail || {};
    const entry = media?.entries.find(item => item.key === entryKey);
    if (entry) { entry.extra.available = ok; updateRows(); }
  });
  window.addEventListener("liquid:state", event => {
    tasks = event.detail?.tasks || [];
    const active = tasks.filter(task => ["downloading", "queued", "saving"].includes(task.state)).length;
    const badge = dock.querySelector("b");
    badge.hidden = !active; badge.textContent = active;
    const viewBadge = panel.querySelector('[data-view="downloads"] b');
    viewBadge.hidden = !tasks.length; viewBadge.textContent = tasks.length;
    if (ui.view === "downloads") downloadList.update(tasks);
  });

  /* ---------- settings & i18n ---------- */
  watchSettings(settings => {
    applyTheme(settings.theme, root);
    root.classList.toggle("ld-off", settings.enabled === false);
    panel.dataset.size = settings.panelSize || "m";
    placeDock();
  });
  root.classList.toggle("ld-off", getSettings().enabled === false);
  panel.dataset.size = getSettings().panelSize || "m";
  onChange(() => { closeDropdown(); renderList(); if (ui.view === "downloads") downloadList.update(tasks); });

  placeDock();
  setView("formats");
  window.dispatchEvent(new CustomEvent("liquid:panel-ready"));
}