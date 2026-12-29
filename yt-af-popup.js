// yt-af-popup.js — panel unduhan di toolbar (style sama dengan panel di halaman).
// Sumber data: service worker (yt-af-bg.js). Setting tersinkron lewat chrome.storage.local.
const TAG = "__YTAF_DL__";
const $ = s => document.querySelector(s);
const list = $("#list"), sum = $("#sum"), pop = $("#pop"), scrim = $("#scrim");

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

const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const size = b => !b ? "—" : b >= 1073741824 ? (b/1073741824).toFixed(2)+" GB" : (b/1048576).toFixed(1)+" MB";
const sp = b => !b || b < 1 ? "0 B/s"
  : b >= 1073741824 ? (b / 1073741824).toFixed(2) + " GB/s"
  : b >= 1048576    ? (b / 1048576).toFixed(1) + " MB/s"
  : b >= 1024       ? (b / 1024).toFixed(1) + " KB/s"
  : Math.round(b) + " B/s";
const pad2 = n => (n<10?"0":"")+n;
function eta(s){ if(!isFinite(s)||s<0) return "—"; s=Math.round(s); const h=Math.floor(s/3600),m=Math.floor((s%3600)/60),d=s%60;
  return h? h+":"+pad2(m)+":"+pad2(d) : m+":"+pad2(d); }
const rgba = (h,a)=>{const c=[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];return `rgba(${c[0]},${c[1]},${c[2]},${a})`;};

const I = {
  theme:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.9 0 1.6-.7 1.6-1.7 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1a1.6 1.6 0 0 1 1.6-1.7h2c3 0 5.5-2.5 5.5-5.5C22 6 17.5 2 12 2z"/><circle cx="13.5" cy="6.5" r="1.1" fill="currentColor"/><circle cx="17.5" cy="10.5" r="1.1" fill="currentColor"/><circle cx="8.5" cy="7.5" r="1.1" fill="currentColor"/></svg>',
  gear:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.1"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  pause:'<svg viewBox="0 0 24 24" fill="currentColor"><rect x="7" y="5" width="3.6" height="14" rx="1.8"/><rect x="13.4" y="5" width="3.6" height="14" rx="1.8"/></svg>',
  play:'<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M8.2 5.6v12.8L18.6 12Z"/></svg>',
  close:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  trash:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9.5 7V5.6A1.6 1.6 0 0 1 11.1 4h1.8a1.6 1.6 0 0 1 1.6 1.6V7"/><path d="m6.3 7 .8 11.3a2 2 0 0 0 2 1.9h5.8a2 2 0 0 0 2-1.9L17.7 7"/><path d="M10 11.2v5M14 11.2v5"/></svg>',
  dl:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v10m0 0 4-4m-4 4-4-4"/><path d="M4 16.5v1A3.5 3.5 0 0 0 7.5 21h9a3.5 3.5 0 0 0 3.5-3.5v-1"/></svg>',
  open:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>',
  folder:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  yt:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21.6 7.2a2.8 2.8 0 0 0-2-2C17.9 4.8 12 4.8 12 4.8s-5.9 0-7.6.4a2.8 2.8 0 0 0-2 2A29 29 0 0 0 2 12a29 29 0 0 0 .4 4.8 2.8 2.8 0 0 0 2 2c1.7.4 7.6.4 7.6.4s5.9 0 7.6-.4a2.8 2.8 0 0 0 2-2A29 29 0 0 0 22 12a29 29 0 0 0-.4-4.8zM10 15.2V8.8l5.2 3.2z"/></svg>',
  minus:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 12h14"/></svg>',
  plus:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>'
};
const STATE_LBL = {queued:"Antre",downloading:"Mengunduh",paused:"Dijeda",waiting:"Menunggu",saving:"Menyimpan",done:"Selesai",error:"Gagal"};

function applyTheme(name){
  themeName = THEMES[name] ? name : "dark";
  const t = THEMES[themeName], s = document.documentElement.style;
  s.setProperty("--txt",t.txt); s.setProperty("--sub",t.sub); s.setProperty("--acc",t.acc); s.setProperty("--acc2",t.acc2); s.setProperty("--onAcc",t.onAcc);
  s.setProperty("--hair",t.light?"rgba(70,52,28,.30)":"rgba(255,255,255,.12)");
  s.setProperty("--hair2",t.light?"rgba(70,52,28,.16)":"rgba(255,255,255,.07)");
  s.setProperty("--chip",t.light?"rgba(70,52,28,.08)":"rgba(255,255,255,.06)");
  s.setProperty("--surfTint",rgba(t.tint,t.light?.97:.94));
  s.setProperty("--popTint",rgba(t.tint,t.light?.99:.97));
  s.setProperty("--edgeHi",t.light?"rgba(255,255,255,.95)":"rgba(255,255,255,.18)");
  s.setProperty("--shadow",t.light?"0 24px 70px rgba(70,52,28,.30)":"0 24px 70px rgba(0,0,0,.38)");
  document.documentElement.style.colorScheme = t.light?"light":"dark";
}

function cmd(c, extra){ return chrome.runtime.sendMessage(Object.assign({[TAG]:"cmd",cmd:c}, extra||{})).catch(()=>null); }

function stat(it){
  if(it.state==="downloading"){ const t=it.total?" / "+size(it.total):""; const e=it.total&&it.speed>1024?" · "+eta((it.total-it.got)/it.speed):"";
    return size(it.got)+t+" · "+sp(it.speed)+e; }
  if(it.state==="queued") return "Menunggu giliran…";
  if(it.state==="waiting") return it.err||"Menunggu link baru…";
  if(it.state==="paused") return size(it.got)+(it.total?" / "+size(it.total):"")+" · dijeda";
  if(it.state==="saving") return "Menyimpan ke folder unduhan…";
  if(it.state==="done") return size(it.total||it.got)+" · tersimpan";
  return it.err||"Gagal";
}
function btns(it){
  const b=(act,icon,title,danger)=>`<button class="ib${danger?" danger":""}" data-act="${act}" data-id="${it.id}" title="${title}">${icon}</button>`;
  if(it.state==="done") return b("open",I.open,"Buka file")+b("show",I.folder,"Tampilkan di folder")+b("remove",I.trash,"Hapus dari daftar");
  const first=(it.state==="downloading"||it.state==="queued"||it.state==="saving")?b("pause",I.pause,"Jeda"):b("resume",I.play,it.state==="error"?"Coba lagi":"Lanjut");
  return first+b("remove",I.close,"Batalkan",true);
}
function rowHtml(it){
  const pct=it.total?Math.min(100,it.got/it.total*100):(it.segCount?it.segDone/it.segCount*100:0);
  const indet=it.state==="downloading"&&!it.total;
  const meta=[it.client||"?", "#"+it.itag, it.segCount?it.segDone+"/"+it.segCount+" bagian":""].filter(Boolean).join(" · ");
  return `<div class="row" data-id="${it.id}">
    <div class="top"><div class="info"><div class="name" title="${esc(it.name)}">${esc(it.name)}</div><div class="meta">${esc(meta)}</div></div>
    <div class="act">${btns(it)}</div></div>
    <div class="track"><div class="fill${indet?" indet":""}" style="width:${pct}%"></div></div>
    <div class="stats"><span class="pct">${it.total?Math.floor(pct)+"%":(it.segCount?Math.floor(pct)+"%":"—")}</span>
    <span class="stat">${esc(stat(it))}</span><span class="state" data-s="${it.state}">${STATE_LBL[it.state]||it.state}</span></div>
  </div>`;
}
function render(){
  if(!items.length){ list.innerHTML=`<div class="empty">${I.dl}<div>Belum ada unduhan</div><p>Buka video YouTube, lalu klik ikon unduh pada daftar format.</p></div>`; }
  else list.innerHTML=items.map(rowHtml).join("");
  const act=items.filter(x=>x.state==="downloading").length, que=items.filter(x=>x.state==="queued"||x.state==="waiting").length,
    done=items.filter(x=>x.state==="done").length, agg=items.reduce((a,x)=>a+(x.state==="downloading"?x.speed||0:0),0);
  sum.textContent=items.length? `${act} aktif · ${que} antre · ${done} selesai`+(agg>0?" · "+sp(agg):"") : "Tidak ada unduhan";
}

function renderPop(){
  if(popKind==="theme"){
    pop.innerHTML=`<div class="pophead"><b>Tema</b><button class="ib" data-act="closepop">${I.close}</button></div>
      <div class="themes">${ORDER.map(k=>{const t=THEMES[k];
        return `<button class="sw${k===themeName?" sel":""}" data-theme="${k}"><span class="dot" style="background:linear-gradient(135deg,${t.acc},${t.tint},${t.acc2})"></span><span>${t.name}</span></button>`;}).join("")}</div>`;
  } else {
    const step=(key,lbl,val)=>`<div class="stepper"><span class="lbl">${lbl}</span>
      <button class="ib" data-set="${key}" data-d="-1">${I.minus}</button><span class="val">${val}</span>
      <button class="ib" data-set="${key}" data-d="1">${I.plus}</button></div>`;
    pop.innerHTML=`<div class="pophead"><b>Pengaturan unduhan</b><button class="ib" data-act="closepop">${I.close}</button></div>
      <h4>Koneksi</h4>${step("maxConn","Koneksi per item (1–8)",maxConn)}${step("maxPar","Unduhan paralel (1–8)",maxPar)}
      <p class="note">Perubahan berlaku langsung dan tersinkron dengan panel di halaman YouTube. Unduhan berjalan di background ekstensi, jadi tetap lanjut walau tab ditutup.</p>`;
  }
}
function openPop(kind){ popKind=kind; renderPop(); pop.classList.add("open"); scrim.classList.add("open"); }
function closePop(){ popKind=null; pop.classList.remove("open"); scrim.classList.remove("open"); }

$("#themeBtn").innerHTML=I.theme; $("#setBtn").innerHTML=I.gear;
$("#clearBtn").innerHTML=I.trash+" Bersihkan"; $("#ytBtn").innerHTML=I.yt+" Buka YouTube";
$("#themeBtn").onclick=()=>popKind==="theme"?closePop():openPop("theme");
$("#setBtn").onclick=()=>popKind==="settings"?closePop():openPop("settings");
scrim.onclick=closePop;
$("#clearBtn").onclick=()=>cmd("clear");
$("#ytBtn").onclick=()=>chrome.tabs.create({url:"https://www.youtube.com/"});

document.addEventListener("click", e=>{
  const b=e.target.closest("button"); if(!b) return;
  if(b.dataset.theme){ applyTheme(b.dataset.theme); cmd("settings",{set:{theme:b.dataset.theme}}); renderPop(); return; }
  if(b.dataset.set){ const key=b.dataset.set, d=+b.dataset.d;
    const val=Math.min(8,Math.max(1,(key==="maxConn"?maxConn:maxPar)+d));
    if(key==="maxConn")maxConn=val; else maxPar=val;
    cmd("settings",{set:{[key]:val}}); renderPop(); return; }
  const act=b.dataset.act; if(!act) return;
  if(act==="closepop") return closePop();
  const id=b.dataset.id;
  if(act==="pause") cmd("pause",{id});
  else if(act==="resume") cmd("resume",{id});
  else if(act==="remove") cmd("remove",{id});
  else if(act==="open"){
    const it=items.find(x=>String(x.id)===String(id));
    if(it && it.downloadId!=null) chrome.downloads.open(it.downloadId).catch(e=>console.warn("[YTAF] open:",e));
    else cmd("open",{id});
  }
  else if(act==="show") cmd("show",{id});
});

chrome.runtime.onMessage.addListener(m=>{
  if(!m || m[TAG]!=="state") return;
  items=m.items||[];
  if(m.settings){ maxConn=m.settings.maxConn; maxPar=m.settings.maxPar; if(popKind==="settings")renderPop(); }
  render();
});
chrome.storage.onChanged.addListener((ch,area)=>{
  if(area==="local"&&ch.ytafSettings){ const s=ch.ytafSettings.newValue||{};
    if(s.theme)applyTheme(s.theme); if(s.maxConn)maxConn=s.maxConn; if(s.maxPar)maxPar=s.maxPar;
    if(popKind)renderPop(); }
});

(async()=>{
  const r=await cmd("list");
  if(r){ items=r.items||[]; if(r.settings){maxConn=r.settings.maxConn;maxPar=r.settings.maxPar;} }
  const st=(await chrome.storage.local.get("ytafSettings")).ytafSettings||{};
  applyTheme(st.theme||"dark");
  render();
})();