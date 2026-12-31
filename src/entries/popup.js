import { PROTOCOL } from "../core/protocol.js";
import { sendCommand, onEvent } from "../core/bus.js";
import { initSettings, getSettings, saveSettings, watchSettings } from "../core/settings.js";
import { initI18n, t, onChange } from "../ui/i18n/index.js";
import { applyTheme } from "../ui/theme.js";
import { icon } from "../ui/icons.js";
import { DownloadList } from "../ui/components/download-list.js";
import { openPicker } from "../ui/components/picker.js";

const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = s => document.querySelector(s);

async function main() {
  await initSettings();
  await initI18n();
  applyTheme(getSettings().theme, document.documentElement);

  function labels() {
    $("#themeBtn").innerHTML = icon("palette");
    $("#langBtn").innerHTML = icon("language");
    $("#setBtn").innerHTML = icon("settings");
    $("#powerBtn").innerHTML = icon("power");
    $("#clearBtn").innerHTML = icon("trash") + t("action.clear");
    $("#ytBtn").innerHTML = icon("yt") + t("action.openYouTube");
    $("#themeBtn").title = t("action.theme");
    $("#langBtn").title = t("action.language");
    $("#setBtn").title = t("settings.downloadTitle");
  }
  labels();
  if (RM) document.querySelector(".logo")?.pauseAnimations?.();

  const list = new DownloadList($("#list"), {
    summaryEl: $("#sum"),
    variant: "popup",
    onAction: (action, id) => {
      if (action === "open") {
        const task = list.tasks.find(t => t.id === id);
        if (task?.downloadId != null) {
          chrome.downloads.open(task.downloadId).catch(() => sendCommand(action, { id }));
          return;
        }
      }
      sendCommand(action, { id });
    }
  });

  function syncPower() {
    const on = getSettings().enabled !== false;
    const btn = $("#powerBtn");
    btn.classList.toggle("off", !on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.title = on ? t("action.powerOff") : t("action.powerOn");
    const note = $("#offNote");
    note.hidden = on;
    note.innerHTML = icon("power") + "<span>" + t("panel.offNote") + "</span>";
  }
  syncPower();

  $("#themeBtn").onclick = () => openPicker("theme", { root: document.documentElement });
  $("#langBtn").onclick = () => openPicker("lang", { root: document.documentElement });
  $("#setBtn").onclick = () => openPicker("settings", { root: document.documentElement });
  $("#powerBtn").onclick = () => saveSettings({ enabled: getSettings().enabled === false });
  $("#clearBtn").onclick = () => sendCommand(PROTOCOL.cmd.CLEAR);
  $("#ytBtn").onclick = () => chrome.tabs.create({ url: "https://www.youtube.com/" });

  watchSettings(() => { applyTheme(getSettings().theme, document.documentElement); syncPower(); });
  onChange(() => { labels(); syncPower(); list.signature = ""; list.update(list.tasks); });
  onEvent(PROTOCOL.state.SNAPSHOT, message => list.update(message.tasks));

  const initial = await sendCommand(PROTOCOL.cmd.LIST);
  list.update(initial?.tasks || []);
}

main().catch(error => console.error("[liquid] popup:", error));