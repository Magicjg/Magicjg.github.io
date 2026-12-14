const $=id=>document.getElementById(id);
$("mode").onchange=()=>{
  $("notice").textContent="Cloudflare · "+($("mode").value==="quick"?"3 MB":"hasta 39 MB")+" de prueba";
  dial("En espera",null);
  for (const k of metrics) $(k).textContent="—";
};
const metrics=["down","up","latency","jitter"];
const key="aj.netpulse.v1";
const fmt=value=>value.toLocaleString("es-MX",{maximumFractionDigits:2});
const label=mode=>mode==="quick"?"Rápida":"Ampliada";
const median=list=>[...list].sort((a,b)=>a-b)[Math.floor(list.length/2)];
let controller=null, records=[];

// Use a logarithmic scale so slower connections also move the dial.
const ratio=n=>Math.min(1,Math.log10(n+1)/Math.log10(1001));
for (const n of [0,1,5,10,25,50,100,250,500,1000]) {
  const angle=Math.PI*ratio(n);
  const t=document.createElementNS("http://www.w3.org/2000/svg","text");
  t.setAttribute("x",180-171*Math.cos(angle));
  t.setAttribute("y",186-171*Math.sin(angle));
  t.setAttribute("text-anchor","middle");
  t.textContent=n;
  $("scale").append(t);
}
function dial(phase,value,unit="Mbps") {
  $("phase").textContent=phase;
  $("speed").textContent=value==null?"—":fmt(value);
  $("unit").textContent=unit;
  $("arc").setAttribute("stroke-dasharray",100*ratio(value||0)+" 101");
}
function displayHistory() {
  const table=document.querySelector("table");
  table.hidden=$("clear").disabled=$("export").disabled=!records.length;
  const body=table.tBodies[0];
  body.replaceChildren();
  for (const item of records) {
    const row=body.insertRow();
    const date=new Date(item.date).toLocaleString("es-MX",{dateStyle:"short",timeStyle:"short"});
    row.insertCell().textContent=date;
    row.insertCell().textContent=label(item.mode);
    for (const k of metrics) row.insertCell().textContent=fmt(item[k])+(["down","up"].includes(k)?" Mbps":" ms");
  }
}
function save() {
  displayHistory();
  try {
    if (records.length) localStorage.setItem(key,JSON.stringify(records));
    else localStorage.removeItem(key);
  } catch { $("storage").textContent="No se pudo actualizar el historial de este navegador."; }
}
try {
  const data=JSON.parse(localStorage.getItem(key)||"[]");
  records=data.filter(r=>r && Number.isFinite(r.date) && metrics.every(k=>Number.isFinite(r[k]) && r[k]>=0)).slice(0,30);
} catch { $("storage").textContent="El historial de este navegador no está disponible."; }
displayHistory();
$("clear").onclick=()=>{
  if (confirm("¿Borrar el historial de NetPulse en este navegador?")) { records=[]; save(); }
};
$("export").onclick=()=>{
  const csv=["Fecha UTC,Prueba,Descarga Mbps,Subida Mbps,Latencia ms,Variación ms",
    ...records.map(r=>[new Date(r.date).toISOString(),label(r.mode),...metrics.map(k=>r[k].toFixed(3))].join(","))];
  const link=document.createElement("a");
  link.href=URL.createObjectURL(new Blob(["\ufeff"+csv.join("\r\n")],{type:"text/csv;charset=utf-8"}));
  link.download="NetPulse.csv";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),60000);
};
$("theme").onclick=()=>{ $("theme").textContent=document.body.classList.toggle("light")?"☾":"☀"; };

async function transfer(direction,bytes,signal) {
  const upload=direction==="up";
  const url=new URL(upload?"https://speed.cloudflare.com/__up":"https://speed.cloudflare.com/__down");
  if (!upload) url.searchParams.set("bytes",bytes);
  url.searchParams.set("cache",crypto.randomUUID());
  const options={signal,cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",redirect:"error"};
  if (upload) {
    options.method="POST";
    options.body=new Uint8Array(bytes);
  }
  const start=performance.now();
  const response=await fetch(url,options);
  if (!response.ok) throw Error("HTTP "+response.status);
  const payload=await response.arrayBuffer();
  const elapsed=performance.now()-start;
  if (!upload && payload.byteLength!==bytes) throw Error("Descarga incompleta");
  if (elapsed<=0) throw Error("Tiempo inválido");
  return elapsed;
}

async function test(mode,signal) {
  const result={mode};
  const timings=[];
  dial("Latencia",null,"ms");
  $("notice").textContent="Conectando con Cloudflare…";
  await transfer("down",0,signal);
  for (let i=0;i<7;i++) {
    $("notice").textContent="Midiendo latencia · "+(i+1)+" de 7";
    timings.push(await transfer("down",0,signal));
    dial("Latencia",timings.at(-1),"ms");
  }
  result.latency=median(timings);
  result.jitter=timings.slice(1).reduce((sum,t,i)=>sum+Math.abs(t-timings[i]),0)/6;
  for (const k of ["latency","jitter"]) $(k).textContent=fmt(result[k]);

  for (const direction of ["down","up"]) {
    const phase=direction==="down"?"Descarga":"Subida";
    const speeds=[];
    dial(phase,null);
    // Three samples at 0.5 MB, then three at 6 MB if the link can handle it.
    const stages=mode==="quick"?[500000]:[500000,6000000];
    for (const bytes of stages) {
      if (bytes>500000 && median(speeds)<6) break;
      speeds.length=0;
      for (let i=0;i<3;i++) {
        $("notice").textContent=phase+" · "+fmt(bytes/1000000)+" MB · "+(i+1)+" de 3";
        const ms=await transfer(direction,bytes,signal);
        const rate=bytes*8/(1000*ms);
        speeds.push(rate);
        dial(phase,rate);
        $(direction).textContent=fmt(rate);
      }
    }
    result[direction]=median(speeds);
    $(direction).textContent=fmt(result[direction]);
  }
  return {...result,date:Date.now()};
}

$("start").onclick=async()=>{
  if (controller) {controller.abort();return;}
  controller=new AbortController();
  const signal=controller.signal;
  const timeout=setTimeout(()=>controller.abort("timeout"),90000);
  $("start").textContent="Cancelar prueba";
  $("start").classList.add("running");
  $("mode").disabled=true;
  for (const k of metrics) $(k).textContent="—";
  try {
    const result=await test($("mode").value,signal);
    signal.throwIfAborted();
    dial("Descarga",result.down);
    $("notice").textContent="Prueba completa · "+label(result.mode);
    records=[result,...records].slice(0,30);
    save();
  } catch {
    dial("Sin resultado",null);
    for (const k of metrics) $(k).textContent="—";
    $("notice").textContent=signal.aborted ?
      (signal.reason==="timeout"?"Se agotó el tiempo. Prueba el modo rápido.":"Prueba cancelada.") :
      "No se completó la medición. Revisa tu conexión o el acceso a speed.cloudflare.com.";
  } finally {
    clearTimeout(timeout);
    controller=null;
    $("start").classList.remove("running");
    $("start").textContent="Volver a medir";
    $("mode").disabled=false;
  }
};
