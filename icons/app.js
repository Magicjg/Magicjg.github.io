import {build} from "./export.js";

const $ = id => document.getElementById(id);
const preview = $("preview"), controls = $("controls");
const canvases = document.querySelectorAll("canvas");
let image, drag, request = 0, x = 0, y = 0, busy = false;

function render(canvas,opaque=false) {
  const n = canvas.width;
  const ctx = canvas.getContext("2d",{alpha:!opaque});
  const side = $("fit").value==="cover" ? Math.min(image.width,image.height) : Math.max(image.width,image.height);
  const ratio = n/side*Number($("scale").value)/100;
  const w = image.width*ratio, h = image.height*ratio;
  ctx.clearRect(0,0,n,n);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(0,0,n,n,opaque ? 0 : n*Number($("shape").value));
  ctx.clip();
  if (opaque || !$("clear").checked) {
    ctx.fillStyle = $("color").value;
    ctx.fillRect(0,0,n,n);
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image,(n-w)/2+n*x,(n-h)/2+n*y,w,h);
  ctx.restore();
}
function refresh() {
  $("percent").textContent = $("scale").value+"%";
  const format = $("format").value;
  $("sizeRow").hidden = format!=="png";
  const ext = ["ico","icns","png"].includes(format) ? format : "zip";
  $("save").textContent = "Descargar "+ext.toUpperCase()+" ↓";
  if (image) for (const canvas of canvases) render(canvas);
}
function reset() {
  x = y = 0;
  $("fit").value = "contain";
  $("shape").value = "0.22";
  $("color").value = "#181226";
  $("clear").checked = true;
  $("scale").value = 100;
  refresh();
}
async function load(file) {
  if (busy) return;
  const id = ++request;
  const status = $("status");
  if (file && (file.size>20000000 || !/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type))) {
    status.textContent = "Elige una imagen PNG, JPG, WebP o SVG de hasta 20 MB.";
    return;
  }
  const url = file ? URL.createObjectURL(file) : "./icons/sample.svg";
  try {
    const source = new Image();
    source.src = url;
    await source.decode();
    if (id!==request) return;
    if (!source.naturalWidth || !source.naturalHeight) throw Error();
    image = source;
    $("caption").textContent = file ? file.name+" · Arrastra el icono para moverlo" : "Ejemplo · Arrastra una imagen aquí o pégala";
    $("save").disabled = false;
    $("demo").disabled = !file;
    status.textContent = "";
    reset();
  } catch {
    if (id===request) status.textContent = "No pude abrir la imagen. Prueba con otro archivo.";
  } finally { if (file) URL.revokeObjectURL(url); }
}

for (const field of controls.querySelectorAll("input:not([type=file]),select")) {
  field.oninput = () => {
    if (field.id==="color") $("clear").checked = false;
    if (field.id==="fit") x=y=0;
    refresh();
  };
}
preview.onpointerdown = e => {
  if (busy || !image || drag || e.button!==0) return;
  preview.setPointerCapture(e.pointerId);
  drag = {id:e.pointerId,left:e.clientX,top:e.clientY,x,y};
};
preview.onpointermove = e => {
  if (drag?.id!==e.pointerId || busy) return;
  const limit = n => Math.max(-.49,Math.min(.49,n));
  x = limit(drag.x+(e.clientX-drag.left)/preview.clientWidth);
  y = limit(drag.y+(e.clientY-drag.top)/preview.clientHeight);
  refresh();
};
preview.onlostpointercapture = () => drag=null;
$("theme").onclick = () => { $("theme").textContent = document.body.classList.toggle("light") ? "☾" : "☀"; };
$("choose").onclick = () => $("file").click();
$("reset").onclick = reset;
$("demo").onclick = () => load();
$("file").onchange = e => { if (e.target.files.length) load(e.target.files[0]); e.target.value=""; };
document.onpaste = e => { if (e.clipboardData.files.length) load(e.clipboardData.files[0]); };
document.ondragover = e => e.preventDefault();
$("stage").ondragover = () => $("stage").classList.add("over");
$("stage").ondragleave = () => $("stage").classList.remove("over");
document.ondrop = e => {
  e.preventDefault();
  $("stage").classList.remove("over");
  if (e.dataTransfer.files.length) load(e.dataTransfer.files[0]);
};
$("save").onclick = async () => {
  if (!image || busy) return;
  busy = controls.inert = true;
  request++;
  $("status").textContent = "Preparando iconos…";
  const format = $("format").value, size = Number($("size").value);
  try {
    const blob = await build(format,size,render);
    const names = {all:"completo.zip",desktop:"escritorio.zip",web:"web.zip",mobile:"movil.zip",png:size+".png",ico:"Windows.ico",icns:"macOS.icns"};
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "IconForge-"+names[format];
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),60000);
    $("status").textContent = "Archivo creado · "+link.download;
  } catch { $("status").textContent = "No se pudo exportar. Prueba con una imagen más pequeña."; }
  finally { busy = controls.inert = false; }
};
load();
