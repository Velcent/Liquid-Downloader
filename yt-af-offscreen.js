// yt-af-offscreen.js — membuat blob: URL untuk file hasil unduhan (SW tidak punya createObjectURL).
const urls = new Map();
let idleTimer = 0;
function poke(){ clearTimeout(idleTimer); idleTimer = setTimeout(()=>{ if(!urls.size && !self.__ytafMergeBusy) window.close(); }, 60000); }
navigator.serviceWorker.addEventListener("message", (e) => {
  const port = e.ports && e.ports[0]; if(!port) return;
  const d = e.data || {};
  if(d.type === "make-url" && d.blob){ const url = URL.createObjectURL(d.blob); urls.set(url, d.blob); port.postMessage({ url }); }
  else if(d.type === "revoke" && d.url){ try{ URL.revokeObjectURL(d.url); }catch(err){} urls.delete(d.url); port.postMessage({ ok:true }); }
  poke();
});
if (navigator.serviceWorker.startMessages) navigator.serviceWorker.startMessages();
poke();