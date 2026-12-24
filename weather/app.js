const $ = id => document.getElementById(id);
const key="aj.weatherstudio.cities";
const home={name:"Ciudad de México, México",lat:19.43,lon:-99.13};
const valid=c=>c && typeof c.name==="string" && Number.isFinite(c.lat) && Math.abs(c.lat)<=90 && Number.isFinite(c.lon) && Math.abs(c.lon)<=180;
const id=c=>c.lat+","+c.lon;
const round=n=>Math.round(n*100)/100;
const value=(v,u="",digits=0)=>Number.isFinite(v)?v.toFixed(digits)+u:"—";
const date=d=>new Date(d+"T12:00:00Z").toLocaleDateString("es-MX",{weekday:"short",month:"short",day:"numeric",timeZone:"UTC"});
const hour=t=>t?.slice(11,16)||"—";
const labels={0:"Despejado",1:"Mayormente despejado",2:"Parcialmente nublado",3:"Nublado",45:"Niebla",48:"Niebla helada",51:"Llovizna ligera",53:"Llovizna",55:"Llovizna intensa",56:"Llovizna helada",57:"Llovizna helada",61:"Lluvia ligera",63:"Lluvia",65:"Lluvia intensa",66:"Lluvia helada",67:"Lluvia helada",71:"Nevada ligera",73:"Nieve",75:"Nevada intensa",77:"Nieve granulada",80:"Chubascos",81:"Chubascos",82:"Chubascos fuertes",85:"Chubascos de nieve",86:"Chubascos de nieve",95:"Tormenta",96:"Tormenta con granizo",99:"Tormenta con granizo"};
function node(tag,text) {
  const e=document.createElement(tag);
  e.textContent=text;
  return e;
}
let favorites=[],city=home,weather,version=0,searchVersion=0;
try { favorites=JSON.parse(localStorage.getItem(key)).filter(valid).slice(0,12); } catch {}
function renderFavorites() {
  const active=favorites.some(f=>id(f)===id(city));
  $("star").hidden=!!city.device;
  $("star").textContent=active?"★ Quitar":"☆ Guardar";
  $("star").setAttribute("aria-pressed",active);
  $("favorites").replaceChildren();
  for(const f of favorites) {
    const b=node("button",f.name);
    b.onclick=()=>load(f);
    $("favorites").append(b);
  }
}
$("star").onclick=()=>{
  let next=favorites.filter(f=>id(f)!==id(city));
  if(next.length===favorites.length) {
    if(next.length>=12){$("message").textContent="Ya guardaste 12 ciudades. Quita una para continuar.";return;}
    next.push(city);
  }
  try {
    localStorage.setItem(key,JSON.stringify(next));
    favorites=next;renderFavorites();$("message").textContent="";
  } catch { $("message").textContent="El navegador no permitió guardar este cambio."; }
};

async function get(host,path,params) {
  const control=new AbortController(),timer=setTimeout(()=>control.abort(),14000);
  try {
    const r=await fetch("https://"+host+".open-meteo.com/v1/"+path+"?"+new URLSearchParams(params),{
      signal:control.signal,credentials:"omit",referrerPolicy:"no-referrer",cache:"no-store"
    });
    if(!r.ok) throw Error();
    return await r.json();
  } finally { clearTimeout(timer); }
}
$("search").onsubmit=async e=>{
  e.preventDefault();
  const name=$("query").value.trim(),ticket=++searchVersion;
  $("matches").replaceChildren();
  if(name.length<2){$("message").textContent="Escribe al menos dos letras.";return;}
  $("message").textContent="Buscando…";
  try {
    const data=await get("geocoding-api","search",{name,language:"es",count:6});
    if(ticket!==searchVersion)return;
    const list=(data.results||[]).map(r=>({name:[...new Set([r.name,r.admin1,r.country].filter(Boolean))].join(", "),lat:round(r.latitude),lon:round(r.longitude)})).filter(valid);
    $("message").textContent=list.length?"Elige una ciudad":"Sin resultados. Prueba otro nombre.";
    for(const c of list) {
      const b=node("button",c.name);
      b.onclick=()=>{ $("query").value="";load(c); };
      $("matches").append(b);
    }
  } catch {if(ticket===searchVersion)$("message").textContent="No se pudo buscar. Intenta de nuevo."; }
};
$("locate").onclick=()=>{
  const ticket=++searchVersion;
  $("matches").replaceChildren();
  const fail=()=>{if(ticket===searchVersion)$("message").textContent="No se pudo acceder a tu ubicación. Busca tu ciudad por nombre.";};
  if(!navigator.geolocation)return fail();
  $("message").textContent="Esperando ubicación…";
  navigator.geolocation.getCurrentPosition(({coords})=>{
    if(ticket===searchVersion)load({name:"Mi ubicación",device:true,lat:round(coords.latitude),lon:round(coords.longitude)});
  },fail,{timeout:10000,enableHighAccuracy:false});
};
function moon(day) {
  const cycle=(Date.parse(day+"T12:00:00Z")-Date.UTC(2000,0,6,18,14))/86400000/29.53059;
  return ["nueva","creciente","en cuarto creciente","gibosa creciente","llena","gibosa menguante","en cuarto menguante","menguante"][((Math.round(cycle*8)%8)+8)%8];
}
function graph() {
  const h=weather.hourly,d=weather.daily,i=+$("day").value;
  const day=d.time[i];
  $("solar").textContent="Amanecer "+hour(d.sunrise[i])+" · Atardecer "+hour(d.sunset[i])+" · Luna "+moon(day)+" (aprox.)";
  Array.from($("days").children).forEach((b,j)=>b.setAttribute("aria-pressed",i===j));
  const rows=h.time.flatMap((t,j)=>t.startsWith(day)?[{t:hour(t),v:h.temperature_2m[j],p:h.precipitation_probability[j]}]:[]);
  const temps=rows.map(r=>r.v).filter(Number.isFinite),low=Math.min(...temps),span=Math.max(1,Math.max(...temps)-low);
  const plot=$("plot");
  plot.replaceChildren();
  const c=document.createElement("canvas");
  c.width=rows.length*128;c.height=390;
  c.setAttribute("aria-hidden","true");
  const g=c.getContext("2d");
  g.scale(2,2);
  g.textAlign="center";g.font="bold 13px system-ui";
  const desc=[];
  let line=false;
  rows.forEach(({t,v,p},j)=>{
    const x=j*64+32,y=107-68*(v-low)/span;
    if(Number.isFinite(p)){g.fillStyle="#317bd0";g.fillRect(x-14,140-p,28,p);}
    g.fillStyle="#96d9ff";g.fillText(value(p,"%"),x,160);
    g.fillStyle="#eeeaf5";g.fillText(t,x,184);
    if(Number.isFinite(v)){
      if(line)g.lineTo(x,y);else g.moveTo(x,y);
      g.fillStyle="#ffdb8e";g.fillText(value(v,"°",1),x,y-11);
    }
    line=Number.isFinite(v);
    desc.push(t+" · "+value(v," °C",1)+" · "+value(p,"%"));
  });
  g.strokeStyle="#ffcf76";g.lineWidth=2;g.stroke();
  const alt=node("p",desc.join(". "));alt.className="sr";
  plot.append(c,alt);
  plot.scrollLeft=i===0?Math.max(0,Number(weather.current.time.slice(11,13))-1)*64:0;
}
function render(data) {
  weather=data;
  const w=data.current,d=data.daily;
  $("city").textContent=city.name;
  $("stamp").textContent=date(w.time.slice(0,10))+" · "+hour(w.time)+" · "+data.timezone;
  $("condition").textContent=labels[w.weather_code]||"Condiciones sin datos";
  $("temp").textContent=value(w.temperature_2m," °C",1);
  $("feels").textContent="Sensación "+value(w.apparent_temperature,"°",1)+" · Mín "+value(d.temperature_2m_min[0],"°")+" · Máx "+value(d.temperature_2m_max[0],"°");
  $("air").textContent="";
  $("metrics").replaceChildren();
  for(const [title,reading] of [["Humedad",value(w.relative_humidity_2m,"%")],["Viento",value(w.wind_speed_10m," km/h")],["Precipitación hoy",value(d.precipitation_probability_max[0],"%")],["UV máx. hoy",value(d.uv_index_max[0],"",1)],["Aire · AQI EE. UU.","…"],["PM2.5 · µg/m³","…"]]){
    const box=node("div",title),b=node("b",reading);
    box.append(b);$("metrics").append(box);
  }
  $("day").replaceChildren();$("days").replaceChildren();
  d.time.forEach((t,i)=>{
    $("day").add(new Option(date(t),i));
    const b=node("button","");
    for(const text of [date(t),labels[d.weather_code[i]]||"—",value(d.precipitation_probability_max[i],"%"),value(d.temperature_2m_min[i],"°")+" / "+value(d.temperature_2m_max[i],"°")])b.append(node("span",text));
    b.onclick=()=>{$("day").value=i;graph();$("day").focus();$("day").scrollIntoView({block:"center"});};
    $("days").append(b);
  });
  $("report").hidden=false;
  graph();sky();
}
async function load(c) {
  const ticket=++version;
  ++searchVersion;city=c;
  $("message").textContent="";
  $("matches").replaceChildren();
  $("report").hidden=$("retry").hidden=true;
  $("status").textContent="Consultando "+city.name+"…";
  renderFavorites();
  const area={latitude:c.lat,longitude:c.lon,timezone:"auto"};
  const air=get("air-quality-api","air-quality",{...area,current:"us_aqi,pm2_5"}).catch(()=>null);
  try {
    const data=await get("api","forecast",{...area,forecast_days:14,
      current:"temperature_2m,apparent_temperature,relative_humidity_2m,is_day,weather_code,wind_speed_10m",
      daily:"weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,sunrise,sunset",
      hourly:"temperature_2m,precipitation_probability"});
    if(ticket!==version)return;
    render(data);
    $("status").textContent="";
    const a=(await air)?.current;
    if(ticket!==version)return;
    const readings=$("metrics").querySelectorAll("b");
    readings[4].textContent=value(a?.us_aqi);
    readings[5].textContent=value(a?.pm2_5,"",1);
    $("air").textContent=a?"Aire estimado a las "+hour(a.time)+" · Hora local de la ciudad.":"Calidad del aire no disponible.";
  }catch{
    if(ticket!==version)return;
    $("report").hidden=true;
    $("status").textContent="No se pudo consultar el pronóstico para "+city.name+".";
    $("retry").hidden=false;
  }
}
$("day").onchange=graph;
$("refresh").onclick=$("retry").onclick=()=>load(city);
$("theme").onclick=()=>{$("theme").textContent=document.body.classList.toggle("light")?"☾":"☀";};
const reduce=matchMedia("(prefers-reduced-motion: reduce)");
let paused=reduce.matches,frame;
$("motion").onclick=()=>{paused=!paused;sky();};
reduce.onchange=()=>{paused=reduce.matches;if(weather)sky();};
function sky(){
  clearTimeout(frame);
  const g=$("sky").querySelector("canvas").getContext("2d");
  const {weather_code:code,is_day:day}=weather.current;
  const snow=[71,73,75,77,85,86].includes(code),wet=code>=51;
  $("motion").textContent=paused?"Animar":"Pausar";
  function draw(){
    if($("report").hidden)return;
    const t=performance.now()/1000;
    const grad=g.createLinearGradient(0,0,0,360);
    grad.addColorStop(0,day?(wet?"#324967":"#165ead"):"#0b1036");
    grad.addColorStop(1,day?(wet?"#8196ad":"#95dafa"):"#563d86");
    g.fillStyle=grad;g.fillRect(0,0,1200,360);
    function circle(x,y,r,color){g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,7);g.fill();}
    if(!day)for(let i=0;i<80;i++)circle(i*103%1200,i*i*29%340,1.5,"#ffffff99");
    if(!wet && code<3){
      g.shadowBlur=60;g.shadowColor=day?"#ffcc69":"#d9f6ff";
      circle(922,147,58,day?"#ffda80":"#fff5de");g.shadowBlur=0;
    }
    if(code>0)for(let i=0;i<(code<3?4:11);i++){
      const x=(i*373+t*(6+i)%1600)%1600-200,y=80+i*87%230;
      g.fillStyle=day?"#e4f3ff80":"#b0add955";g.beginPath();
      for(const [dx,dy,r] of [[-55,0,38],[0,-20,56],[58,0,44]]){g.moveTo(x+dx+r,y+dy);g.arc(x+dx,y+dy,r,0,7);}
      g.fill();
    }
    if(wet)for(let i=0;i<140;i++){
      const y=(i*233+t*(snow?38:340))%390-20,x=(i*131+1300-y*.2)%1200;
      if(snow)circle(x,y,3,"#fff");else{g.strokeStyle="#bdeaffbf";g.beginPath();g.moveTo(x,y);g.lineTo(x-3,y+15);g.stroke();}
    }
    if(code>=95){g.fillStyle="rgba(226,220,255,"+(.12+.1*Math.sin(t*2))+")";g.fillRect(0,0,1200,360);}
    if(!paused)frame=setTimeout(draw,50);
  }
  draw();
}
load(home);
