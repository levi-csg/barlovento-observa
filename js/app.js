/* Barlovento Observa — lógica del visor (según el prototipo del diseño).
   Los datos se leen de los CSV de datos/ mediante js/datos.js. */
(async function () {
const APP = document.getElementById("appName").textContent.trim();
document.getElementById("lgNote").textContent = "Intensidad referencial de " + APP;

const SECTORS = {
  Costa:["Costa Norte","Costa Centro","Costa Sur"],
  Sierra:["Sierra Norte Occidental","Sierra Norte Oriental","Sierra Centro Occidental","Sierra Centro Oriental","Sierra Sur Occidental","Sierra Sur Oriental"],
  Selva:["Selva Norte Alta","Selva Norte Baja","Selva Central","Selva Sur"]
};
const macroOf = s => Object.keys(SECTORS).find(m=>SECTORS[m].includes(s));
const ALL_LBL = {Costa:"Toda la costa",Sierra:"Toda la sierra",Selva:"Toda la selva"};

// Catálogo y precipitación diaria desde los CSV (ausente = sin dato)
const {D, DAYS, FIRST, LAST, LOAD} = await window.cargarDatos();
const NOGEO = D.filter(s=>!s.geo);
const DEPS = [...new Set(D.filter(s=>s.geo).map(s=>s.dep))].sort((a,b)=>a.localeCompare(b,"es"));

const pad = n => String(n).padStart(2,"0");
const toISO = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const fromISO = s => { const [y,m,d]=s.split("-").map(Number); return new Date(y,m-1,d||1); };
const addDays = (s,n) => { const d=fromISO(s); d.setDate(d.getDate()+n); return toISO(d); };
const longDate = s => fromISO(s).toLocaleDateString("es-PE",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
const shortDate = s => fromISO(s).toLocaleDateString("es-PE",{day:"numeric",month:"short"});
const monthName = ym => { const t=fromISO(ym+"-01").toLocaleDateString("es-PE",{month:"long",year:"numeric"}); return t.charAt(0).toUpperCase()+t.slice(1); };
// Marca discreta para lecturas únicas de 24 h (estado_dato = acum24)
const a24 = r => r && r.a ? '<sup class="a24" title="Lectura única de 24 h">*</sup>' : "";

const BINS = [
  {max:2,c:"#E1F1F5",l:"Débil",r:"0–2"},{max:10,c:"#A6D6E3",l:"Ligera",r:"2–10"},{max:25,c:"#5AA8C8",l:"Moderada",r:"10–25"},
  {max:50,c:"#2A78A8",l:"Fuerte",r:"25–50"},{max:80,c:"#1F4D86",l:"Muy fuerte",r:"50–80"},{max:Infinity,c:"#3A1F66",l:"Extrema",r:"> 80"}];
const bin = v => BINS.find(b=>v<=b.max);
const color = v => v<=0 ? "#FFFFFF" : bin(v).c;
const label = v => v<=0 ? "Sin lluvia" : bin(v).l;
document.getElementById("ramp").innerHTML = BINS.map(b=>`<div style="background:${b.c}" title="${b.l} · ${b.r} mm"></div>`).join("");
document.getElementById("inames").innerHTML = BINS.map(b=>`<div>${b.l}</div>`).join("");

const rec = (st,d) => DAYS[st.code][d] || {s:"nd"};
const num = r => r.s==="nd" ? null : r.s==="T" ? 0 : r.v;
const fmt = r => r.s==="nd" ? "Sin dato" : r.s==="T" ? "T" : r.s==="ovf" ? `≥ ${Math.round(r.v)}` : r.v.toFixed(1);
const unit = r => (r.s==="n"||r.s==="ovf") ? " mm" : "";
const mkColor = r => r.s==="nd" ? "#9aa6ae" : color(num(r));
const place = st => !st.dist ? (st.dep!=="Sin departamento"?st.dep:"Ubicación no registrada") : st.prov && st.prov!==st.dist ? `${st.dist}, ${st.prov}` : st.dist;
const mq = matchMedia("(max-width:600px)"), isM = () => mq.matches;

let day=LAST, dep="", mac="Todos", sec=null, selected=null, tab=0, hMonth=null, openAcc="dep", topBy="dep";
const inView = st => (!dep || st.dep===dep) && (mac==="Todos" || (sec ? st.sector===sec : macroOf(st.sector)===mac));
const visible = () => D.filter(inView);

const ld=LOAD;
if(ld) document.getElementById("chipLoad").textContent = `${pad(ld.getDate())} ${ld.toLocaleDateString("es-PE",{month:"short"}).replace(".","").toLowerCase()} · ${pad(ld.getHours())}:${pad(ld.getMinutes())} h`;

/* MAPA */
const PERU = L.latLngBounds([-18.4,-81.4],[-0.05,-68.6]);
const map = L.map("map",{zoomControl:false,attributionControl:false,minZoom:4,maxZoom:18,zoomSnap:.25}).fitBounds(PERU,{padding:[20,20]});
L.control.attribution({position:"bottomleft",prefix:false}).addTo(map);
const BASE = {
  sat: L.layerGroup([
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",{maxZoom:19,attribution:"Imagen satelital: Esri, Maxar, Earthstar Geographics"}),
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",{maxZoom:19,opacity:.7})]),
  calles: L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'}),
  osm: L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",{maxZoom:19,attribution:"Mapa: Esri, HERE, Garmin, OpenStreetMap"})
};
let base="sat"; BASE.sat.addTo(map); document.getElementById("map").style.background="#0d1a26";
const mkLayer=L.layerGroup().addTo(map);
const mapEl=document.getElementById("map");
map.on("zoomend",()=>mapEl.classList.toggle("zoomed",map.getZoom()>=8));
document.getElementById("zIn").onclick=()=>map.zoomIn();
document.getElementById("zOut").onclick=()=>map.zoomOut();
document.getElementById("comp").onclick=()=>map.flyToBounds(PERU,{padding:[20,20],duration:.8});
let meMk=null;
document.getElementById("geo").onclick=()=>{document.getElementById("geo").classList.add("on");map.locate({setView:true,maxZoom:11});};
map.on("locationfound",e=>{meMk&&meMk.remove();meMk=L.circleMarker(e.latlng,{radius:7,color:"#fff",weight:2,fillColor:"#2A9090",fillOpacity:1}).addTo(map);});
map.on("locationerror",()=>document.getElementById("geo").classList.remove("on"));

const SRC={
  dep:{url:"https://cdn.jsdelivr.net/gh/juaneladio/peru-geojson@master/peru_departamental_simple.geojson",style:{weight:2,opacity:.95,fill:false}},
  prov:{url:"https://cdn.jsdelivr.net/gh/juaneladio/peru-geojson@master/peru_provincial_simple.geojson",style:{weight:1.1,opacity:.75,fill:false}},
  dist:{url:"https://cdn.jsdelivr.net/gh/juaneladio/peru-geojson@master/peru_distrital_simple.geojson",style:{weight:.6,opacity:.55,dashArray:"3 3",fill:false}}};
const layers={}, lineColor=()=>base==="sat"?"#ffffff":"#1A2D4A";
map.createPane("admin"); map.getPane("admin").style.zIndex=350; map.getPane("admin").style.pointerEvents="none";
document.querySelectorAll("#layPop input").forEach(inp=>inp.onchange=async()=>{
  const k=inp.dataset.l, st=document.querySelector(`[data-s="${k}"]`);
  if(!inp.checked){ layers[k]&&map.removeLayer(layers[k]); return; }
  if(!layers[k]){ st.textContent="cargando…";
    try{ const gj=await (await fetch(SRC[k].url)).json(); layers[k]=L.geoJSON(gj,{style:{...SRC[k].style,color:lineColor()},pane:"admin",interactive:false}); st.textContent=""; }
    catch(e){ st.textContent="no disponible"; inp.checked=false; return; } }
  if(inp.checked) layers[k].addTo(map);
});
document.getElementById("baseSel").onclick=e=>{
  const b=e.target.closest("button"); if(!b||b.dataset.b===base)return;
  map.removeLayer(BASE[base]); base=b.dataset.b; BASE[base].addTo(map);
  mapEl.style.background=base=="sat"?"#0d1a26":"#f5f3ef";
  document.querySelectorAll("#baseSel button").forEach(x=>x.classList.toggle("on",x===b));
  Object.values(layers).forEach(l=>l.setStyle({color:lineColor()}));
};
const layPop=document.getElementById("layPop"), layBtn=document.getElementById("layBtn"), legend=document.getElementById("legend");
layBtn.onclick=e=>{e.stopPropagation();layPop.classList.toggle("open");layBtn.classList.toggle("on",layPop.classList.contains("open"));legend.classList.remove("open");};
layPop.onclick=e=>e.stopPropagation();
document.getElementById("lgBtn").onclick=e=>{e.stopPropagation();legend.classList.toggle("open");layPop.classList.remove("open");};

function safePad(l,r){ const w=map.getSize().x, max=Math.max(0,w-160); if(l+r<=max) return {l,r}; const k=max/(l+r); return {l:Math.floor(l*k),r:Math.floor(r*k)}; }

/* RENDER */
function drawMarkers(){
  mkLayer.clearLayers();
  D.filter(s=>s.geo).forEach(st=>{
    const r=rec(st,day), cls=(r.s==="nd"?" nd":"")+(inView(st)?"":" dim")+(st.code===selected?" sel":"");
    const html=`<div class="mk${cls}"><div class="shape" style="background:${mkColor(r)}">${r.s==="T"?"T":""}</div><div class="cap">${st.dist} · <em>${fmt(r)}${unit(r)}</em></div></div>`;
    const z=st.code===selected?1000:!inView(st)?-500:r.s==="nd"?-100:Math.round((num(r)||0)*5);
    L.marker([st.lat,st.lon],{icon:L.divIcon({className:"",html,iconSize:[0,0]}),zIndexOffset:z}).on("click",()=>select(st.code)).addTo(mkLayer);
  });
}

function syncControls(){
  const isLast=day===LAST;
  document.getElementById("hdrLbl").textContent=isLast?"Último día hidrológico cerrado":"Día hidrológico consultado";
  document.getElementById("hdrDate").textContent=longDate(day);
  ["dInput","mDate"].forEach(id=>{const i=document.getElementById(id);i.value=day;i.min=FIRST;i.max=LAST;});
  ["dPrev","mPrev"].forEach(id=>document.getElementById(id).disabled=day<=FIRST);
  ["dNext","mNext"].forEach(id=>document.getElementById(id).disabled=day>=LAST);
  document.getElementById("mDayTxt").textContent=fromISO(day).toLocaleDateString("es-PE",{weekday:"short",day:"numeric",month:"short"}).replace(",","");
  document.getElementById("mDayLbl").textContent=isLast?"Último cerrado":"Día";
  document.getElementById("btnPeru").setAttribute("aria-pressed",!dep);
  document.getElementById("depBtn").setAttribute("aria-pressed",!!dep);
  document.getElementById("depLabel").textContent=dep||"Departamento";
  document.querySelectorAll("#macBtns button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.m===mac));
  document.getElementById("secWrap").style.display=mac==="Todos"?"none":"flex";
  if(mac!=="Todos") document.getElementById("secLabel").textContent=sec||ALL_LBL[mac];
  document.getElementById("mSec").value = mac==="Todos"?"Todos": sec?"S:"+sec : "M:"+mac;
  document.getElementById("mDep").value = dep;
}

function render(){
  syncControls();
  drawMarkers();
  const vis=visible().filter(s=>s.geo);
  document.getElementById("chipN").textContent=vis.length;
  document.getElementById("scope").textContent=`${dep||"Perú"} · ${sec||(mac==="Todos"?"todos los sectores":ALL_LBL[mac].toLowerCase())}`;
  const recs=vis.map(st=>({st,r:rec(st,day)}));
  const withData=recs.filter(x=>x.r.s!=="nd"), rain=withData.filter(x=>num(x.r)>0);
  const sorted=withData.slice().sort((a,b)=>num(b.r)-num(a.r));
  document.getElementById("kObs").innerHTML=`${withData.length}<small> / ${vis.length}</small>`;
  document.getElementById("kRain").innerHTML=`${rain.length}<small> / ${withData.length}</small>`;
  const top=sorted[0];
  document.getElementById("kMax").innerHTML=top?`${fmt(top.r)}<small> mm</small>`:"—";
  document.getElementById("kMaxS").textContent=top?`${top.st.code} · ${top.st.dist}`:"Sin reportes";

  // sectores (13), filtrados por departamento
  const base=D.filter(s=>s.geo&&(!dep||s.dep===dep));
  const stats={};
  Object.values(SECTORS).flat().forEach(s=>{const st=base.filter(x=>x.sector===s), v=st.map(x=>rec(x,day)).filter(r=>r.s!=="nd").map(num);
    stats[s]={n:st.length,nd:v.length,mean:v.length?Math.max(...v):null,max:v.length?Math.max(...v):null};});
  const cand=Object.keys(stats).filter(s=>stats[s].mean!=null&&vis.some(x=>x.sector===s)).sort((a,b)=>stats[b].mean-stats[a].mean);
  const ts=cand[0];
  // departamentos (filtrados por sector)
  const dstats=DEPS.map(dp=>{const st=vis.filter(x=>x.dep===dp), v=st.map(x=>rec(x,day)).filter(r=>r.s!=="nd").map(num);
    return {dp,n:st.length,nd:v.length,mean:v.length?Math.max(...v):null,max:v.length?Math.max(...v):null};}).filter(x=>x.n);
  const dsorted=dstats.slice().sort((a,b)=>(b.mean??-1)-(a.mean??-1)), td=dsorted.find(x=>x.mean!=null);
  document.querySelectorAll("#kSeg button").forEach(b=>b.classList.toggle("on",b.dataset.k===topBy));
  if(topBy==="dep"){
    document.getElementById("kTopLbl").textContent="Departamento con mayor acumulado";
    document.getElementById("kSec").textContent=td?td.dp:"Sin datos";
    document.getElementById("kSecS").textContent=td?`Máx. 24 h ${td.max.toFixed(1)} mm · ${td.nd} est. con dato`:"Ninguna estación con día completo";
  } else {
    document.getElementById("kTopLbl").textContent="Sector con mayor acumulado";
    document.getElementById("kSec").textContent=ts||"Sin datos";
    document.getElementById("kSecS").textContent=ts?`Máx. 24 h ${stats[ts].max.toFixed(1)} mm · ${stats[ts].nd} est. con dato`:"Ninguna estación con día completo";
  }
  const dsc=Math.max(...dstats.map(x=>x.max||0),1);
  document.getElementById("depBars").innerHTML=dsorted.length?dsorted.map(x=>`
    <div class="sr${dep===x.dp?" act":""}" data-d="${x.dp}"><div class="t"><span>${x.dp} <small>· ${x.nd}/${x.n} con dato</small></span>${x.mean==null?"<em>Sin dato</em>":`<b>${x.mean.toFixed(1)} mm</b>`}</div>
      <div class="bar" style="position:relative"><i class="${x===td?"hi":""}" style="width:${x.mean?Math.max(2,x.mean/dsc*100):0}%"></i></div></div>`).join("")
    +`<div class="trn">Mayor acumulado 24 h registrado en el departamento. No se promedian estaciones.</div>`
    :`<div class="empty">Sin estaciones en esta selección.</div>`;
  document.querySelectorAll("#depBars .sr[data-d]").forEach(el=>el.onclick=()=>setDep(el.dataset.d));
  const sc=Math.max(...Object.values(stats).map(x=>x.mean||0),1);
  let bh="";
  for(const m of Object.keys(SECTORS)){
    bh+=`<div class="sg">${m}</div>`;
    for(const s of SECTORS[m]){ const x=stats[s], act=sec===s||(!sec&&mac===m);
      if(!x.n){ bh+=`<div class="sr off"><div class="t"><span>${s}</span><em>Sin estaciones activas</em></div></div>`; continue; }
      bh+=`<div class="sr${act?" act":""}" data-s="${s}"><div class="t"><span>${s} <small>· ${x.n} est.</small></span>${x.mean==null?"<em>Sin dato</em>":`<b>${x.mean.toFixed(1)} mm</b>`}</div>
        <div class="bar"><i class="${s===ts?"hi":""}" style="width:${x.mean?Math.max(2,x.mean/sc*100):0}%"></i></div></div>`; }
  }
  document.getElementById("bars").innerHTML=bh;
  document.querySelectorAll("#bars .sr[data-s]").forEach(el=>el.onclick=()=>setSector(macroOf(el.dataset.s),el.dataset.s));

  // ranking
  const mxv=Math.max(...withData.map(x=>num(x.r)),1);
  document.getElementById("rank").innerHTML=sorted.length?sorted.map(({st,r})=>{const v=num(r);return `
    <div class="rk${st.code===selected?" sel":""}" data-code="${st.code}">
      <span class="cd">${st.code}</span>
      <span><div class="nm">${place(st)}</div><div class="bb"><i style="width:${v>0?Math.max(3,v/mxv*100):0}%;background:${color(v)};${v>0&&v<=2?"box-shadow:inset 0 0 0 1px #b9d7e0":""}"></i></div></span>
      <span class="pp">${fmt(r)}${a24(r)}</span></div>`;}).join(""):`<div class="empty">Ninguna estación tiene el día completo.</div>`;
  document.querySelectorAll("#rank .rk").forEach(el=>el.onclick=()=>select(el.dataset.code,true));

  // serie 14 días
  const tdays=[...Array(14)].map((_,i)=>addDays(day,i-13)), off=d=>d<FIRST||d>LAST, byDep=!dep;
  let rows;
  if(byDep){
    rows=[...new Set(vis.map(s=>s.dep))].sort((a,b)=>a.localeCompare(b,"es")).map(dp=>{const st=vis.filter(s=>s.dep===dp);
      const cells=tdays.map(d=>{const g=st.map(s=>rec(s,d)).filter(r=>r.s!=="nd"); return {d,r:g.length?g.sort((x,y)=>num(y)-num(x))[0]:{s:"nd"}};});
      const v=cells.filter(c=>c.r.s!=="nd").map(c=>num(c.r));
      return {label:dp,mono:false,tot:v.length?Math.max(...v):null,cells,click:()=>setDep(dp)};});
  } else {
    rows=vis.map(st=>{const cells=tdays.map(d=>({d,r:rec(st,d)})), v=cells.filter(c=>c.r.s!=="nd").map(c=>num(c.r));
      return {label:st.code,title:place(st),mono:true,tot:v.length?v.reduce((a,b)=>a+b,0):null,cells,click:()=>select(st.code,true)};}).sort((a,b)=>(b.tot??-1)-(a.tot??-1));
  }
  document.getElementById("serieTitle").firstChild.textContent=byDep?"Serie diaria por departamento":"Serie diaria por estación";
  const cell=c=>{ if(off(c.d)) return '<i class="o"></i>';
    const tip=`${shortDate(c.d)} · ${fmt(c.r)}${unit(c.r)}`, s=c.d===day?" sel":"";
    if(c.r.s==="nd") return `<i class="n${s}" data-d="${c.d}" title="${tip}"></i>`;
    const v=num(c.r); return `<i class="${v<=2?"lt":""}${s}" data-d="${c.d}" title="${tip}" style="background:${color(v)}">${c.r.s==="T"?"T":""}</i>`;};
  document.getElementById("trend").innerHTML=rows.length?`
    <div class="hs hs-h"><span></span><div class="hc">${tdays.map(d=>`<b class="${d===day?"sel":""}">${fromISO(d).getDate()}</b>`).join("")}</div><span class="tt">${byDep?"Máx. 14 d":"Acum. 14 días"}</span></div>
    ${rows.map((r,i)=>`<div class="hs"><span class="lb${r.mono?" mono":""}" data-i="${i}" title="${r.title||r.label}">${r.label}</span><div class="hc">${r.cells.map(cell).join("")}</div><span class="tt">${r.tot==null?"—":r.tot.toFixed(1)}</span></div>`).join("")}
    <div class="trn"><b>Celda gris: sin dato. No equivale a 0 mm.</b><br>${byDep?"Cada celda: mayor acumulado 24 h del departamento ese día.":"Cada celda: acumulado 24 h de la estación."} Clic en una celda para ver ese día en el mapa.</div>`
    :`<div class="empty">Sin estaciones en esta selección.</div>`;
  document.querySelectorAll("#trend i[data-d]").forEach(el=>el.onclick=()=>setDay(el.dataset.d));
  document.querySelectorAll("#trend .lb").forEach(el=>el.onclick=()=>rows[+el.dataset.i].click());

  document.querySelectorAll(".acc").forEach(a=>a.classList.toggle("open",a.dataset.a===openAcc));
}
document.getElementById("kSeg").onclick=e=>{const b=e.target.closest("button");if(b){topBy=b.dataset.k;render();}};
document.querySelectorAll(".acc-h").forEach(h=>h.onclick=()=>{const a=h.parentElement.dataset.a; openAcc=openAcc===a?null:a; document.querySelectorAll(".acc").forEach(x=>x.classList.toggle("open",x.dataset.a===openAcc));});

function select(code,fly){
  selected=code; tab=0; hMonth=day.slice(0,7);
  if(isM()) aside.classList.remove("mopen");
  render(); drawDetail();
  const st=D.find(x=>x.code===code);
  if(!st.geo) return;
  if(isM()){ const h=detail.getBoundingClientRect().height||innerHeight*.5; map.flyTo([st.lat,st.lon],Math.max(map.getZoom(),fly?10:map.getZoom()),{duration:.6});
    setTimeout(()=>map.panInside([st.lat,st.lon],{paddingTopLeft:[20,20],paddingBottomRight:[20,h+20]}),650); return; }
  if(fly) map.flyTo([st.lat,st.lon],Math.max(map.getZoom(),10),{duration:.8});
  else { const o=safePad(380,80); map.panInside([st.lat,st.lon],{paddingTopLeft:[o.l,40],paddingBottomRight:[o.r,40]}); }
}

function months(){ const out=[]; const d=fromISO(FIRST); d.setDate(1); const end=fromISO(LAST);
  while(d<=end){ out.push(`${d.getFullYear()}-${pad(d.getMonth()+1)}`); d.setMonth(d.getMonth()+1); } return out; }
function niceMax(m){ for(const s of [2,5,10,20,25,50,100]) if(Math.ceil(m/s)<=4) return {max:s*Math.max(1,Math.ceil(m/s)),step:s}; return {max:Math.ceil(m/100)*100,step:100}; }

const detail=document.getElementById("detail"), aside=document.getElementById("aside");
function drawDetail(){
  const st=D.find(x=>x.code===selected);
  if(!st){detail.classList.remove("open");detail.style.height="";return;}
  detail.classList.add("open");
  const r=rec(st,day);
  document.getElementById("dName").textContent=place(st);
  document.getElementById("dCode").textContent=st.code;
  document.getElementById("dSec").textContent=`${st.dep} · ${st.sector}`;
  const pos=[st.lat!=null&&`Lat ${st.lat.toFixed(2)}`,st.lon!=null&&`Lon ${st.lon.toFixed(2)}`,st.altTxt&&`${st.altTxt} m s. n. m.`].filter(Boolean).join(" · ");
  const dAp=document.getElementById("dApprox"); dAp.lastChild.textContent=pos; dAp.style.display=pos?"":"none";
  document.getElementById("dPP").innerHTML=r.s==="nd"?`<b style="font-size:16px;color:#cdd6dc">Sin dato</b><span>${shortDate(day)}</span>`:`<b>${fmt(r)}</b><span>${r.s==="T"?"traza · 0 mm":"mm · "+shortDate(day)}</span>`;
  document.querySelectorAll("#tabs .tab").forEach(t=>t.classList.toggle("act",+t.dataset.t===tab));
  const body=document.getElementById("dBody");
  if(tab===0){
    let pv;
    if(r.s==="nd") pv=`<div class="ppval"><div class="v sm">Sin dato</div><div class="tag gray">Día incompleto</div></div>`;
    else if(r.s==="T") pv=`<div class="ppval"><div class="v">T</div><div class="u">traza · 0 mm</div><div class="tag"><i style="background:#fff"></i>Sin lluvia</div></div>`;
    else pv=`<div class="ppval"><div class="v">${fmt(r)}${a24(r)}</div><div class="u">mm / 24 h</div><div class="tag"><i style="background:${color(num(r))}"></i>${label(num(r))}</div></div>`+(r.s==="ovf"?`<div class="warn"><i>!</i>Pluviómetro rebalsado, valor mínimo</div>`:"");
    body.innerHTML=`<div class="dlabel">Precipitación · ${longDate(day)}</div>${pv}
      <div class="meta">
        <div><span>Intensidad</span><span>${r.s==="nd"?"—":label(num(r))+(num(r)>0?` <span style="color:#56646f;font-weight:400">(${bin(num(r)).r} mm)</span>`:"")}</span></div>
        <div><span>Sector climático</span><span>${st.sector}</span></div>
        <div><span>Departamento</span><span>${st.dep}</span></div>
        <div><span>Provincia</span><span>${st.prov||"—"}</span></div>
        <div><span>Distrito</span><span>${st.dist||"—"}</span></div>
        <div><span>Estado</span><span>${st.estado}</span></div>
      </div>`;
  } else {
    const ms=months(); if(!ms.includes(hMonth)) hMonth=ms[ms.length-1];
    const [y,m]=hMonth.split("-").map(Number), nD=new Date(y,m,0).getDate();
    const days=[...Array(nD)].map((_,i)=>{const iso=`${hMonth}-${pad(i+1)}`;return {iso,d:i+1,off:iso>LAST||iso<FIRST,r:rec(st,iso)};});
    const valid=days.filter(x=>!x.off&&x.r.s!=="nd"), vals=valid.map(x=>num(x.r));
    const {max:ym,step}=niceMax(Math.max(...vals,1)), PH=160, TOP=26, cols=`grid-template-columns:repeat(${nD},1fr)`;
    const yv=[]; for(let t=0;t<=ym;t+=step) yv.push(t);
    const hOf=v=>v/ym*(PH-TOP);
    const sum=vals.reduce((a,b)=>a+b,0), sr=rec(st,day);
    body.innerHTML=`
      <div class="hsel"><div class="dlabel" style="margin:0">Lluvia diaria del mes (mm)</div>
        <select id="hMonth">${ms.map(x=>`<option value="${x}"${x===hMonth?" selected":""}>${monthName(x)}</option>`).join("")}</select></div>
      <div class="hc2">
        <div class="yax" style="height:${PH}px">${yv.map(t=>`<span style="bottom:${hOf(t)}px">${t}</span>`).join("")}</div>
        <div class="plot" style="height:${PH}px">${yv.slice(1).map(t=>`<div class="gl" style="bottom:${hOf(t)}px"></div>`).join("")}
          <div class="cols" style="${cols}">${days.map(x=>{
            const c=["col",x.off?"off":"",x.r.s==="ovf"?"ovf":"",x.iso===day?"sel":""].join(" ");
            const tip=x.off?"":`${shortDate(x.iso)}: ${fmt(x.r)}${unit(x.r)}`;
            let inner="";
            if(!x.off&&x.r.s!=="nd"){ if(x.r.s==="T") inner=`<div class="tt">T</div>`;
              else { const v=num(x.r); inner=`<span class="vl">${x.r.s==="ovf"?"≥"+Math.round(v):(v===0?"0":v.toFixed(1))}</span><div class="b" style="height:${v>0?Math.max(1.5,hOf(v)):0}px"></div>`; } }
            return `<div class="${c}" data-d="${x.off?"":x.iso}" title="${tip}">${inner}</div>`;}).join("")}</div>
        </div>
      </div>
      <div class="xax" style="${cols}">${days.map(x=>`<div class="${x.iso===day?"sel":""}">${x.d===1||x.d%5===0||x.iso===day?x.d:""}</div>`).join("")}</div>
      <div class="readout"><span>${shortDate(day)}</span><b>${fmt(sr)}${unit(sr)}${a24(sr)}</b></div>
      <div class="hist-sum">
        <div><div class="k">Acumulado</div><div class="v">${sum.toFixed(1)}<small> mm</small></div></div>
        <div><div class="k">Máx. diario</div><div class="v">${vals.length?Math.max(...vals).toFixed(1):"—"}<small> mm</small></div></div>
        <div><div class="k">Días con dato</div><div class="v">${valid.length}<small> / ${days.filter(x=>!x.off).length}</small></div></div>
      </div>
      <div class="hnote">Días sin dato: hueco (no equivale a 0 mm). T = traza, cuenta como 0 mm. Clic en una barra para ver ese día en el mapa.</div>`;
    document.getElementById("hMonth").onchange=e=>{hMonth=e.target.value;drawDetail();};
    body.querySelectorAll(".col[data-d]").forEach(c=>{ if(c.dataset.d) c.onclick=()=>setDay(c.dataset.d); });
  }
}
document.getElementById("tabs").onclick=e=>{const t=e.target.closest(".tab");if(!t)return;tab=+t.dataset.t;hMonth=day.slice(0,7);drawDetail();};
document.getElementById("dClose").onclick=()=>{selected=null;render();drawDetail();};

/* FILTROS */
function fitView(){
  const v=visible().filter(s=>s.geo);
  if((!dep&&mac==="Todos")||!v.length){ map.flyToBounds(PERU,{padding:[20,20],duration:.9}); return; }
  const b=L.latLngBounds(v.map(d=>[d.lat,d.lon])).pad(.1);
  if(isM()){ map.flyToBounds(b,{padding:[40,40],maxZoom:10,duration:.9}); return; }
  const o=safePad(selected?380:70,290);
  if(!isFinite(map.getBoundsZoom(b,false,L.point(o.l+o.r,140)))){ map.fitBounds(b,{maxZoom:10}); return; }
  map.flyToBounds(b,{paddingTopLeft:[o.l,70],paddingBottomRight:[o.r,70],maxZoom:10,duration:.9});
}
function after(){ if(selected&&!visible().some(d=>d.code===selected)){selected=null;drawDetail();} closeMenus(); render(); fitView(); }
function setDep(d){ dep=d; after(); }
function setSector(m,s){ mac=m; sec=s||null; after(); }
function setDay(s){ if(!s)return; day=s>LAST?LAST:s<FIRST?FIRST:s; if(tab===1)hMonth=day.slice(0,7); render(); drawDetail(); }

const depMenu=document.getElementById("depMenu"), secMenu=document.getElementById("secMenu");
function closeMenus(){ depMenu.classList.remove("open"); secMenu.classList.remove("open"); layPop.classList.remove("open"); layBtn.classList.remove("on"); }
document.getElementById("btnPeru").onclick=()=>setDep("");
document.getElementById("depBtn").onclick=e=>{e.stopPropagation(); const o=!depMenu.classList.contains("open"); closeMenus();
  depMenu.innerHTML=DEPS.map(r=>`<button class="dd-item${dep===r?" act":""}" data-r="${r}">${r}<span class="n">${D.filter(s=>s.dep===r).length}</span></button>`).join("");
  depMenu.classList.toggle("open",o);};
depMenu.onclick=e=>{e.stopPropagation();const b=e.target.closest(".dd-item");if(b)setDep(b.dataset.r);};
document.getElementById("macBtns").onclick=e=>{const b=e.target.closest("button");if(b)setSector(b.dataset.m,null);};
document.getElementById("secBtn").onclick=e=>{e.stopPropagation(); const o=!secMenu.classList.contains("open"); closeMenus();
  const cnt=s=>D.filter(x=>x.sector===s&&(!dep||x.dep===dep)).length;
  secMenu.innerHTML=`<button class="dd-item all${!sec?" act":""}" data-s="">${ALL_LBL[mac]}</button>`+SECTORS[mac].map(s=>`<button class="dd-item${sec===s?" act":""}${cnt(s)?"":" zero"}" data-s="${s}">${s}<span class="n">${cnt(s)}</span></button>`).join("");
  secMenu.classList.toggle("open",o);};
secMenu.onclick=e=>{e.stopPropagation();const b=e.target.closest(".dd-item");if(b)setSector(mac,b.dataset.s||null);};
document.addEventListener("click",()=>{closeMenus();if(isM()||mapwrap.classList.contains("narrow"))legend.classList.remove("open");});
const mapwrap=document.getElementById("mapwrap");
function checkNarrow(){ const n=!isM()&&mapwrap.clientWidth<720; mapwrap.classList.toggle("narrow",n); if(!n&&!isM())legend.classList.remove("open"); }
new ResizeObserver(()=>{ checkNarrow(); boot(); }).observe(mapwrap); checkNarrow();

const dInput=document.getElementById("dInput");
dInput.onchange=()=>setDay(dInput.value);
document.getElementById("dPrev").onclick=()=>setDay(addDays(day,-1));
document.getElementById("dNext").onclick=()=>setDay(addDays(day,1));

/* MÓVIL */
document.getElementById("mSec").innerHTML=`<option value="Todos">Todos los sectores</option>`+Object.keys(SECTORS).map(m=>`<optgroup label="${m}"><option value="M:${m}">${ALL_LBL[m]}</option>${SECTORS[m].map(s=>`<option value="S:${s}">${s}</option>`).join("")}</optgroup>`).join("");
document.getElementById("mDep").innerHTML=`<option value="">Perú</option>`+DEPS.map(d=>`<option value="${d}">${d}</option>`).join("");
document.getElementById("mSec").onchange=e=>{const v=e.target.value; if(v==="Todos")setSector("Todos",null); else if(v.startsWith("M:"))setSector(v.slice(2),null); else {const s=v.slice(2);setSector(macroOf(s),s);}};
document.getElementById("mDep").onchange=e=>setDep(e.target.value);
document.getElementById("mDate").onchange=e=>setDay(e.target.value);
document.getElementById("mPrev").onclick=()=>setDay(addDays(day,-1));
document.getElementById("mNext").onclick=()=>setDay(addDays(day,1));
document.getElementById("fab").onclick=e=>{e.stopPropagation(); selected=null; drawDetail(); render(); aside.style.height=""; aside.classList.add("mopen");};

function sheetDrag(sheet,handles,onClose){
  let y0=0,h0=0,drag=false,moved=false;
  handles.forEach(h=>{
    h.addEventListener("pointerdown",e=>{ if(!isM()||e.target.closest("button"))return; drag=true;moved=false;y0=e.clientY;h0=sheet.getBoundingClientRect().height;sheet.style.transition="none";h.setPointerCapture(e.pointerId);});
    h.addEventListener("pointermove",e=>{ if(!drag)return; const dy=e.clientY-y0; if(Math.abs(dy)>4)moved=true; sheet.style.height=Math.max(90,Math.min(innerHeight*.92,h0-dy))+"px";});
    h.addEventListener("pointerup",()=>{ if(!drag)return; drag=false; sheet.style.transition=""; const H=innerHeight, cur=sheet.getBoundingClientRect().height;
      if(!moved){ sheet.style.height=(cur<H*.7?H*.9:H*.5)+"px"; return; }
      if(cur<H*.28){ sheet.style.height=""; onClose(); return; }
      sheet.style.height=(cur>H*.66?H*.9:H*.5)+"px"; });
  });
}
sheetDrag(detail,[document.getElementById("dGrab"),document.getElementById("dHead")],()=>{selected=null;render();drawDetail();});
sheetDrag(aside,[document.getElementById("aGrab"),document.getElementById("aHead")],()=>aside.classList.remove("mopen"));

document.getElementById("asToggle").onclick=()=>{
  if(isM()){ aside.classList.remove("mopen"); return; }
  aside.classList.toggle("collapsed");
  document.getElementById("asToggle").textContent=aside.classList.contains("collapsed")?"‹":"›";
  setTimeout(()=>map.invalidateSize(),0);
};
function onMQ(){ document.getElementById("asToggle").textContent=isM()?"×":(aside.classList.contains("collapsed")?"‹":"›"); detail.style.height=""; aside.style.height=""; setTimeout(()=>map.invalidateSize(),0); }
mq.addEventListener("change",onMQ); onMQ();

render();
let booted=false, autoSel=false;
function autoSelect(){ if(autoSel||isM()||selected)return; autoSel=true; const f=D.slice().sort((a,b)=>(num(rec(b,day))??-1)-(num(rec(a,day))??-1))[0]; if(f) select(f.code); }
function boot(){
  const w=mapwrap.clientWidth, h=mapwrap.clientHeight; if(!w||!h)return;
  map.invalidateSize();
  if(!booted){ booted=true; map.fitBounds(PERU,{padding:[20,20],animate:false}); onMQ(); checkNarrow(); autoSelect(); }
}
mq.addEventListener("change",()=>{ if(!isM()) autoSelect(); });
requestAnimationFrame(boot); addEventListener("load",boot);
addEventListener("resize",()=>{ boot(); onMQ(); checkNarrow(); });
{ let tries=0; const t=setInterval(()=>{ boot(); if(booted||++tries>60){ clearInterval(t); onMQ(); checkNarrow(); } },150); }
})();
