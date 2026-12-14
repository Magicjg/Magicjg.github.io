"use strict";
const $=id=>document.getElementById(id);
const note=text=>$("status").textContent=text;
const items=[];
let busy=false, current;
const bytes=n=>n<1024?n+" B":n<1048576?(n/1024).toFixed(1)+" KB":(n/1048576).toFixed(2)+" MB";
const describe=image=>image.width+" × "+image.height+" px · "+bytes(image.file.size);
function el(tag,text) {
  const node=document.createElement(tag);
  node.textContent=text;
  return node;
}

async function run(task) {
  if (busy) return;
  busy=true;
  $("drop").inert=true;
  try { await task(); }
  catch (e) { note(e.message); }
  finally { busy=false; $("drop").inert=false; }
}

function discard(item) {
  if (item.output) URL.revokeObjectURL(item.output.url);
  delete item.output;
  delete item.error;
}
function remove(item) {
  discard(item);
  URL.revokeObjectURL(item.url);
  items.splice(items.indexOf(item),1);
}
function inspect(output) {
  const image=output ? current.output : current;
  $("large").src=image.url;
  $("title").textContent=current.file.name;
  $("details").textContent=describe(image);
  $("before").setAttribute("aria-pressed",String(!output));
  $("after").setAttribute("aria-pressed",String(output));
  $("after").disabled=!current.output;
  if (!$("preview").open) $("preview").showModal();
}
$("preview").onclose=()=>{current=null;$("large").removeAttribute("src");};
$("before").onclick=()=>inspect(false);
$("after").onclick=()=>inspect(true);
$("close").onclick=()=>$("preview").close();

function card(item) {
  const article=el("article","");
  const open=el("button","");
  open.className="photo";
  open.setAttribute("aria-label","Ampliar "+item.file.name);
  const img=new Image();
  img.alt="";
  img.loading="lazy";
  img.src=(item.output||item).url;
  open.append(img);
  open.onclick=()=>{current=item;inspect(!!item.output);};
  article.append(open,el("h3",item.file.name),el("small","Original · "+describe(item)));
  const actions=el("div","");
  actions.className="row";
  if (item.output) {
    const info=el("small",item.output.ext.toUpperCase()+" · "+describe(item.output));
    info.className="done";
    article.append(info);
    const download=el("a","Descargar ↓");
    download.href=item.output.url;
    download.download=item.output.name;
    actions.append(download);
  } else if (item.error) article.append(el("small",item.error));
  const del=el("button","Quitar");
  del.onclick=()=>{remove(item);note("");render();};
  actions.append(del);
  article.append(actions);
  return article;
}

function render() {
  const done=items.filter(item=>item.output);
  $("welcome").hidden=!!items.length;
  $("editor").hidden=!items.length;
  $("total").textContent=items.length===1?"1 imagen":items.length+" imágenes";
  $("zip").disabled=!done.length;
  $("summary").textContent="";
  if (done.length) {
    const before=done.reduce((total,item)=>total+item.file.size,0);
    const after=done.reduce((total,item)=>total+item.output.file.size,0);
    const change=Math.round(100*(after-before)/before);
    $("summary").textContent=bytes(before)+" → "+bytes(after)+" ("+(change>0?"+":"")+change+" %)";
  }
  $("gallery").replaceChildren(...items.map(card));
}

async function add(files) {
  const failed=[];
  for (const [i,file] of files.entries()) {
    note("Leyendo "+(i+1)+" de "+files.length+"…");
    if (!/\.(png|jpe?g|webp)$/i.test(file.name)) {failed.push(file.name);continue;}
    const url=URL.createObjectURL(file);
    const image=new Image();
    image.src=url;
    try {
      await image.decode();
      const format=/\.png$/i.test(file.name)?"png":/\.webp$/i.test(file.name)?"webp":"jpeg";
      items.push({file,url,format,width:image.naturalWidth,height:image.naturalHeight});
    } catch { URL.revokeObjectURL(url); failed.push(file.name); }
  }
  items.forEach(discard);
  render();
  note(failed.length?"No se pudieron abrir: "+failed.join(", "):"");
}

function options() {
  items.forEach(discard);
  const type=$("format").value, mode=$("mode").value;
  $("sizeField").hidden=mode==="original";
  $("qualityField").hidden=type==="png";
  $("matte").hidden=type!=="jpeg" && type!=="original";
  $("percent").textContent=$("quality").value+"%";
  $("hint").textContent="Se conserva la proporción. "+(type==="png"?"PNG usa compresión sin pérdida. ":"")+
    (type==="jpeg" || type==="original"?"JPG reemplaza la transparencia con el fondo elegido. ":"")+
    "La salida es estática y no conserva los metadatos originales.";
  note("");
  render();
}
$("mode").onchange=()=>{ $("size").value=$("mode").value==="percent"?75:1200;options(); };
$("format").onchange=options;
for (const id of ["quality","size","color"]) $(id).oninput=options;

function dimensions(item) {
  const {width,height}=item;
  const mode=$("mode").value, n=$("size").valueAsNumber;
  const scale=mode==="original"?1:n/({percent:100,max:Math.max(width,height),width,height})[mode];
  const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
  if (w>16384 || h>16384 || w*h>40000000) throw Error("Reduce las dimensiones de salida.");
  return [w,h];
}
async function encode(item,names) {
  const [width,height]=dimensions(item);
  const format=$("format").value==="original"?item.format:$("format").value;
  const image=new Image();
  image.src=item.url;
  await image.decode();
  const canvas=document.createElement("canvas");
  canvas.width=width;
  canvas.height=height;
  try {
    const ctx=canvas.getContext("2d");
    if (!ctx) throw Error("No hay memoria suficiente. Reduce las dimensiones.");
    if (format==="jpeg") {
      ctx.fillStyle=$("color").value;
      ctx.fillRect(0,0,width,height);
    }
    ctx.imageSmoothingQuality="high";
    ctx.drawImage(image,0,0,width,height);
    const file=await new Promise(resolve=>canvas.toBlob(resolve,"image/"+format,Number($("quality").value)/100));
    if (!file) throw Error("No se pudo procesar. Prueba con un tamaño menor.");
    if (file.type!=="image/"+format) throw Error("Este navegador no puede exportar "+format+". Elige otro formato.");
    const ext=format==="jpeg"?"jpg":format;
    const stem=item.file.name.replace(/\.[^.]+$/,"").replace(/[\\/:*?"<>|]/g,"_")||"imagen";
    let name=stem+"."+ext, i=2;
    while(names.has(name.toLowerCase())) name=stem+"_"+i+++"."+ext;
    names.add(name.toLowerCase());
    return {file,url:URL.createObjectURL(file),width,height,name,ext};
  } finally { canvas.width=canvas.height=0; }
}

$("process").onclick=()=>run(async()=>{
  if ($("mode").value!=="original" && (!$("size").value || !$("size").reportValidity()))
    return note("Introduce una medida entera entre 1 y 16384.");
  const names=new Set();
  let failed=0;
  for (const [i,item] of items.entries()) {
    note("Procesando "+(i+1)+" de "+items.length+"…");
    discard(item);
    try { item.output=await encode(item,names); }
    catch (e) { item.error=e.message;failed++; }
  }
  render();
  note(failed?"Sin procesar: "+failed+". Revisa los avisos. El ZIP incluye solo los resultados disponibles.":"Toca una imagen para comparar el original con el resultado.");
});
$("zip").onclick=()=>run(async()=>{
  const zip=new JSZip();
  note("Preparando ZIP…");
  for (const item of items) if (item.output) zip.file(item.output.name,item.output.file);
  const a=document.createElement("a");
  a.href=URL.createObjectURL(await zip.generateAsync({type:"blob"}));
  a.download="MergeMasterImages.zip";
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  note("ZIP preparado.");
});
$("clear").onclick=()=>{
  if (!confirm("¿Quitar todas las imágenes y sus resultados?")) return;
  [...items].forEach(remove);
  $("format").value="webp";
  $("mode").value="original";
  $("quality").value=82;
  $("color").value="#ffffff";
  options();
};
$("theme").onclick=()=>{ $("theme").textContent=document.body.classList.toggle("light")?"☾":"☀"; };
document.querySelectorAll("[data-input]").forEach(b=>b.onclick=()=>$(b.dataset.input).click());
for (const id of ["files","folder"]) $(id).onchange=e=>{
  const files=[...e.target.files];
  e.target.value="";
  if (files.length) run(()=>add(files));
};
document.ondragover=e=>{e.preventDefault();$("drop").classList.add("over");};
document.ondragleave=e=>{if (!e.relatedTarget) $("drop").classList.remove("over");};
document.ondrop=e=>{
  e.preventDefault();
  $("drop").classList.remove("over");
  const files=[...e.dataTransfer.files];
  if (files.length) run(()=>add(files));
};
$("example").onclick=()=>run(async()=>{
  const files=await Promise.all(["mergemasterimages","dataconverter"].map(async name=>{
    const res=await fetch("./imagenes/"+name+".jpg");
    if (!res.ok) throw Error("No se pudo cargar el ejemplo.");
    return new File([await res.blob()],name+".jpg",{type:"image/jpeg"});
  }));
  await add(files);
});
options();
