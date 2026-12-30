const TAG = "__YTAF_DL__";
const $ = s => document.querySelector(s);
const list = $("#list"), sum = $("#sum"), pop = $("#pop"), scrim = $("#scrim");
const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;

const THEMES = {
  dark:{name:"Dark",light:false,tint:"#0b0e13",acc:"#e9c87e",acc2:"#f6e3b4",txt:"#f5f2ea",sub:"#a7a294",onAcc:"#141210"},
  light:{name:"Light",light:true,tint:"#f7f3ea",acc:"#8f6128",acc2:"#b5813a",txt:"#241f18",sub:"#5f5747",onAcc:"#ffffff"},
  pink:{name:"Pink",light:false,tint:"#160d12",acc:"#ff7fb0",acc2:"#ffc2d8",txt:"#ffeef5",sub:"#c98ba4",onAcc:"#2a0f1c"},
  green:{name:"Green",light:false,tint:"#0a120d",acc:"#3ddc97",acc2:"#a9f0cf",txt:"#eafcf2",sub:"#8fbfa8",onAcc:"#0a1f14"},
  purple:{name:"Purple",light:false,tint:"#100c19",acc:"#b78cff",acc2:"#e0ccff",txt:"#f3edff",sub:"#a795c9",onAcc:"#1d1230"},
  blue:{name:"Blue",light:false,tint:"#0a0f18",acc:"#5eb0ff",acc2:"#bcdcff",txt:"#ecf4ff",sub:"#8fa6c9",onAcc:"#0c1a2e"},
  yellow:{name:"Yellow",light:false,tint:"#120e06",acc:"#ffcf4d",acc2:"#ffe9ad",txt:"#fff8e6",sub:"#c9b586",onAcc:"#241a06"},
  orange:{name:"Orange",light:false,tint:"#130c06",acc:"#ff9448",acc2:"#ffd0a8",txt:"#fff2e8",sub:"#c9a184",onAcc:"#2a1408"},
  teal:{name:"Teal",light:false,tint:"#071110",acc:"#38e0c8",acc2:"#b0f5ea",txt:"#e9fcf8",sub:"#87c2b8",onAcc:"#062421"}
};
const ORDER = ["dark","light","pink","green","purple","blue","yellow","orange","teal"];
let themeName = "dark", maxConn = 8, maxPar = 3, items = [], popKind = null;
let lastStructSig = "", prevIds = new Set();
const REF = new Map();

const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const size = b => !b ? "—" : b >= 1073741824 ? (b/1073741824).toFixed(2)+" GB" : (b/1048576).toFixed(1)+" MB";
const sp = b => !b || b < 1 ? "0 B/s"
  : b >= 1073741824 ? (b/1073741824).toFixed(2)+" GB/s"
  : b >= 1048576    ? (b/1048576).toFixed(1)+" MB/s"
  : b >= 1024       ? (b/1024).toFixed(1)+" KB/s"
  : Math.round(b)+" B/s";
const pad2 = n => (n<10?"0":"")+n;
function eta(s){ if(!isFinite(s)||s<0) return "—"; s=Math.round(s); const h=Math.floor(s/3600),m=Math.floor((s%3600)/60),d=s%60;
  return h? h+":"+pad2(m)+":"+pad2(d) : m+":"+pad2(d); }
const rgba = (h,a)=>{const c=[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];return `rgba(${c[0]},${c[1]},${c[2]},${a})`;};

const I = {
  theme:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.9 0 1.6-.7 1.6-1.7 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1a1.6 1.6 0 0 1 1.6-1.7h2c3 0 5.5-2.5 5.5-5.5C22 6 17.5 2 12 2z"/><circle cx="13.5" cy="6.5" r="1.1" fill="currentColor"/><circle cx="17.5" cy="10.5" r="1.1" fill="currentColor"/><circle cx="8.5" cy="7.5" r="1.1" fill="currentColor"/></svg>',
  gear:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.1"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  lang:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M13.8 4.2H6.6a3.4 3.4 0 0 0-3.4 3.4v5.2a3.4 3.4 0 0 0 3.4 3.4h1v2.9c0 .55.64.85 1.06.5l3.94-3.4h4.8a3.4 3.4 0 0 0 3.4-3.4v-2.6"/><path d="M9.3 13.4 12 7.4l2.7 6M10.2 11.4h3.6" stroke-width="1.5"/><path d="M18.4 2.2 19.5 4.3 21.6 5.4 19.5 6.5 18.4 8.6 17.3 6.5 15.2 5.4 17.3 4.3Z" fill="currentColor" stroke="none"/></svg>',
  pause:'<svg viewBox="0 0 24 24" fill="currentColor"><rect x="7" y="5" width="3.6" height="14" rx="1.8"/><rect x="13.4" y="5" width="3.6" height="14" rx="1.8"/></svg>',
  play:'<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M8.2 5.6v12.8L18.6 12Z"/></svg>',
  close:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  trash:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9.5 7V5.6A1.6 1.6 0 0 1 11.1 4h1.8a1.6 1.6 0 0 1 1.6 1.6V7"/><path d="m6.3 7 .8 11.3a2 2 0 0 0 2 1.9h5.8a2 2 0 0 0 2-1.9L17.7 7"/><path d="M10 11.2v5M14 11.2v5"/></svg>',
  dl:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v10m0 0 4-4m-4 4-4-4"/><path d="M4 16.5v1A3.5 3.5 0 0 0 7.5 21h9a3.5 3.5 0 0 0 3.5-3.5v-1"/></svg>',
  open:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>',
  folder:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  yt:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21.6 7.2a2.8 2.8 0 0 0-2-2C17.9 4.8 12 4.8 12 4.8s-5.9 0-7.6.4a2.8 2.8 0 0 0-2 2A29 29 0 0 0 2 12a29 29 0 0 0 .4 4.8 2.8 2.8 0 0 0 2 2c1.7.4 7.6.4 7.6.4s5.9 0 7.6-.4a2.8 2.8 0 0 0 2-2A29 29 0 0 0 22 12a29 29 0 0 0-.4-4.8zM10 15.2V8.8l5.2 3.2z"/></svg>',
  check:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5.5 5.5L20 6.5"/></svg>'
};
const STATE_LBL = {queued:"Antre",downloading:"Mengunduh",paused:"Dijeda",waiting:"Menunggu",saving:"Menyimpan",done:"Selesai",error:"Gagal"};

function applyTheme(name){
  themeName = THEMES[name] ? name : "dark";
  const t = THEMES[themeName], s = document.documentElement.style;
  document.documentElement.classList.toggle("light", !!t.light);
  s.setProperty("--txt",t.txt); s.setProperty("--sub",t.sub); s.setProperty("--acc",t.acc); s.setProperty("--acc2",t.acc2); s.setProperty("--onAcc",t.onAcc);
  s.setProperty("--hair",t.light?"rgba(70,52,28,.30)":"rgba(255,255,255,.12)");
  s.setProperty("--hair2",t.light?"rgba(70,52,28,.16)":"rgba(255,255,255,.07)");
  s.setProperty("--chip",t.light?"rgba(70,52,28,.08)":"rgba(255,255,255,.06)");
  s.setProperty("--surfTint",rgba(t.tint,t.light?.97:.94));
  s.setProperty("--popTint",rgba(t.tint,t.light?.99:.97));
  s.setProperty("--edgeHi",t.light?"rgba(255,255,255,.95)":"rgba(255,255,255,.18)");
  s.setProperty("--edgeIn",t.light?"rgba(70,52,28,.18)":"rgba(255,255,255,.06)");
  s.setProperty("--shadow",t.light?"0 24px 70px rgba(70,52,28,.30)":"0 24px 70px rgba(0,0,0,.38)");
  s.setProperty("--popShadow",t.light?"0 18px 50px rgba(70,52,28,.28)":"0 18px 50px rgba(0,0,0,.45)");
  document.documentElement.style.colorScheme = t.light?"light":"dark";
}

function cmd(c, extra){ return chrome.runtime.sendMessage(Object.assign({[TAG]:"cmd",cmd:c}, extra||{})).catch(()=>null); }

function meta(it){ if(it.kind==="merge") return it.meta||"Video + Audio → MP4"; return [it.client||"?", "#"+it.itag, it.segCount?it.segDone+"/"+it.segCount+" bagian":""].filter(Boolean).join(" · "); }
function stat(it){
  if(it.state==="downloading"){ const t=it.total?" / "+size(it.total):""; const e=it.total&&it.speed>1024?" · "+eta((it.total-it.got)/it.speed):"";
    return size(it.got)+t+" · "+sp(it.speed)+e; }
  if(it.state==="queued") return "Menunggu giliran…";
  if(it.state==="waiting") return it.err||"Menunggu link baru…";
  if(it.state==="paused") return size(it.got)+(it.total?" / "+size(it.total):"")+" · dijeda";
  if(it.state==="saving") return it.kind==="merge" ? (it.mergeMsg||"Menggabungkan…") : "Menyimpan ke folder unduhan…";
  if(it.state==="done") return size(it.total||it.got)+" · tersimpan di folder unduhan";
  return it.err||"Gagal mengunduh";
}
function btns(it){
  const b=(act,icon,title,danger)=>`<button class="ib${danger?" danger":""}" data-act="${act}" data-id="${it.id}" title="${title}">${icon}</button>`;
  if(it.state==="done") return b("open",I.open,"Buka file")+b("show",I.folder,"Tampilkan di folder")+b("remove",I.trash,"Hapus dari daftar");
  const first=(it.state==="downloading"||it.state==="queued"||it.state==="saving")?b("pause",I.pause,"Jeda"):b("resume",I.play,it.state==="error"?"Coba lagi":"Lanjut");
  return first+b("remove",I.close,"Batalkan",true);
}
function rowHtml(it, anim){
  const pct=it.total?Math.min(100,it.got/it.total*100):(it.segCount?it.segDone/it.segCount*100:0);
  const indet=it.state==="downloading"&&!it.total;
  return `<div class="row${anim?" anim":""}" data-id="${it.id}" data-state="${it.state}">
    <div class="top"><div class="info"><div class="name" title="${esc(it.name)}">${esc(it.name)}</div><div class="meta">${esc(meta(it))}</div></div>
    <div class="act">${btns(it)}</div></div>
    <div class="track"><div class="fill${indet?" indet":""}" style="width:${pct}%"></div></div>
    <div class="stats"><span class="pct">${it.total||it.segCount?Math.floor(pct)+"%":"—"}</span>
    <span class="stat">${esc(stat(it))}</span><span class="state">${STATE_LBL[it.state]||it.state}</span></div>
  </div>`;
}
function render(animId){
  REF.clear();
  if(!items.length){
    list.innerHTML=`<div class="empty">${I.dl}<div>Belum ada unduhan</div><p>Klik ikon unduh pada daftar format untuk mulai. Unduhan tetap lanjut walau tab ditutup.</p></div>`;
  } else {
    list.innerHTML=items.map(it=>rowHtml(it,!RM&&it.id===animId)).join("");
    for(const it of items){
      const el=list.querySelector('.row[data-id="'+it.id+'"]');
      if(el) REF.set(it.id,{el,fill:el.querySelector(".fill"),pct:el.querySelector(".pct"),stat:el.querySelector(".stat"),meta:el.querySelector(".meta")});
    }
  }
  tick();
}
function tick(){
  const act=items.filter(x=>x.state==="downloading").length, que=items.filter(x=>x.state==="queued"||x.state==="waiting").length,
    done=items.filter(x=>x.state==="done").length, agg=items.reduce((a,x)=>a+(x.state==="downloading"?x.speed||0:0),0);
  sum.textContent=items.length? `${act} aktif · ${que} antre · ${done} selesai`+(agg>0?" · "+sp(agg):"") : "Tidak ada unduhan";
  for(const it of items){
    const r=REF.get(it.id); if(!r) continue;
    const pct=it.total?Math.min(100,it.got/it.total*100):(it.segCount?it.segDone/it.segCount*100:0);
    r.fill.style.width=pct+"%";
    r.fill.classList.toggle("indet",it.state==="downloading"&&!it.total);
    r.pct.textContent=it.total||it.segCount?Math.floor(pct)+"%":"—";
    r.stat.textContent=stat(it); r.meta.textContent=meta(it);
  }
}
function applySnapshot(listData, settings){
  if(settings){ maxConn=settings.maxConn; maxPar=settings.maxPar; if(popKind==="settings")renderPop(); }
  const old=prevIds; items=listData||[];
  const sig=items.map(x=>x.id+":"+x.state).join("|");
  if(sig!==lastStructSig){ lastStructSig=sig; const nw=items.find(x=>!old.has(x.id)); render(nw?nw.id:null); }
  else tick();
  prevIds=new Set(items.map(x=>x.id));
}
function renderPop(){
  if(popKind==="settings"){
    pop.classList.add("popset");
    const chips=(attr,cur)=>{ let h=""; for(let n=1;n<=8;n++) h+=`<button class="chip${n===cur?" sel":""}" data-${attr}="${n}" title="${n}">${n}</button>`; return h; };
    pop.innerHTML=`<div class="popttl">Pengaturan<button class="ib" data-act="closepop" title="Tutup">${I.close}</button></div>
      <div class="setsec"><div class="setlbl">Koneksi / item <span>maks 8</span></div><div class="chips">${chips("setconn",maxConn)}</div></div>
      <div class="setsec"><div class="setlbl">Unduhan paralel <span>maks 8</span></div><div class="chips">${chips("setpar",maxPar)}</div></div>
      <div class="setnote">Koneksi ganda mengunduh beberapa bagian file sekaligus. Perubahan langsung berlaku; antrean menyesuaikan otomatis.</div>`;
  } else if(popKind==="lang"){
    pop.classList.remove("popset");
    pop.innerHTML=`<div class="popttl">Bahasa<button class="ib" data-act="closepop" title="Tutup">${I.close}</button></div>`+
      (window.YTAF_I18N?YTAF_I18N.langs():[]).map(([k,label])=>{
        const fl=YTAF_I18N.flag(k).replace('viewBox="0 0 20 14"','viewBox="0 0 20 14" preserveAspectRatio="xMidYMid slice"');
        return `<button class="sw${k===YTAF_I18N.get()?" sel":""}" data-lang="${k}" title="${YTAF_I18N.tip(k)}"><span class="dotwrap"><span class="dot" style="background:none;overflow:hidden">${fl}</span><span class="ck">${I.check}</span></span><span>${label}</span></button>`;
      }).join("");
  } else {
    pop.classList.remove("popset");
    pop.innerHTML=`<div class="popttl">Tema<button class="ib" data-act="closepop" title="Tutup">${I.close}</button></div>`+
      ORDER.map(k=>{ const t=THEMES[k];
        return `<button class="sw${k===themeName?" sel":""}" data-theme="${k}" title="${t.name}"><span class="dotwrap"><span class="dot" style="background:linear-gradient(135deg,${t.acc},${t.tint},${t.acc2})"></span><span class="ck">${I.check}</span></span><span>${t.name}</span></button>`;
      }).join("");
  }
}
function openPop(kind){ popKind=kind; renderPop(); pop.classList.add("open"); scrim.classList.add("open"); }
function closePop(){ popKind=null; pop.classList.remove("open"); scrim.classList.remove("open"); }

$("#themeBtn").innerHTML=I.theme; $("#setBtn").innerHTML=I.gear;
$("#clearBtn").innerHTML=I.trash+" Bersihkan"; $("#ytBtn").innerHTML=I.yt+" Buka YouTube";
if (RM) document.querySelector(".logo")?.pauseAnimations?.();
$("#themeBtn").onclick=()=>popKind==="theme"?closePop():openPop("theme");
$("#setBtn").onclick=()=>popKind==="settings"?closePop():openPop("settings");
scrim.onclick=closePop;
$("#clearBtn").onclick=()=>cmd("clear");
$("#ytBtn").onclick=()=>chrome.tabs.create({url:"https://www.youtube.com/"});

document.addEventListener("click", e=>{
  const b=e.target.closest("button"); if(!b) return;
  if(b.dataset.theme){ applyTheme(b.dataset.theme); cmd("settings",{set:{theme:b.dataset.theme}}); renderPop(); return; }
  if(b.dataset.lang){ if(window.YTAF_I18N)YTAF_I18N.set(b.dataset.lang); closePop(); return; }
  if(b.dataset.setconn){ maxConn=+b.dataset.setconn; cmd("settings",{set:{maxConn}}); renderPop(); return; }
  if(b.dataset.setpar){ maxPar=+b.dataset.setpar; cmd("settings",{set:{maxPar}}); renderPop(); return; }
  const act=b.dataset.act; if(!act) return;
  if(act==="closepop") return closePop();
  const id=b.dataset.id;
  if(act==="pause") cmd("pause",{id});
  else if(act==="resume") cmd("resume",{id});
  else if(act==="remove") cmd("remove",{id});
  else if(act==="open"){
    const it=items.find(x=>String(x.id)===String(id));
    if(it && it.downloadId!=null) chrome.downloads.open(it.downloadId).catch(()=>cmd("open",{id}));
    else cmd("open",{id});
  }
  else if(act==="show") cmd("show",{id});
});

chrome.runtime.onMessage.addListener(m=>{
  if(!m || m[TAG]!=="state") return;
  applySnapshot(m.items, m.settings);
});
chrome.storage.onChanged.addListener((ch,area)=>{
  if(area==="local"&&ch.ytafSettings){ const s=ch.ytafSettings.newValue||{};
    if(s.theme)applyTheme(s.theme); if(s.maxConn)maxConn=s.maxConn; if(s.maxPar)maxPar=s.maxPar;
    if(popKind)renderPop(); }
});

(async()=>{
  const r=await cmd("list");
  if(r) applySnapshot(r.items, r.settings);
  const st=(await chrome.storage.local.get("ytafSettings")).ytafSettings||{};
  applyTheme(st.theme||"dark");
  if(!items.length) render();
})();

if (window.YTAF_I18N) {
  const st = document.createElement("style");
  st.textContent = "#pop .dot svg{width:100%;height:100%;display:block;border-radius:inherit}";
  document.head.appendChild(st);
  $("#setBtn").insertAdjacentHTML("beforebegin", '<button id="langBtn" class="ib" title="Bahasa" aria-haspopup="dialog" aria-expanded="false"></button>');
  $("#langBtn").innerHTML = I.lang;
  $("#langBtn").onclick = () => popKind === "lang" ? closePop() : openPop("lang");
  YTAF_I18N.observe(document.body);
  YTAF_I18N.on(() => { render(); if (popKind) renderPop(); });
}

// ---------- saklar master on/off ----------
(() => {
  const I_POWER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 3.5v7.5"/><path d="M7.2 6.2a7.5 7.5 0 1 0 9.6 0"/></svg>';
  const st = document.createElement("style");
  st.textContent = `
.ib.power{color:var(--acc);border-color:color-mix(in srgb,var(--acc) 45%,var(--hair2));box-shadow:0 0 10px color-mix(in srgb,var(--acc) 28%,transparent)}
.ib.power:hover{border-color:var(--acc);background:var(--chip)}
.ib.power.off{color:var(--sub);border-color:var(--hair2);box-shadow:none}
.offnote{margin:0 16px 10px;padding:8px 12px;border-radius:12px;border:1px solid var(--hair2);background:var(--chip);color:var(--sub);font-size:10.5px;letter-spacing:.04em;display:flex;align-items:center;gap:8px}
.offnote svg{width:13px;height:13px;flex:none}`;
  document.head.appendChild(st);
  $("#setBtn").insertAdjacentHTML("afterend", '<button id="powerBtn" class="ib power" aria-pressed="true"></button>');
  $(".head").insertAdjacentHTML("afterend", '<div id="offNote" class="offnote" hidden>' + I_POWER + '<span>Panel YouTube nonaktif — unduhan tetap berjalan</span></div>');
  const btn = $("#powerBtn"), note = $("#offNote");
  btn.innerHTML = I_POWER;
  let on = true;
  const sync = v => {
    on = v !== false;
    btn.classList.toggle("off", !on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.title = on ? "Nonaktifkan di YouTube" : "Aktifkan di YouTube";
    note.hidden = on;
  };
  btn.onclick = () => { const next = !on; sync(next); cmd("settings", { set: { enabled: next } }); };
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area === "local" && ch.ytafSettings) sync((ch.ytafSettings.newValue || {}).enabled);
  });
  chrome.storage.local.get("ytafSettings").then(o => sync((o.ytafSettings || {}).enabled));
})();