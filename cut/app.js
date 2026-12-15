const $ = id => document.getElementById(id);
const out = $("out"), ctx = out.getContext("2d");
const original = document.createElement("canvas"), mask = document.createElement("canvas");
const small = document.createElement("canvas");
small.width = small.height = 320;
const sample = small.getContext("2d",{willReadFrequently:true});
const m = mask.getContext("2d");
let worker, job = 0, ready = false, filename, tool, compare = false, background = null;
let strokes = [], active = null;

function view(id) {
  for (const name of ["welcome","busy","studio"]) $(name).hidden = name!==id;
}
function stop(reason) {
  job++;
  worker?.terminate();
  worker = null;
  view(ready ? "studio" : "welcome");
  $("status").textContent = reason;
}
function startWorker() {
  const w = new Worker(new URL("./worker.js",import.meta.url),{type:"module"});
  const fail = () => stop("No se pudo iniciar la IA. Comprueba la conexión y prueba con un navegador actualizado.");
  w.onerror = fail;
  w.onmessage = ({data}) => {
    if (data.step) { $("step").textContent = data.step; return; }
    if (data.error) return fail();
    const pixels = sample.createImageData(320,320);
    for (let i=0;i<320*320;i++) pixels.data[4*i+3] = data.empty ? 255 : data.alpha[i];
    sample.putImageData(pixels,0,0);
    ready = true;
    background = null;
    strokes = [];
    active = null;
    view("studio");
    $("dimensions").textContent = out.width+" × "+out.height+" px";
    $("status").textContent = data.empty ? "No se distinguió el sujeto. Puedes borrar el fondo con el pincel." : "";
    select(null);
    rebuild();
  };
  return w;
}

async function load(file) {
  if (!$("busy").hidden) return;
  if (file && (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size>25000000)) {
    $("status").textContent = "Elige una imagen JPG, PNG o WebP de hasta 25 MB.";
    return;
  }
  const token = ++job;
  $("status").textContent = "";
  $("step").textContent = "Preparando imagen…";
  view("busy");
  let image;
  try {
    image = await createImageBitmap(file || document.querySelector("#welcome img"));
    if (token!==job) return;
    ready = false;
    filename = file ? file.name.replace(/\.[^.]+$/,"") : "ImageCut";
    const scale = Math.min(1,4096/Math.max(image.width,image.height),Math.sqrt(12000000/(image.width*image.height)));
    for (const canvas of [original,mask,out]) {
      canvas.width = Math.max(1,Math.floor(image.width*scale));
      canvas.height = Math.max(1,Math.floor(image.height*scale));
    }
    original.getContext("2d").drawImage(image,0,0,out.width,out.height);
    sample.fillStyle = "white";
    sample.fillRect(0,0,320,320);
    sample.drawImage(image,0,0,320,320);
    const pixels = sample.getImageData(0,0,320,320).data;
    $("step").textContent = worker ? "Analizando la imagen…" : "Preparando la IA en tu dispositivo…";
    worker ??= startWorker();
    worker.postMessage(pixels,[pixels.buffer]);
  } catch {
    if (token===job) stop("No pude procesar esa imagen. Prueba con otra foto o un tamaño menor.");
  } finally { image?.close(); }
}

function render() {
  ctx.globalCompositeOperation = "copy";
  ctx.drawImage(original,0,0);
  if (!compare) {
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(mask,0,0);
    if (background) {
      ctx.globalCompositeOperation = "destination-over";
      ctx.fillStyle = background;
      ctx.fillRect(0,0,out.width,out.height);
    }
  }
  ctx.globalCompositeOperation = "source-over";
  $("compare").textContent = compare ? "Ver recorte" : "Ver original";
  $("compare").setAttribute("aria-pressed",compare);
  $("clear").setAttribute("aria-pressed",!background);
  $("save").disabled = compare;
  $("undo").disabled = $("reset").disabled = !strokes.length;
}
function strokeLine(stroke,a,b) {
  m.globalCompositeOperation = stroke.tool==="erase" ? "destination-out" : "source-over";
  m.lineWidth = stroke.width;
  m.lineCap = "round";
  m.beginPath();
  m.moveTo(...a);
  m.lineTo(...b);
  m.stroke();
}
function rebuild() {
  m.globalCompositeOperation = "copy";
  m.imageSmoothingQuality = "high";
  m.drawImage(small,0,0,out.width,out.height);
  for (const s of strokes) s.points.forEach((point,i) => strokeLine(s,s.points[i-1] || point,point));
  compare = false;
  render();
}
function select(mode) {
  tool = mode;
  compare = false;
  out.classList.toggle("paint",!!tool);
  for (const id of ["erase","restore"]) $(id).setAttribute("aria-pressed",id===tool);
}
function paint(e) {
  if (!active || active.id!==e.pointerId) return;
  const rect = out.getBoundingClientRect();
  const point = [(e.clientX-rect.left)*out.width/rect.width,(e.clientY-rect.top)*out.height/rect.height];
  strokeLine(active,active.points.at(-1) || point,point);
  active.points.push(point);
  render();
}
out.onpointerdown = e => {
  if (!tool || active || e.button!==0) return;
  out.setPointerCapture(e.pointerId);
  active = {id:e.pointerId,tool,width:Number($("brush").value)*out.width/out.getBoundingClientRect().width,points:[]};
  strokes.push(active);
  paint(e);
};
out.onpointermove = paint;
out.onlostpointercapture = e => { if (active?.id===e.pointerId) active = null; };
for (const id of ["erase","restore"]) $(id).onclick = () => { select(tool===id ? null : id); render(); };
$("undo").onclick = () => { strokes.pop(); rebuild(); };
$("reset").onclick = () => { strokes = []; rebuild(); };
$("compare").onclick = () => { const next = !compare; select(null); compare = next; render(); };
$("clear").onclick = () => { compare = false; background = null; render(); };
$("color").onclick = $("color").oninput = () => { compare = false; background = $("color").value; render(); };
$("save").onclick = () => {
  const name = filename+"-recorte.png";
  out.toBlob(blob => {
    if (!blob) { $("status").textContent = "No se pudo exportar el PNG."; return; }
    const a = document.createElement("a");
    a.download = name;
    a.href = URL.createObjectURL(blob);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href),60000);
  });
};
$("theme").onclick = () => { $("theme").textContent = document.body.classList.toggle("light") ? "☾" : "☀"; };
$("choose").onclick = $("change").onclick = () => $("file").click();
$("file").onchange = e => { if (e.target.files.length) load(e.target.files[0]); e.target.value = ""; };
$("example").onclick = () => load();
$("cancel").onclick = () => stop("Operación cancelada.");
document.onpaste = e => { if (e.clipboardData.files.length) load(e.clipboardData.files[0]); };
$("drop").ondragover = e => { e.preventDefault(); $("drop").classList.add("over"); };
$("drop").ondragleave = () => $("drop").classList.remove("over");
$("drop").ondrop = e => {
  e.preventDefault();
  $("drop").classList.remove("over");
  if (e.dataTransfer.files.length) load(e.dataTransfer.files[0]);
};
