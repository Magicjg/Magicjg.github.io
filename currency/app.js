const $ = id => document.getElementById(id);
const codes = "MXN USD EUR CAD GBP JPY CNY CHF AUD BRL ARS CLP COP PEN UYU CRC DOP GTQ HNL NIO BOB PYG INR KRW NZD NOK SEK DKK PLN TRY ZAR HKD SGD THB AED ILS IDR CZK HUF RON".split(" ");
const names = new Intl.DisplayNames("es-MX", { type: "currency" });
const dateFormat = new Intl.DateTimeFormat("es-MX", {day:"numeric", month:"short", year:"numeric", timeZone:"UTC"});
const dateText = day => dateFormat.format(new Date(day));
const fmt = value => value.toLocaleString("es-MX", {maximumSignificantDigits:7});
const key = "aj.currencyforge.pairs";
const pair = () => $("from").value + "/" + $("to").value;
let favorites = new Set(), series = [], request, timer;

for (const code of codes) {
  for (const id of ["from","to"]) $(id).add(new Option(code+" · "+names.of(code),code));
}
$("from").value = "USD";
try {
  const saved = JSON.parse(localStorage.getItem(key));
  if (Array.isArray(saved)) favorites = new Set(saved.filter(item => {
    if (typeof item !== "string") return false;
    const [a,b,...rest] = item.split("/");
    return !rest.length && a !== b && codes.includes(a) && codes.includes(b);
  }));
} catch {}

function renderFavorites() {
  const active = favorites.has(pair());
  $("star").setAttribute("aria-pressed",active);
  $("star").textContent = active ? "★ Quitar par" : "☆ Guardar par";
  $("favorites").replaceChildren();
  for (const item of favorites) {
    const button = document.createElement("button");
    button.textContent = item;
    button.setAttribute("aria-pressed",item === pair());
    button.onclick = () => {
      [$("from").value,$("to").value] = item.split("/");
      update();
      $("star").focus();
    };
    $("favorites").append(button);
  }
}
$("star").onclick = () => {
  if (!favorites.delete(pair())) favorites.add(pair());
  try { localStorage.setItem(key,JSON.stringify([...favorites])); }
  catch { $("feedback").textContent = "No se pudo guardar el cambio en este navegador."; }
  renderFavorites();
};
$("theme").onclick = () => {
  $("theme").textContent = document.body.classList.toggle("light") ? "☾" : "☀";
};

function convert() {
  const input = $("amount").value.trim();
  const valid = /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{0,6})?$/.test(input);
  const n = Number(input.replaceAll(",",""));
  $("amount").setAttribute("aria-invalid",!valid);
  $("feedback").textContent = valid ? "" : "Usa punto para los decimales. Ejemplo: 1,250.50";
  const last = series.at(-1);
  $("result").textContent = valid && last
    ? (n*last.rate).toLocaleString("es-MX",{minimumFractionDigits:2,maximumFractionDigits:8})+" "+last.quote : "—";
  $("rate").textContent = last ? "1 "+last.base+" = "+fmt(last.rate)+" "+last.quote+" · "+dateText(last.date) : "";
}
$("amount").oninput = convert;

function draw() {
  const first = series[0], last = series.at(-1);
  const min = series.reduce((a,b)=>a.rate<=b.rate?a:b);
  const max = series.reduce((a,b)=>a.rate>=b.rate?a:b);
  for (const [id,r] of Object.entries({min,max})) {
    $(id).textContent = fmt(r.rate);
    $(id+"Date").textContent = dateText(r.date);
  }
  const pct = last.rate/first.rate-1;
  $("delta").textContent = series.length===1 ? "—" : pct.toLocaleString("es-MX",{style:"percent",signDisplay:"exceptZero",maximumFractionDigits:2});
  $("range").textContent = series.length+" "+(series.length===1?"registro":"registros");
  const points = series.map(r=>[
    first===last ? 500 : 10+980*(Date.parse(r.date)-Date.parse(first.date))/(Date.parse(last.date)-Date.parse(first.date)),
    min.rate===max.rate ? 100 : 185-170*(r.rate-min.rate)/(max.rate-min.rate)
  ]);
  const path = "M"+points.join(" L");
  $("chart").innerHTML = `<svg viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="fade" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".28"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
    <path d="${path} V200 H10 Z" fill="url(#fade)"/>
    <path d="${path}" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    <line id="marker" y1="0" y2="200" stroke="currentColor" stroke-dasharray="5 4" stroke-width="2"/>
    <circle id="dot" r="7" fill="currentColor"/></svg>`;
  const cursor = $("cursor");
  cursor.max = series.length-1;
  cursor.value = cursor.max;
  cursor.disabled = first===last;
  cursor.oninput = () => {
    const r=series[cursor.value], [x,y]=points[cursor.value];
    $("dot").setAttribute("cx",x);
    $("dot").setAttribute("cy",y);
    for(const attr of ["x1","x2"]) $("marker").setAttribute(attr,x);
    $("point").textContent = dateText(r.date)+" · 1 "+r.base+" = "+fmt(r.rate)+" "+r.quote;
    cursor.setAttribute("aria-valuetext",$("point").textContent);
  };
  cursor.oninput();
  $("rows").replaceChildren();
  for (const r of series.slice().reverse()) {
    const tr=$("rows").insertRow();
    tr.insertCell().textContent=dateText(r.date);
    tr.insertCell().textContent=r.rate+" "+r.quote;
  }
}

async function load(base,quote,from,to) {
  const controller = request = new AbortController();
  const timeout = setTimeout(()=>controller.abort(),15000);
  try {
    const url = new URL("https://api.frankfurter.dev/v2/rates");
    url.search = new URLSearchParams({base,quotes:quote,from,to});
    const res = await fetch(url,{signal:controller.signal,credentials:"omit",referrerPolicy:"no-referrer"});
    if (!res.ok) throw Error();
    const data = await res.json();
    if (request!==controller) return;
    const rows = data.filter(r=>r.base===base && r.quote===quote && Number.isFinite(r.rate) && r.rate>0 &&
      /^\d{4}-\d{2}-\d{2}$/.test(r.date) && r.date>=from && r.date<=to && Number.isFinite(Date.parse(r.date)));
    if (!rows.length) {
      $("status").textContent="Sin tasas disponibles. Prueba otro periodo o par.";
      return;
    }
    series=rows.sort((a,b)=>a.date.localeCompare(b.date));
    draw();
    convert();
    $("status").textContent = dateText(series[0].date)+" · "+fmt(series[0].rate)+" → "+dateText(series.at(-1).date)+" · "+fmt(series.at(-1).rate)+" "+quote;
    $("series").hidden=false;
    $("csv").disabled=false;
  } catch {
    if (request!==controller) return;
    series=[];
    convert();
    $("status").textContent="No se pudo consultar Frankfurter. Revisa tu conexión o prueba más tarde.";
    $("retry").hidden=false;
  } finally { clearTimeout(timeout); }
}

function update() {
  clearTimeout(timer);
  request?.abort();
  request=null;
  series=[];
  convert();
  renderFavorites();
  $("series").hidden=$("retry").hidden=$("csv").disabled=true;
  const [base,quote]=pair().split("/");
  const from=$("start").value, to=$("end").value;
  $("title").textContent="Historial · "+pair();
  if(base===quote) {
    $("status").textContent="Elige dos monedas distintas.";
  } else if(!from || !to || !$("start").validity.valid || !$("end").validity.valid || from>to || Date.parse(to)-Date.parse(from)>365*86400000) {
    $("status").textContent="Elige fechas válidas, de inicio a fin, hasta hoy y con un máximo de 366 días.";
  } else {
    $("status").textContent="Consultando tasas…";
    timer=setTimeout(()=>load(base,quote,from,to),200);
  }
}
$("swap").onclick=()=>{
  [$("from").value,$("to").value]=[$("to").value,$("from").value];
  update();
};
$("from").onchange=$("to").onchange=$("retry").onclick=update;
const now=new Date();
const today=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate());
const iso=stamp=>new Date(stamp).toISOString().slice(0,10);
function period(days) {
  for(const btn of $("presets").children) btn.setAttribute("aria-pressed",Number(btn.dataset.days)===days);
  if(days) {
    $("start").value=iso(today-(days-1)*86400000);
    $("end").value=iso(today);
  }
  update();
}
for(const id of ["start","end"]) {
  $(id).max=iso(today);
  $(id).min="1948-01-01";
  $(id).oninput=()=>period(0);
}
for(const btn of $("presets").children) btn.onclick=()=>period(Number(btn.dataset.days));
$("csv").onclick=()=>{
  if(!series.length) return;
  const rows=series.map(r=>[r.date,r.base,r.quote,r.rate].join(","));
  const url=URL.createObjectURL(new Blob(["fecha,origen,destino,tasa\r\n",rows.join("\r\n")],{type:"text/csv;charset=utf-8"}));
  const link=document.createElement("a");
  link.href=url;
  link.download="CurrencyForge-"+pair().replace("/","-")+"-"+series[0].date+"-"+series.at(-1).date+".csv";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
};
period(30);
