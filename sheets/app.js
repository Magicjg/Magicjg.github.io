"use strict";
const $=id=>document.getElementById(id);
const note=text=>$("status").textContent=text;
const el=(tag,text)=>{const n=document.createElement(tag); n.textContent=text; return n;};
const clean=name=>name.replace(/[\\/:*?"<>|\x00-\x1f]/g,"_").trim().replace(/[. ]+$/,"") || "Tabla";
const stem=file=>file.replace(/\.[^.]+$/,"");
const group=file=>stem(file).replace(/(?:[\s_-]+(?:(?:parte?|sheet)[\s_-]*)?\d+|\s*\(\d+\)|[\s_-]+(?:copia|copy))$/i,"").trim() || stem(file);
let sheets=[], parts=[], columns=[], excluded=new Set(), keys=new Set(), busy=false;

function unique(name,seen) {
  let candidate=name,i=2;
  while(seen.has(candidate.toLowerCase())) candidate=name+"_"+i++;
  seen.add(candidate.toLowerCase());
  return candidate;
}
function names(header,width) {
  const seen=new Set();
  return Array.from({length:width},(_,i)=>{
    let name=String(header[i]??"").trim();
    if ($("normalize").checked) name=name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"_").replace(/^_|_$/g,"");
    return unique(name || "columna_"+(i+1),seen);
  });
}
function run(data,done) {
  if (busy) return;
  busy=true;
  $("drop").inert=true;
  note(data.files?"Leyendo archivos…":"Preparando descarga…");
  const worker=new Worker("./sheets/worker.js?v=rc1");
  const finish=()=>{worker.terminate();busy=false;$("drop").inert=false;};
  worker.onerror=()=>{finish();note("No se pudo procesar el archivo. Prueba con menos filas.");};
  worker.onmessage=({data})=>{
    finish();
    if (data.error) return note(data.error);
    note("");
    done(data);
  };
  try { worker.postMessage(data); }
  catch { finish(); note("El navegador no pudo procesar el lote. Prueba con menos filas."); }
}
function add(files) {
  const supported=files.filter(f=>/\.(csv|xlsx)$/i.test(f.name) && !f.name.startsWith("~$"));
  if (!supported.length) return note("Elige archivos CSV o XLSX.");
  run({files:supported},({sheets:items,errors})=>{
    for (const {file,sheet,matrix} of items) {
      const width=matrix.reduce((n,row)=>Math.max(n,row.length),0);
      const [header,...rows]=matrix;
      sheets.push({file,sheet,header,width,rows,active:true});
    }
    renderSources();
    if (errors.length) note(errors.join("\n"));
  });
}
function checkbox(text,checked,callback) {
  const label=el("label",text),input=document.createElement("input");
  input.type="checkbox";input.checked=checked;
  input.onchange=()=>callback(input.checked);
  label.prepend(input);
  return label;
}
function row() { const div=document.createElement("div");div.className="row";return div; }
function renderSources() {
  $("welcome").hidden=!!sheets.length;
  $("editor").hidden=!sheets.length;
  $("sources").replaceChildren(...sheets.map((s,i)=>{
    const div=row();
    div.append(checkbox(s.file+" · "+s.sheet+" · "+s.rows.length+" filas",s.active,v=>{s.active=v;refresh();}));
    for (const [text,title,delta] of [["↑","Subir",-1],["↓","Bajar",1],["×","Quitar",0]]) {
      const b=el("button",text);
      b.setAttribute("aria-label",title+" "+s.file+" "+s.sheet);
      b.disabled=!sheets[i+delta];
      b.onclick=()=>{
        if (delta) [sheets[i],sheets[i+delta]]=[sheets[i+delta],sheets[i]];
        else sheets.splice(i,1);
        renderSources();
      };
      div.append(b);
    }
    return div;
  }));
  refresh();
}
function renderColumns() {
  $("columns").replaceChildren(...columns.map(name=>{
    const div=row();
    div.append(checkbox(name,!excluded.has(name),v=>{
      if (v) excluded.delete(name);
      else {excluded.add(name);keys.delete(name);}
      refresh();
    }));
    if ($("dedup").checked && !excluded.has(name))
      div.append(checkbox("Clave",keys.has(name),v=>{v?keys.add(name):keys.delete(name);refresh();}));
    return div;
  }));
}

function prepare(name,tables,used) {
  const headers=columns.filter(h=>!excluded.has(h) && ($("common").checked ? tables.every(s=>s.index.has(h)) : tables.some(s=>s.index.has(h))));
  if (!headers.length) throw Error("Selecciona columnas disponibles en "+name+" o desactiva las columnas comunes.");
  const marked=columns.filter(h=>keys.has(h));
  const indices=marked.map(h=>headers.indexOf(h));
  if ($("dedup").checked && marked.some(h=>tables.some(t=>!t.index.has(h)) || !headers.includes(h)))
    throw Error("Elige claves presentes en todas las hojas seleccionadas.");
  const rows=[],seen=new Set();
  let removed=0;
  for (const table of tables) {
    const positions=headers.map(h=>table.index.get(h));
    for (const source of table.rows) {
      const values=positions.map(i=>source[i]??"");
      if ($("dedup").checked) {
        const id=JSON.stringify((indices.length?indices.map(i=>values[i]):values).map(String));
        if (seen.has(id)) {removed++;continue;}
        seen.add(id);
      }
      if ($("origin").checked) values.push(table.file,table.sheet);
      rows.push(values);
    }
  }
  if ($("origin").checked) {
    const taken=new Set(headers.map(h=>h.toLowerCase()));
    headers.push(unique("__archivo_origen",taken),unique("__hoja_origen",taken));
  }
  return {name:unique(clean(name),used),headers,rows,removed};
}
function refresh() {
  note("");
  parts=[];
  $("preview").hidden=true;
  document.querySelector("tbody").replaceChildren();
  document.querySelector("thead").replaceChildren();
  const active=sheets.filter(s=>s.active);
  const mode=$("mode").value;
  $("common").disabled=mode==="split";
  $("blocks").hidden=mode!=="split" || !active.some(s=>/\.csv$/i.test(s.file));
  $("help").textContent=({
    merge:"Las columnas se alinean por nombre. Las celdas sin datos quedan vacías.",
    group:"Ventas_1 y Ventas_2 forman una tabla. Cada grupo se exporta por separado.",
    split:"Cada hoja de Excel se exporta por separado. Los CSV se dividen después de eliminar duplicados."
  })[mode];
  for (const s of active) s.index=new Map(names(s.header,s.width).map((h,i)=>[h,i]));
  columns=[...new Set(active.flatMap(s=>[...s.index.keys()]))];
  renderColumns();
  if (!sheets.length) { excluded.clear(); keys.clear(); }
  if (!active.length) return note(sheets.length?"Selecciona al menos una hoja.":"");
  try {
    const used=new Set(),groups=new Map();
    for (const s of active) {
      const key=mode==="merge"?"Consolidado":mode==="group"?group(s.file):s;
      if (!groups.has(key)) groups.set(key,[]);
      groups.get(key).push(s);
    }
    let removed=0;
    for (const [key,tables] of groups) {
      const csv=mode==="split" && /\.csv$/i.test(key.file);
      const name=mode==="split"?stem(key.file)+(csv?"":"_"+key.sheet):key;
      const part=prepare(name,tables,used);
      removed+=part.removed;
      if (csv && part.rows.length) {
        const size=Number($("limit").value);
        if (!Number.isSafeInteger(size)||size<1) throw Error("Indica un número entero positivo de filas.");
        for (let i=0;i<part.rows.length;i+=size) {
          parts.push({...part,name:unique(part.name+"_"+String(i/size+1).padStart(3,"0"),used),rows:part.rows.slice(i,i+size)});
        }
      } else parts.push(part);
    }
    const selected=$("part").value;
    $("part").replaceChildren(...parts.map(p=>new Option(p.name,p.name)));
    if (parts.some(p=>p.name===selected)) $("part").value=selected;
    $("preview").hidden=false;
    $("download").textContent=parts.length>1?"Descargar ZIP":"Descargar "+$("format").value;
    $("stats").textContent="Archivos de salida: "+parts.length+" · Filas totales: "+parts.reduce((n,p)=>n+p.rows.length,0)+" · Duplicados eliminados: "+removed;
    preview();
  } catch(e) { parts=[];note(e.message); }
}
function preview() {
  const part=parts[$("part").selectedIndex];
  const tr=(cells,tag)=>{
    const node=document.createElement("tr");
    node.append(...cells.map(v=>el(tag,String(v))));
    return node;
  };
  document.querySelector("thead").replaceChildren(tr(part.headers,"th"));
  document.querySelector("tbody").replaceChildren(...part.rows.slice(0,100).map(r=>tr(r,"td")));
  $("part").hidden=parts.length===1;
  $("sample").textContent="Vista previa · "+Math.min(100,part.rows.length)+" de "+part.rows.length+" filas";
}
$("part").onchange=preview;
$("download").onclick=()=>{
  if (!parts.length) return;
  run({parts,format:$("format").value.toLowerCase()},({blob,ext})=>{
    const a=document.createElement("a");
    a.href=URL.createObjectURL(blob);
    a.download=clean($("name").value.replace(/\.(csv|xlsx|zip)$/i,""))+"."+ext;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    note("Descarga preparada.");
  });
};
for (const id of ["mode","common","origin","normalize","dedup","format","limit"]) $(id).onchange=()=>{
  if (id==="normalize") {excluded.clear();keys.clear();}
  refresh();
};
$("all").onclick=()=>{excluded.clear();refresh();};
$("none").onclick=()=>{excluded=new Set(columns);keys.clear();refresh();};
$("clear").onclick=()=>{
  if (!confirm("¿Vaciar todas las hojas y opciones?")) return;
  sheets=[];excluded.clear();keys.clear();
  for (const id of ["dedup","common","normalize","origin"]) $(id).checked=id==="origin";
  $("mode").value="merge";$("name").value="Consolidado";$("limit").value="1000";$("format").value="XLSX";
  document.querySelector("details").open=false;
  renderSources();
};
$("theme").onclick=()=>{ $("theme").textContent=document.body.classList.toggle("light")?"☾":"☀"; };
document.querySelectorAll("[data-input]").forEach(b=>b.onclick=()=>$(b.dataset.input).click());
for (const id of ["files","folder"]) $(id).onchange=e=>{
  const input=[...e.target.files];e.target.value="";
  if (id==="folder") input.sort((a,b)=>a.name.localeCompare(b.name,"es",{numeric:true}));
  add(input);
};
$("example").onclick=()=>add([
  new File(["Pedido,Producto,Total\n001,Teclado,920\n002,Mouse,490"],"Ventas_1.csv"),
  new File(["Producto;Total;Pedido\nMouse;490;002\nMonitor;2790;003"],"Ventas_2.csv")
]);
document.ondragover=e=>{e.preventDefault();$("drop").classList.add("over");};
document.ondragleave=e=>{if (!e.relatedTarget) $("drop").classList.remove("over");};
async function collect(entry) {
  if (entry.isFile) return [await new Promise((ok,fail)=>entry.file(ok,fail))];
  const reader=entry.createReader(),list=[];
  while (true) {
    const batch=await new Promise((ok,fail)=>reader.readEntries(ok,fail));
    if (!batch.length) return list;
    for (const child of batch) list.push(...await collect(child));
  }
}
document.ondrop=async e=>{
  e.preventDefault();
  $("drop").classList.remove("over");
  const entries=[...e.dataTransfer.items].map(item=>item.webkitGetAsEntry?.());
  try {
    if (entries.length && entries.every(Boolean)) add((await Promise.all(entries.map(collect))).flat());
    else add([...e.dataTransfer.files]);
  } catch { note("No se pudo leer la carpeta. Usa el selector de archivos."); }
};
