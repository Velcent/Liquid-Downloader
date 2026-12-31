import { PROTOCOL } from "../core/protocol.js";
import { sendCommand, onEvent } from "../core/bus.js";
import { initSettings, getSettings, saveSettings, watchSettings } from "../core/settings.js";
import { initI18n, t, onChange } from "../ui/i18n/index.js";
import { applyTheme } from "../ui/theme.js";
import { logoSvg } from "../ui/brand.js";
import { icon } from "../ui/icons.js";
import { DownloadList } from "../ui/components/download-list.js";
import { openPicker } from "../ui/components/picker.js";

async function main() {
  await initSettings();
  await initI18n();

  const scope = document.body;
  applyTheme(getSettings().theme, scope);

  const app = document.getElementById("app");
  app.innerHTML = `
    <div class="ld-head">
      <span class="ld-logo">${logoSvg({ gradientId: "ld-popup-lg" })}</span>
      <div class="ld-ttl">Liquid Downloader</div>
      <button type="button" class="ld-ib" data-top="theme" title="${t("action.theme")}">${icon("palette")}</button>
      <button type="button" class="ld-ib" data-top="lang" title="${t("action.language")}">${icon("language")}</button>
      <button type="button" class="ld-ib" data-top="settings" title="${t("settings.downloadTitle")}">${icon("settings")}</button>
      <button type="button" class="ld-ib ld-power" data-top="power" aria-pressed="true">${icon("power")}</button>
    </div>
    <div class="ld-offnote" hidden>${icon("power")}<span>${t("panel.offNote")}</span></div>
    <div class="ld-sum"></div>
    <div class="ld-list liquid-scroll"></div>
    <div class="ld-foot">
      <button type="button" class="ld-btn ld-clear">${icon("trash")}<span>${t("action.clear")}</span></button>
      <button type="button" class="ld-btn primary ld-yt">${icon("globe")}<span>${t("action.openYouTube")}</span></button>
    </div>`;

  const list = new DownloadList(app.querySelector(".ld-list"), {
    summaryEl: app.querySelector(".ld-sum"),
    onAction: (action, id) => sendCommand(action, { id })
  });

  function syncPower() {
    const enabled = getSettings().enabled !== false;
    const button = app.querySelector(".ld-power");
    button.classList.toggle("off", !enabled);
    button.setAttribute("aria-pressed", String(enabled));
    button.title = enabled ? t("action.powerOff") : t("action.powerOn");
    app.querySelector(".ld-offnote").hidden = enabled;
  }
  syncPower();

  app.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.top === "power") return saveSettings({ enabled: getSettings().enabled === false });
    if (button.dataset.top) return openPicker(button.dataset.top, { root: scope });
    if (button.classList.contains("ld-clear")) return sendCommand(PROTOCOL.cmd.CLEAR);
    if (button.classList.contains("ld-yt")) return chrome.tabs.create({ url: "https://www.youtube.com/" });
  });

  watchSettings(() => { applyTheme(getSettings().theme, scope); syncPower(); });
  onChange(() => { list.signature = ""; list.update(list.tasks); });
  onEvent(PROTOCOL.state.SNAPSHOT, message => list.update(message.tasks));

  const initial = await sendCommand(PROTOCOL.cmd.LIST);
  list.update(initial?.tasks || []);
}

main().catch(error => console.error("[liquid] popup:", error));