"use strict";
const $ = id => document.getElementById(id);
const {PDFDocument, degrees} = PDFLib;
const pdfjs = import("./vendor/pdf.min.mjs?v=6.5.438").then(lib => {
  if (lib.version !== "6.5.438") throw Error("Versión de PDF.js inesperada");
  lib.GlobalWorkerOptions.workerSrc = new URL("./merge/vendor/pdf.worker.min.mjs?v=6.5.438", location.href).href;
  return lib;
}).catch(() => null);
const activePreviews = new Set();
let worker;
let pages = [], undoStack = [], busy = false, moving = null;
const selected = new Set();
const note = text => $("status").textContent = text;
const clean = name => name.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").trim().replace(/[. ]+$/, "") || "Documento";
const stem = name => name.replace(/\.[^.]+$/, "");
const group = name => clean(stem(name).replace(/[\s_-]+\d+$/, "").replace(/\(\d+\)$/, "").trim() || stem(name));
const sources = list => [...new Set(list.map(p => p.src))];
const download = (data, name) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(data);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
};

async function run(task) {
  if (busy) return;
  busy = true;
  $("drop").inert = true;
  note("Procesando…");
  try { await task(); }
  catch (error) { note("No se pudo completar la operación. " + error.message); }
  finally { busy = false; $("drop").inert = false; }
}

async function load(file) {
  const data = new Uint8Array(await file.arrayBuffer());
  let doc;
  if (/\.pdf$/i.test(file.name)) {
    doc = await PDFDocument.load(data);
  } else {
    doc = await PDFDocument.create();
    const img = /\.png$/i.test(file.name) ? await doc.embedPng(data) : await doc.embedJpg(data);
    const size = img.scale(.72);
    doc.addPage([size.width,size.height]).drawImage(img, size);
  }
  if (!doc.getPageCount()) throw Error("PDF vacío");
  return {file, doc};
}

async function add(files) {
  const added = [], failed = [];
  for (const file of files) {
    if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) { failed.push(file.name); continue; }
    note("Leyendo " + file.name);
    try {
      const src = await load(file);
      src.doc.getPages().forEach((_, index) => added.push({src, index, angle:0}));
    } catch { failed.push(file.name); }
  }
  if (added.length) change([...pages, ...added]);
  note(failed.length ? "No se pudieron abrir estos archivos. Revisa el formato o la contraseña: " + failed.join(", ") : "");
}

async function paint(page, pixels) {
  const lib = await pdfjs;
  if (!lib) throw Error("Vista previa no disponible.");
  const {src,index,angle} = page;
  worker ??= new lib.PDFWorker();
  activePreviews.add(src);
  src.preview ??= (async () => {
    const data = /\.pdf$/i.test(src.file.name) ? await src.file.arrayBuffer() : await src.doc.save();
    // Canvas only. Do not initialize a viewer, scripting manager or XFA layer.
    return lib.getDocument({
      data, worker, enableXfa:false, useWasm:false, useWorkerFetch:false,
      isEvalSupported:false
    }).promise;
  })();
  const original = await (await src.preview).getPage(index + 1);
  const rotation = (original.rotate + angle) % 360;
  const box = original.getViewport({scale:1, rotation});
  const viewport = original.getViewport({scale:pixels / Math.max(box.width,box.height), rotation});
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  await original.render({canvas,viewport}).promise;
  return canvas;
}

// Render only visible thumbnails, two at a time.
let queue = [], rendering = 0;
async function drain() {
  if (rendering >= 2) return;
  rendering++;
  try {
    while (queue.length) {
      const item = queue.shift();
      if (!item.isConnected || !pages.includes(item.page)) continue;
      try { item.replaceChildren(await paint(item.page, 330)); }
      catch { item.textContent = "Sin vista previa"; }
    }
  } finally { rendering--; }
}
const observer = new IntersectionObserver(entries => {
  for (const entry of entries) if (entry.isIntersecting) {
    observer.unobserve(entry.target);
    queue.push(entry.target);
    drain();
  }
});

function change(next) {
  if (pages.length) undoStack = [...undoStack.slice(-19), pages];
  pages = next;
  selected.clear();
  render();
}
function move(from,to) {
  if (from === to || from < 0 || to < 0 || to >= pages.length) return;
  const next = [...pages];
  next.splice(to,0,...next.splice(from,1));
  change(next);
  $("grid").children[to].scrollIntoView({block:"nearest"});
}
function turn(p,delta) { return {...p,angle:(p.angle+delta+360)%360}; }
function update() {
  const n = pages.length, k = selected.size;
  $("count").textContent = n + (n === 1 ? " página" : " páginas") + (k ? " · Selección: " + k : "");
  for (const id of ["left","right","remove"]) $(id).disabled = !k;
  $("all").textContent = k === n ? "Ninguna" : "Todas";
  $("undo").disabled = !undoStack.length;
  const mode = $("format").value;
  $("download").textContent = "Descargar " + (["merge","compact"].includes(mode) ? "PDF" : "ZIP");
  $("hint").textContent = (k ? "Se exportará solo la selección. " : "Se exportarán todas las páginas. ") + ({
    group:"Por ejemplo, Factura_1 y Factura_2 se unen en Factura.pdf.",
    compact:"Convierte las páginas a JPEG. El texto deja de ser seleccionable y el tamaño puede aumentar.",
    png:"Cada página se guarda como una imagen PNG."
  }[mode] || "");
}

function render() {
  note("");
  $("welcome").hidden = !!pages.length;
  $("editor").hidden = !pages.length;
  $("range").value = "";
  const visible = new Set(sources(pages));
  for (const src of activePreviews) {
    if (!visible.has(src)) {
      src.preview.then(doc => doc.destroy()).catch(() => {});
      delete src.preview;
      activePreviews.delete(src);
    }
  }
  observer.disconnect();
  queue = [];
  const grid = $("grid"), scroll = grid.scrollTop;
  const cards = pages.map((p,i) => {
    const card = $("card").content.firstElementChild.cloneNode(true);
    const check = card.querySelector("input"), thumb = card.querySelector(".thumb");
    card.querySelector("strong").textContent = "Pág. " + (i+1);
    const label = card.querySelector("small");
    label.title = label.textContent = (p.index+1) + " · " + p.src.file.name;
    check.checked = selected.has(p);
    check.onchange = () => { check.checked ? selected.add(p) : selected.delete(p); update(); };
    thumb.page = p;
    thumb.setAttribute("aria-label","Ampliar página " + (i+1));
    thumb.onclick = () => show(i);
    observer.observe(thumb);
    const [back,rotate,forward] = card.querySelectorAll("[data-op]");
    back.disabled = i === 0;
    forward.disabled = i === pages.length-1;
    back.onclick = () => move(i,i-1);
    forward.onclick = () => move(i,i+1);
    rotate.onclick = () => change(pages.map(q => q === p ? turn(q,90) : q));
    card.ondragstart = e => { moving = i; e.dataTransfer.setData("text/plain", String(i)); };
    card.ondragover = e => { if (moving !== null) { e.preventDefault(); card.classList.add("over"); } };
    card.ondragleave = card.ondragend = () => card.classList.remove("over");
    card.ondrop = e => {
      if (moving === null) return;
      e.preventDefault();
      card.classList.remove("over");
      move(moving,i);
      moving = null;
    };
    return card;
  });
  grid.replaceChildren(...cards);
  grid.scrollTop = scroll;
  update();
}

let current = 0, generation = 0;
async function show(i) {
  const id = ++generation;
  current = i;
  $("prev").disabled = !i;
  $("next").disabled = i === pages.length-1;
  $("number").textContent = (i+1) + " / " + pages.length;
  $("view").textContent = "Cargando…";
  $("preview").showModal();
  try {
    const canvas = await paint(pages[i],2200);
    if (id !== generation) return;
    canvas.style.width = "100%";
    $("view").replaceChildren(canvas);
    $("view").scrollTo(0,0);
  } catch { if (id === generation) $("view").textContent = "Vista previa no disponible."; }
}
$("close").onclick = () => $("preview").close();
$("next").onclick = () => show(current+1);
$("prev").onclick = () => show(current-1);
for (const [id,delta] of [["plus",25],["minus",-25]]) $(id).onclick = () => {
  const c = $("view").querySelector("canvas");
  if (c) c.style.width = Math.min(300,Math.max(25,parseInt(c.style.width)+delta)) + "%";
};

// Copy original page objects so text stays selectable unless image compression is requested.
async function build(list, compact = false) {
  const doc = await PDFDocument.create();
  const copies = new Map();
  if (!compact) {
    for (const src of sources(list)) {
      const items = list.filter(p => p.src === src);
      const copied = await doc.copyPages(src.doc,items.map(p => p.index));
      items.forEach((p,i) => copies.set(p,copied[i]));
    }
  }
  for (const p of list) {
    if (compact) {
      const canvas = await paint(p,1350);
      const blob = await new Promise(resolve => canvas.toBlob(resolve,"image/jpeg",.68));
      const img = await doc.embedJpg(await blob.arrayBuffer());
      const original = p.src.doc.getPage(p.index);
      const {width,height} = original.getCropBox();
      const rotated = (original.getRotation().angle+p.angle)%180;
      const page = doc.addPage(rotated ? [height,width] : [width,height]);
      page.drawImage(img,page.getSize());
    } else {
      const copy = copies.get(p);
      copy.setRotation(degrees((copy.getRotation().angle+p.angle)%360));
      doc.addPage(copy);
    }
  }
  return doc.save();
}

async function output() {
  const list = selected.size ? pages.filter(p => selected.has(p)) : pages;
  const name = clean($("name").value.replace(/\.(zip|pdf)$/i,""));
  const mode = $("format").value;
  if (mode === "merge" || mode === "compact") {
    const bytes = await build(list,mode === "compact");
    download(new Blob([bytes],{type:"application/pdf"}),name+".pdf");
  } else {
    const zip = new JSZip();
    if (mode === "group") {
      const groups = new Map();
      for (const p of list) {
        const key = group(p.src.file.name);
        if (!groups.has(key)) groups.set(key,[]);
        groups.get(key).push(p);
      }
      for (const [key,items] of groups) zip.file(key+".pdf",await build(items));
    } else {
      for (const [i,p] of list.entries()) {
        note("Exportando página " + (i+1) + " de " + list.length);
        const base = name + "_" + String(i+1).padStart(4,"0");
        if (mode === "png") {
          const canvas = await paint(p,2200);
          const png = await new Promise(resolve => canvas.toBlob(resolve));
          if (!png) throw Error("No se pudo crear la imagen.");
          zip.file(base+".png",png);
        } else zip.file(base+".pdf",await build([p]));
      }
    }
    download(await zip.generateAsync({type:"blob"}),name+".zip");
  }
  note("Descarga preparada.");
}

async function save() {
  const zip = new JSZip(), files = sources(pages);
  const project = {
    version:1, name:$("name").value,
    files:files.map(({file}) => ({name:file.name,date:file.lastModified})),
    pages:pages.map(p => ({file:files.indexOf(p.src),index:p.index,angle:p.angle}))
  };
  files.forEach(({file},i) => zip.file("files/"+i,file));
  zip.file("project.json",JSON.stringify(project));
  download(await zip.generateAsync({type:"blob"}),clean(project.name)+".merge.zip");
  note("Proyecto guardado con los originales. Ábrelo desde MergeMasterPDF web.");
}

async function restore(file) {
  const zip = await JSZip.loadAsync(file);
  const invalid = Error("Elige un proyecto .merge.zip de MergeMasterPDF web.");
  if (!zip.file("project.json")) throw invalid;
  const data = JSON.parse(await zip.file("project.json").async("string"));
  if (data.version !== 1 || !Array.isArray(data.pages) || !data.pages.length || !Array.isArray(data.files)) throw invalid;
  const files = [];
  for (const [i,f] of data.files.entries()) {
    if (!/\.(pdf|png|jpe?g)$/i.test(f.name) || !zip.file("files/"+i)) throw invalid;
    const blob = await zip.file("files/"+i).async("blob");
    files.push(await load(new File([blob],f.name,{lastModified:f.date})));
  }
  const restored = data.pages.map(({file,index,angle}) => {
    const src = files[file];
    if (!Number.isInteger(file) || !src || !Number.isInteger(index) || index < 0 ||
        index >= src.doc.getPageCount() || ![0,90,180,270].includes(angle)) throw invalid;
    return {src,index,angle};
  });
  $("name").value = data.name;
  change(restored);
}

$("format").onchange = update;
$("save").onclick = () => run(save);
$("download").onclick = () => run(output);
$("clear").onclick = () => {
  if (!confirm("¿Cerrar todos los documentos? Se perderán los cambios sin guardar.")) return;
  undoStack = [];
  pages = [];
  selected.clear();
  $("name").value = "Documento";
  $("format").value = "merge";
  render();
};
$("undo").onclick = () => { pages = undoStack.pop(); selected.clear(); render(); };
$("all").onclick = () => {
  if (selected.size === pages.length) selected.clear();
  else pages.forEach(p => selected.add(p));
  render();
};
$("select").onclick = () => {
  const next = new Set();
  for (const part of $("range").value.split(",")) {
    const match = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    const start = Number(match?.[1]), end = Number(match?.[2] ?? start);
    if (!start || start > end || end > pages.length) return note("Revisa el rango de páginas. Ejemplo: 1, 3-5");
    for (let i=start; i<=end; i++) next.add(pages[i-1]);
  }
  selected.clear();
  next.forEach(p => selected.add(p));
  render();
};
$("remove").onclick = () => {
  if (selected.size === pages.length) return note("Conserva al menos una página o usa Vaciar.");
  change(pages.filter(p => !selected.has(p)));
};
for (const [id,delta] of [["left",-90],["right",90]]) $(id).onclick = () =>
  change(pages.map(p => selected.has(p) ? turn(p,delta) : p));
$("sort").onchange = e => {
  const field = e.target.value;
  if (!field) return;
  const key = f => ({name:f.name,size:f.size,date:f.lastModified,type:f.name.split(".").pop()})[field];
  const collator = new Intl.Collator("es",{numeric:true,sensitivity:"base"});
  change([...pages].sort((a,b) => collator.compare(key(a.src.file),key(b.src.file))));
  e.target.value = "";
};

document.querySelectorAll("[data-input]").forEach(b => b.onclick = () => $(b.dataset.input).click());
for (const id of ["files","folder","restore"]) $(id).onchange = e => {
  let files = [...e.target.files];
  e.target.value = "";
  if (id === "folder") files = files.filter(f => /\.(pdf|jpe?g|png)$/i.test(f.name))
    .sort((a,b) => a.name.localeCompare(b.name,"es",{numeric:true}));
  if (!files.length) return note("No se encontraron documentos compatibles.");
  run(() => id === "restore" ? restore(files[0]) : add(files));
};
document.ondragend = () => moving = null;
document.ondragover = e => {
  if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); $("drop").classList.add("over"); }
};
document.ondragleave = e => { if (!e.relatedTarget) $("drop").classList.remove("over"); };
document.ondrop = e => {
  e.preventDefault();
  $("drop").classList.remove("over");
  if (e.dataTransfer.files.length) {
    const files = [...e.dataTransfer.files];
    run(() => add(files));
  }
};
$("theme").onclick = () => {
  $("theme").textContent = document.body.classList.toggle("light") ? "☾" : "☀";
};
