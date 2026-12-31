let host = null, timer = 0;
export function toast(message, { error = false } = {}) {
  if (!host) {
    host = document.createElement("div");
    host.className = "ld-toast ld-scope";
    host.setAttribute("role", "status");
    document.body.appendChild(host);
  }
  const scope = document.getElementById("liquid-root") || document.querySelector(".ld-scope");
  if (scope) host.style.cssText = scope.style.cssText;
  host.textContent = message;
  host.classList.toggle("error", error);
  host.classList.add("show");
  clearTimeout(timer);
  timer = setTimeout(() => host.classList.remove("show"), 2600);
}