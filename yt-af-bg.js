// yt-af-bg.js — klik ikon toolbar → toggle panel di tab YouTube aktif.
chrome.action.onClicked.addListener(async (tab) => {
  const isYT = tab.url && /^https:\/\/([a-z0-9-]+\.)*youtube\.com\//i.test(tab.url);
  if (isYT) {
    try { await chrome.tabs.sendMessage(tab.id, { __YTAF_CMD__: "toggle" }); return; }
    catch (e) { /* content script belum siap (tab lama, habis reload ekstensi) */ }
  }
  chrome.tabs.create({ url: "https://www.youtube.com/" });
});