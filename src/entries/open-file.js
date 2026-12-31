const query = new URLSearchParams(location.search);
const id = Number(query.get("id"));
const style = document.documentElement.style;
for (const key of ["acc", "acc2", "txt", "sub", "popTint", "hair2"]) {
  if (query.get(key)) style.setProperty("--" + key, query.get(key));
}
style.colorScheme = query.get("light") === "1" ? "light" : "dark";
document.getElementById("b").addEventListener("click", () => {
  chrome.downloads.open(id).catch(() => window.close());
});