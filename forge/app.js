const $ = id => document.getElementById(id);
const message = value => $("status").textContent = value;
const size = n => n<1000 ? n+" B" : n<1e6 ? (n/1000).toFixed(1)+" KB" : (n/1e6).toFixed(2)+" MB";
let unpack = false, busy = false, worker, rejectTask;
const queue = [];
let archive = [];
const total = list => list.reduce((n,item) => n+item.size,0);
const safeName = name => name.trim().replace(/[<>:"/\\|?*\x00-\x1f]/g,"_").replace(/[. ]+$/,"") || "FileForge";

function task(data) {
  return new Promise((resolve,reject) => {
    rejectTask = reject;
    worker ??= new Worker("./forge/worker.js");
    worker.onerror = () => reject(Error("No se pudo procesar el archivo."));
    worker.onmessage = ({data}) => {
      if (data.error) reject(Error(data.error));
      else if (data.progress!==undefined) message("Comprimiendo · "+data.progress+"%");
      else resolve(data);
    };
    worker.postMessage(data);
  });
}
function reset() {
  worker?.terminate();
  worker = null;
  archive = [];
}
async function run(action,cancelable=true) {
  if (busy) return;
  busy = true;
  $("drop").inert = true;
  $("pack").disabled = $("unpack").disabled = true;
  $("cancel").hidden = !cancelable;
  try { await action(); }
  catch (error) { message(error.name==="AbortError" ? "Operación cancelada." : error.message); }
  finally {
    busy = false;
    $("drop").inert = false;
    $("pack").disabled = $("unpack").disabled = false;
    $("cancel").hidden = true;
    rejectTask = null;
    render();
  }
}
$("cancel").onclick = () => {
  reset();
  rejectTask?.(Error("Operación cancelada."));
};

function download(blob,name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href),60000);
}

function render() {
  const entries = unpack ? archive : queue;
  $("pack").setAttribute("aria-pressed",!unpack);
  $("unpack").setAttribute("aria-pressed",unpack);
  $("heading").textContent = unpack ? "Arrastra un ZIP aquí" : "Arrastra tus archivos aquí";
  $("hint").textContent = unpack ? "Explora el contenido y elige qué archivos extraer." : "Reúne archivos y carpetas en un solo ZIP.";
  $("files").accept = unpack ? ".zip,application/zip" : "";
  $("files").multiple = !unpack;
  $("choose").textContent = unpack ? "Elegir ZIP" : queue.length ? "Añadir archivos" : "Elegir archivos";
  $("browse").hidden = unpack || !("webkitdirectory" in $("folder"));
  $("contents").hidden = !entries.length;
  $("options").hidden = unpack;
  $("extract").hidden = !unpack || !window.showDirectoryPicker;
  $("summary").textContent = entries.length+(entries.length===1 ? " archivo" : " archivos")+" · "+size(total(entries));
  $("list").replaceChildren();
  entries.forEach(({path,size:bytes},i) => {
    const row = document.createElement("li");
    const name = document.createElement("span"), weight = document.createElement("small"), button = document.createElement("button");
    name.textContent = path;
    weight.textContent = size(bytes);
    button.textContent = unpack ? "Descargar" : "Quitar";
    button.setAttribute("aria-label",button.textContent+" "+path);
    button.onclick = () => {
      if (!unpack) { queue.splice(i,1); message(""); render(); return; }
      run(async () => {
        message("Extrayendo…");
        const {blob} = await task({action:"extract",path});
        download(blob,safeName(path.split("/").pop()));
        message("Archivo extraído · "+path);
      });
    };
    row.append(name,weight,button);
    $("list").append(row);
  });
}

function add(files) {
  if (!files.length || busy) return;
  if (files.length>2000 || total(files)>2e8) return message("Elige hasta 2,000 archivos y 200 MB.");
  if (unpack) return run(async () => {
    if (files.length!==1) return message("Elige un solo ZIP.");
    message("Leyendo el ZIP…");
    reset();
    archive = (await task({action:"open",file:files[0]})).entries;
    message(archive.length ? files[0].name : "El ZIP está vacío.");
  });
  if (queue.length+files.length>2000 || total(queue)+total(files)>2e8)
    return message("La selección completa supera los 200 MB o los 2,000 archivos.");
  const names = new Set(queue.map(item => item.path.toLowerCase()));
  for (const file of files) {
    const original = (file.webkitRelativePath || file.name).split("/").map(safeName).join("/");
    const dot = original.lastIndexOf(".");
    const end = dot>original.lastIndexOf("/")+1 ? dot : original.length;
    let path = original, i = 1;
    while (names.has(path.toLowerCase())) path = original.slice(0,end)+" ("+(++i)+")"+original.slice(end);
    names.add(path.toLowerCase());
    queue.push({file,path,size:file.size});
  }
  message("");
  render();
}

$("create").onclick = () => run(async () => {
  message("Preparando archivos…");
  const {blob} = await task({action:"pack",entries:queue,level:Number($("level").value)});
  download(blob,safeName($("name").value.replace(/\.zip$/i,""))+".zip");
  message("ZIP creado · "+size(total(queue))+" → "+size(blob.size));
});

$("extract").onclick = () => run(async () => {
  const root = await window.showDirectoryPicker({mode:"readwrite"});
  const folder = "FileForge-"+crypto.randomUUID().slice(0,8);
  const dir = await root.getDirectoryHandle(folder,{create:true});
  let count = 0;
  for (const {path} of archive) {
    message("Extrayendo "+(count+1)+" de "+archive.length+"…");
    const parts = path.split("/"), name = parts.pop();
    let parent = dir;
    for (const part of parts) parent = await parent.getDirectoryHandle(part,{create:true});
    try {
      await parent.getFileHandle(name);
      throw Error("Hay nombres duplicados en la carpeta. Descarga los archivos por separado.");
    } catch (e) { if (e.name!=="NotFoundError") throw e; }
    const {blob} = await task({action:"extract",path});
    const file = await parent.getFileHandle(name,{create:true});
    const stream = await file.createWritable();
    await blob.stream().pipeTo(stream);
    count++;
  }
  message("Archivos extraídos en "+folder);
},false);

$("theme").onclick = () => { $("theme").textContent = document.body.classList.toggle("light") ? "☾" : "☀"; };
for (const id of ["pack","unpack"]) $(id).onclick = () => { unpack = id==="unpack"; message(""); render(); };
$("clear").onclick = () => { if (unpack) reset(); else queue.length=0; message(""); render(); };
$("choose").onclick = () => $("files").click();
$("browse").onclick = () => $("folder").click();
for (const id of ["folder","files"]) $(id).onchange = e => { add([...e.target.files]); e.target.value=""; };
$("drop").ondragover = e => { e.preventDefault(); $("drop").classList.add("over"); };
$("drop").ondragleave = () => $("drop").classList.remove("over");
$("drop").ondrop = e => {
  e.preventDefault();
  $("drop").classList.remove("over");
  if ([...e.dataTransfer.items].some(item => item.webkitGetAsEntry?.()?.isDirectory))
    return message("Para incluir carpetas usa el botón Elegir carpeta.");
  add([...e.dataTransfer.files]);
};
render();
