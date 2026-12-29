const q = new URLSearchParams(location.search);
const id = Number(q.get("id"));
const s = document.documentElement.style;
if (q.get("acc"))   s.setProperty("--acc", q.get("acc"));
if (q.get("acc2"))  s.setProperty("--acc2", q.get("acc2"));
if (q.get("hair2")) s.setProperty("--hair2", q.get("hair2"));
if (q.get("chip"))  s.setProperty("--chip", q.get("chip"));
s.setProperty("color-scheme", q.get("light") === "1" ? "light" : "dark");
document.getElementById("b").addEventListener("click", () => {
  chrome.downloads.open(id).catch(e => console.warn("[YTAF] open:", e));
});