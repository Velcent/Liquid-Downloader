import { icon } from "../ui/icons.js";

const q = new URLSearchParams(location.search);
const id = Number(q.get("id"));
const s = document.documentElement.style;
for (const key of ["acc", "acc2", "hair2", "chip"]) {
  if (q.get(key)) s.setProperty("--" + key, q.get(key));
}
s.setProperty("color-scheme", q.get("light") === "1" ? "light" : "dark");

const b = document.getElementById("b");
b.innerHTML = icon("openExternal");
b.title = "Buka file";
b.addEventListener("click", () => {
  chrome.downloads.open(id).catch(() => chrome.downloads.show(id));
});