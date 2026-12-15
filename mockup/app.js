import {draw} from "./render.js";
const $ = id => document.getElementById(id);
const canvas = $("preview");
const buttons = [...document.querySelectorAll("#templates button")];
const samples = {};
const pan = {x:0,y:0};
let kind = "phone", custom, mapping, drag, request = 0;
function image() {
  return custom || samples[kind];
}
function dimensions() {
  return $("size").value.split("x").map(Number);
}
function settings() {
  return {kind,pan,metal:$("metal").value,shadow:$("shadow").checked,
    angle:Number($("angle").value),zoom:$("zoom").value/100,fit:$("fit").value,
    bg:$("bg").value,color:$("color").value};
}
function render() {
  $("color").hidden = $("bg").value!=="flat";
  $("percent").value = $("zoom").value+"%";
  $("degrees").value = $("angle").value+"°";
  $("demo").disabled = !custom;
  buttons.forEach(button=>button.setAttribute("aria-pressed",button.dataset.kind===kind));
  const source = image();
  $("save").disabled = !source;
  if (!source) return;
  const [w,h] = dimensions();
  const factor = Math.min(1,1600/Math.max(w,h));
  canvas.width = Math.round(w*factor);
  canvas.height = Math.round(h*factor);
  mapping = draw(canvas,source,settings());
}
function center() {
  pan.x = pan.y = 0;
  $("zoom").value = "100";
  render();
}
for (const button of buttons) button.onclick = () => {
  kind = button.dataset.kind;
  center();
};
for (const control of document.querySelectorAll(".controls select,.controls input")) {
  control.oninput = control.id==="fit" ? center : render;
}
$("reset").onclick = () => {
  for (const select of document.querySelectorAll("select")) select.selectedIndex = 0;
  $("angle").value = -12;
  $("shadow").checked = true;
  $("color").value = "#aeeede";
  center();
};
$("theme").onclick = () => { $("theme").textContent = document.body.classList.toggle("light") ? "☾" : "☀"; };
$("demo").onclick = () => {
  request++;
  custom?.close();
  custom = null;
  $("caption").textContent = "Ejemplo · Arrastra una captura aquí o pégala";
  $("status").textContent = "";
  center();
};
async function load(file) {
  const id = ++request;
  if (!file || !/^image\/(png|jpeg|webp)$/.test(file.type) || file.size>25000000) {
    $("status").textContent = "Elige una captura PNG, JPG o WebP de hasta 25 MB.";
    return;
  }
  try {
    const bitmap = await createImageBitmap(file);
    if (id!==request) { bitmap.close(); return; }
    custom?.close();
    custom = bitmap;
    $("caption").textContent = file.name+" · "+bitmap.width+" × "+bitmap.height+" px";
    $("status").textContent = "";
    center();
  } catch { $("status").textContent = "No se pudo abrir la captura. Prueba con otra imagen."; }
}
$("choose").onclick = () => $("file").click();
$("file").onchange = e => { if (e.target.files.length) load(e.target.files[0]); e.target.value=""; };
document.onpaste = e => { if (e.clipboardData.files.length) load(e.clipboardData.files[0]); };
document.ondragover = e => e.preventDefault();
$("stage").ondragover = () => $("stage").classList.add("over");
$("stage").ondragleave = () => $("stage").classList.remove("over");
document.ondrop = e => {
  e.preventDefault();
  $("stage").classList.remove("over");
  load(e.dataTransfer.files[0]);
};

function point(e) {
  const box = canvas.getBoundingClientRect();
  return mapping.inverse.transformPoint({x:(e.clientX-box.left)*canvas.width/box.width,
    y:(e.clientY-box.top)*canvas.height/box.height});
}
const clamp = n => Math.min(1,Math.max(-1,n));
canvas.onpointerdown = e => {
  if (!mapping || drag || e.button!==0) return;
  canvas.setPointerCapture(e.pointerId);
  drag = {id:e.pointerId,start:point(e),...pan};
};
canvas.onpointermove = e => {
  if (drag?.id!==e.pointerId) return;
  const p = point(e);
  if (mapping.dx>.01) pan.x = clamp(drag.x+(p.x-drag.start.x)/mapping.dx);
  if (mapping.dy>.01) pan.y = clamp(drag.y+(p.y-drag.start.y)/mapping.dy);
  render();
};
canvas.onlostpointercapture = () => drag=null;
$("save").onclick = () => {
  const output = document.createElement("canvas");
  [output.width,output.height] = dimensions();
  const name = "MockupStudio-"+kind+"-"+$("size").value+".png";
  draw(output,image(),settings());
  output.toBlob(blob=>{
    if (!blob) { $("status").textContent = "No se pudo exportar. Prueba un tamaño menor."; return; }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),60000);
  });
};

render();
for (const type of ["phone","tablet","laptop","monitor"]) {
  const sample = new Image();
  sample.onload = () => { samples[type]=sample; render(); };
  sample.onerror = () => { if (!custom) $("status").textContent = "El ejemplo no está disponible. Elige una captura."; };
  sample.src = "./mockup/"+type+".jpg";
}
