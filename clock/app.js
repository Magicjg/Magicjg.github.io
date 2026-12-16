const $ = id => document.getElementById(id);
const local = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
const labels = {
  "America/Mexico_City":"Ciudad de México", "America/New_York":"Nueva York",
  "America/Los_Angeles":"Los Ángeles", "America/Bogota":"Bogotá", "America/Lima":"Lima",
  "America/Cancun":"Cancún", "America/Merida":"Mérida", "America/Mazatlan":"Mazatlán",
  "America/Ciudad_Juarez":"Ciudad Juárez", "America/Sao_Paulo":"São Paulo",
  "America/Asuncion":"Asunción", "America/Havana":"La Habana",
  "Europe/London":"Londres", "Europe/Paris":"París", "Europe/Berlin":"Berlín",
  "Europe/Rome":"Roma", "Europe/Vienna":"Viena", "Europe/Moscow":"Moscú",
  "Europe/Athens":"Atenas", "Europe/Dublin":"Dublín", "Europe/Lisbon":"Lisboa",
  "Asia/Tokyo":"Tokio", "Asia/Seoul":"Seúl", "Asia/Dubai":"Dubái",
  "Asia/Calcutta":"Calcuta", "Asia/Kolkata":"Calcuta", "Asia/Katmandu":"Katmandú",
  "Asia/Kathmandu":"Katmandú", "Asia/Singapore":"Singapur", "Asia/Shanghai":"Shanghái",
  "Africa/Cairo":"El Cairo", "Australia/Sydney":"Sídney"
};
const name = z => labels[z] || z.split("/").at(-1).replaceAll("_"," ");
const defaults = [...new Set([local,"America/Mexico_City","America/New_York","Europe/Madrid","Asia/Tokyo","Europe/London","UTC"])].slice(0,6);
const zones = new Set([...(Intl.supportedValuesOf?.("timeZone") || [...defaults,...Object.keys(labels),"America/Monterrey","America/Tijuana"]),local,"UTC"]);
const search = [...zones].sort((a,b)=>name(a).localeCompare(name(b),"es"));
const key="aj.worldclock.v1";
const formats=new Map();
const minute=60000;
const pad=n=>String(n).padStart(2,"0");
function parts(z,instant) {
  if(!formats.has(z)) formats.set(z,new Intl.DateTimeFormat("en-GB",{
    timeZone:z,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",
    minute:"2-digit",hourCycle:"h23"
  }));
  const v=Object.fromEntries(formats.get(z).formatToParts(instant).map(p=>[p.type,p.value]));
  const date=v.year+"-"+v.month+"-"+v.day, time=v.hour+":"+v.minute;
  const wall=Date.parse(date+"T"+time+"Z");
  return {date,time,hour:Number(v.hour),offset:wall/minute-Math.floor(instant/minute)};
}
function diff(n) {
  const m=Math.abs(n);
  return (n<0?"−":"+")+pad(Math.floor(m/60))+":"+pad(m%60);
}
// Resolve local wall time against both sides of a possible offset change.
function instants(zone,date,time) {
  const target=Date.parse(date+"T"+time+"Z");
  const offsets=new Set([-36,0,36].map(h=>parts(zone,target+h*3600000).offset));
  return [...offsets].map(offset=>target-offset*minute).filter(t=>{
    const v=parts(zone,t);
    return v.date===date && v.time===time;
  }).sort((a,b)=>a-b);
}
let cities=defaults.slice(), twelve=false, fixed=null;
try {
  const state=JSON.parse(localStorage.getItem(key));
  if(Array.isArray(state?.cities)) {
    const valid=[...new Set(state.cities.filter(z=>zones.has(z)))].slice(0,12);
    if(valid.length) cities=valid;
    twelve=state.twelve===true;
  }
} catch {}
function save() {
  try {
    localStorage.setItem(key,JSON.stringify({cities,twelve}));
    $("storage").textContent="";
  } catch { $("storage").textContent="No se pudieron guardar tus preferencias en este navegador."; }
}
const dayFmt=new Intl.DateTimeFormat("es-MX",{weekday:"short",day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
function paint() {
  if(Number.isNaN(fixed)) return;
  const t=fixed??Date.now(), base=parts(cities[0],t);
  if(fixed===null && ![$("date"),$("time")].includes(document.activeElement)) {
    $("date").value=base.date;
    $("time").value=base.time;
  }
  for(const [i,z] of cities.entries()) {
    const v=parts(z,t), card=$("clocks").children[i];
    const day=(Date.parse(v.date)-Date.parse(base.date))/86400000;
    const night=v.hour<6 || v.hour>=18;
    card.classList.toggle("night",night);
    card.querySelector(".phase").textContent=night?"☾":"☀";
    const hh=twelve?pad(v.hour%12||12):pad(v.hour);
    const suffix=twelve?(v.hour<12?" AM":" PM"):"";
    const seconds=fixed===null?":"+pad(new Date(t).getUTCSeconds()):"";
    card.querySelector("time").textContent=hh+v.time.slice(2)+seconds+suffix;
    card.querySelector(".date").textContent=dayFmt.format(Date.parse(v.date));
    card.querySelector(".offset").textContent="UTC"+diff(v.offset);
    card.querySelector(".delta").textContent=i===0?"Referencia":(v.offset===base.offset?"Misma hora":diff(v.offset-base.offset)+" h")+
      (day===0?"":day===1?" · Día siguiente":day===-1?" · Día anterior":" · "+day+" días");
  }
}
function mode() {
  $("mode").textContent=fixed===null?"En vivo":"Comparando horarios";
  $("now").disabled=fixed===null;
  $("clocks").hidden=Number.isNaN(fixed);
}
function edit() {
  $("repeat").hidden=true;
  $("warning").textContent="";
  const date=$("date"),time=$("time");
  const valid=date.value && time.value && date.validity.valid && time.validity.valid;
  const times=valid?instants(cities[0],date.value,time.value):[];
  fixed=times[0]??NaN;
  if(!times.length) $("warning").textContent=valid?"Esa hora no existe en esta zona por un cambio de horario. Elige otra.":"Elige una fecha válida entre 1970 y 2100 y una hora.";
  if(times.length>1) {
    $("repeat").hidden=false;
    $("occurrence").replaceChildren(...times.map((t,i)=>new Option((i+1)+" · UTC"+diff(parts(cities[0],t).offset),t)));
  }
  mode();
  paint();
}
function sync() {
  if(Number.isNaN(fixed)) { edit(); return; }
  $("warning").textContent="";
  $("repeat").hidden=true;
  if(fixed!==null) {
    const t=fixed, v=parts(cities[0],t);
    $("date").value=v.date;
    $("time").value=v.time;
    edit();
    if(!$("repeat").hidden) $("occurrence").value=String(t);
    fixed=t;
  }
  mode();
  paint();
}
function render() {
  $("format").textContent=twelve?"12 h":"24 h";
  $("format").setAttribute("aria-label",twelve?"Cambiar a 24 horas":"Cambiar a 12 horas");
  $("base").replaceChildren(...cities.map(z=>new Option(name(z)+(z===local?" · Local":""),z)));
  $("add").disabled=cities.length>=12;
  $("add").textContent=cities.length>=12?"12 de 12 ciudades":"＋ Añadir ciudad";
  $("clocks").replaceChildren();
  for(const [i,z] of cities.entries()) {
    const card=document.createElement("article");
    card.innerHTML='<div class="line"><h3></h3><span class="phase" aria-hidden="true"></span></div><small class="zone"></small><time></time><p class="date"></p><div class="line meta"><span class="delta"></span><span class="offset"></span></div><div class="actions"></div>';
    card.querySelector("h3").textContent=name(z);
    card.querySelector(".zone").textContent=z+(z===local?" · Local":"");
    function action(label,fn) {
      const button=document.createElement("button");
      button.textContent=label;
      button.setAttribute("aria-label",label+" · "+name(z));
      button.onclick=fn;
      card.querySelector(".actions").append(button);
    }
    if(i) action("Usar como base",()=>reference(z));
    if(cities.length>1) action("Quitar",()=>{
      cities.splice(i,1);
      save();render();$("add").focus();
    });
    $("clocks").append(card);
  }
  sync();
}
function reference(z) {
  cities=[z,...cities.filter(c=>c!==z)];
  save();render();$("base").focus();
}
const fold=s=>s.toLowerCase().normalize("NFD").replace(/\p{M}/gu,"").replaceAll("_"," ");
function matches() {
  const q=fold($("query").value.trim());
  const options=search.filter(z=>!cities.includes(z)&&fold(name(z)+" "+z+(z===local?" local":"")+(z==="America/Mexico_City"?" cdmx":"")).includes(q));
  $("matches").textContent=options.length?"":"No hay coincidencias nuevas. Prueba otra ciudad o zona.";
  for(const z of options) {
    const btn=document.createElement("button");
    btn.textContent=name(z)+" · "+z;
    btn.onclick=()=>{
      cities.push(z);
      $("picker").close();
      save();render();
      $("clocks").lastElementChild.querySelector("button").focus();
    };
    $("matches").append(btn);
  }
}
$("date").onchange=$("time").onchange=edit;
$("occurrence").onchange=()=>{fixed=Number($("occurrence").value);paint();};
$("now").onclick=()=>{fixed=null;sync();};
$("base").onchange=()=>reference($("base").value);
$("format").onclick=()=>{twelve=!twelve;save();render();};
$("theme").onclick=()=>{ $("theme").textContent=document.body.classList.toggle("light")?"☾":"☀"; };
$("add").onclick=()=>{ $("query").value="";matches();$("picker").showModal(); };
$("close").onclick=()=>$("picker").close();
$("query").oninput=matches;
$("reset").onclick=()=>{
  if(!confirm("¿Restablecer las ciudades y el formato de hora iniciales?")) return;
  cities=defaults.slice();twelve=false;fixed=null;
  try { localStorage.removeItem(key);$("storage").textContent=""; }
  catch { $("storage").textContent="No se pudo borrar el almacenamiento local."; }
  render();
};
render();
setInterval(()=>{
  if(fixed===null && !document.hidden) paint();
},1000);
