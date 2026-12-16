import {readXML,toXML,records,lists,asTable} from "./data.js";
const $=id=>document.getElementById(id);
const from=$("from"), to=$("to"), source=$("source"), result=$("result");
const tableFormat=v=>["XLSX","CSV"].includes(v);
const status=msg=>$("status").textContent=msg;
let sheets=[], base="convertido", converted=null, version=0, loading=false;

function workbook(data) {
  return new Promise((resolve,reject)=>{
    const worker=new Worker("./sheets/worker.js?v=rc1");
    worker.onmessage=({data})=>{
      worker.terminate();
      const error=data.error || data.errors?.[0];
      error?reject(Error(error)):resolve(data);
    };
    worker.onerror=()=>{worker.terminate();reject(Error("No se pudo procesar el libro."));};
    worker.postMessage(data);
  });
}

function reset(clearPath=true) {
  version++;
  source.dataset.format=from.value;
  for (const option of to.options) option.disabled=option.value===from.value;
  converted=null;
  result.value="";
  result.hidden=false;
  $("table").hidden=true;
  $("table").replaceChildren();
  $("info").textContent="";
  $("copy").disabled=$("download").disabled=true;
  $("download").textContent="Descargar "+to.value+" ↓";
  $("separator").hidden=from.value!=="CSV" && to.value!=="CSV";
  $("rootField").hidden=to.value!=="XML";
  $("sheets").hidden=from.value!=="XLSX" || !sheets.length;
  source.readOnly=from.value==="XLSX";
  source.placeholder=source.readOnly?"Abre o arrastra un archivo XLSX":"Pega tu "+from.value+" aquí o arrastra un archivo";
  if (clearPath) {
    $("records").hidden=true;
    $("path").replaceChildren();
  }
  status("");
}
function setFormat() {
  if (from.value===to.value) to.value=from.value==="JSON"?"CSV":"JSON";
  if (source.readOnly !== (from.value==="XLSX")) {
    if (source.value && !confirm("Cambiar el origen reemplazará los datos actuales. ¿Continuar?")) {
      from.value=source.readOnly?"XLSX":source.dataset.format;
      return;
    }
    source.value="";
    sheets=[];
    $("filename").textContent="";
  }
  reset();
}
from.onchange=()=>setFormat();
to.onchange=()=>setFormat();
source.oninput=()=>{reset();$("filename").textContent="Texto editable";};
$("delimiter").onchange=()=>reset();
$("root").oninput=()=>reset(false);
$("path").onchange=()=>convert();
$("theme").onclick=()=>{ $("theme").textContent=document.body.classList.toggle("light")?"☾":"☀"; };
function showSheet() {
  const sheet=sheets[$("sheet").selectedIndex];
  source.value=Papa.unparse(sheet.matrix.slice(0,51),{delimiter:"\t"});
  $("filename").textContent=sheet.file+" · "+(sheet.matrix.length-1)+" filas · Vista de hasta 50";
  reset();
}
$("sheet").onchange=showSheet;
function clear() {
  sheets=[];
  source.value="";
  base="convertido";
  $("root").value="datos";
  $("delimiter").value="";
  $("filename").textContent="Se detecta el formato al abrir un archivo.";
  reset();
}
$("clear").onclick=clear;
$("open").onclick=()=>$("file").click();
$("file").onchange=e=>{
  const files=[...e.target.files];
  e.target.value="";
  if (files.length) load(files);
};
async function load(files) {
  if (loading) return;
  if (files.length!==1) return status("Abre un archivo a la vez.");
  const file=files[0], type=file.name.split(".").pop().toUpperCase();
  if (!["JSON","CSV","XML","XLSX"].includes(type)) return status("Elige un archivo JSON, XML, CSV o XLSX.");
  loading=true;
  $("workspace").inert=true;
  status("Leyendo archivo…");
  try {
    const book=type==="XLSX" ? (await workbook({files})).sheets : null;
    let text="";
    if (!book) {
      const bytes=await file.arrayBuffer();
      try { text=new TextDecoder("utf-8",{fatal:true}).decode(bytes); }
      catch {
        if (type!=="CSV") throw Error("Guarda el documento en UTF-8.");
        text=new TextDecoder("windows-1252").decode(bytes);
      }
    }
    clear();
    from.value=type;
    setFormat();
    base=file.name.replace(/\.[^.]+$/,"")+"-convertido";
    if (book) {
      sheets=book;
      $("sheet").replaceChildren(...book.map((s,i)=>new Option(s.sheet,i)));
      showSheet();
    } else {
      source.value=text;
      $("filename").textContent=file.name;
    }
  } catch(e) { status(e.message); }
  finally {loading=false;$("workspace").inert=false;}
}
document.ondragover=e=>{e.preventDefault();$("input").classList.add("over");};
document.ondragleave=e=>{if(!e.relatedTarget) $("input").classList.remove("over");};
document.ondrop=e=>{e.preventDefault();$("input").classList.remove("over");load([...e.dataTransfer.files]);};

function read(delimiter) {
  if (from.value==="XLSX") {
    if (!sheets.length) throw Error("Abre un libro XLSX.");
    return records(sheets[$("sheet").selectedIndex].matrix);
  }
  const text=source.value;
  if (!text.trim()) throw Error("Abre un archivo o pega datos en Origen.");
  if (from.value==="JSON") return JSON.parse(text,(_,value)=>{
    if (typeof value==="number" && (!Number.isFinite(value) || (Number.isInteger(value) && !Number.isSafeInteger(value))))
      throw Error("Hay un número fuera del rango seguro. Escribe los identificadores largos entre comillas.");
    return value;
  });
  if (from.value==="XML") return readXML(text);
  const parsed=Papa.parse(text,{delimiter,skipEmptyLines:true,delimitersToGuess:[",",";","\t","|"]});
  const error=parsed.errors.find(e=>e.code!=="UndetectableDelimiter");
  if (error) throw Error(error.message);
  return records(parsed.data);
}
function preview({headers,rows}) {
  const table=document.createElement("table");
  for (const [i,values] of [headers,...rows.slice(0,50)].entries()) {
    const tr=table.insertRow();
    for (const value of values) {
      const cell=document.createElement(i?"td":"th");
      cell.textContent=value;
      tr.append(cell);
    }
  }
  $("table").replaceChildren(table);
  $("table").hidden=false;
  result.hidden=true;
}
async function convert() {
  reset(false);
  const id=version, format=to.value;
  const delimiter=$("delimiter").value==="tab"?"\t":$("delimiter").value;
  try {
    const data=read(delimiter);
    let text="",info="",blob;
    if (format==="JSON") text=JSON.stringify(data,null,2);
    if (format==="XML") text=toXML(data,$("root").value.trim());
    if (tableFormat(format)) {
      const groups=lists(data);
      const path=$("path").value;
      $("path").replaceChildren(...groups.map(g=>new Option(g.path,g.path)));
      if (groups.some(g=>g.path===path)) $("path").value=path;
      else if (groups.length>2 || !groups[0].rows.length) $("path").selectedIndex=groups.length-1;
      $("records").hidden=groups.length<2;
      const group=groups[$("path").selectedIndex];
      const part=asTable(group.rows);
      info=part.rows.length+" filas · "+part.headers.length+" columnas";
      if (format==="CSV") {
        const safe=v=>typeof v==="string" && /^\s*[=+@\-\t\r\n]/.test(v)?"'"+v:v;
        text=Papa.unparse([part.headers,...part.rows].map(row=>row.map(safe)),{delimiter:delimiter||","});
      } else {
        if ([part.headers,...part.rows].some(row=>row.some(v=>typeof v==="string" && v.length>32767)))
          throw Error("Una celda supera el límite de Excel. Usa CSV.");
        status("Generando Excel…");
        const output=await workbook({parts:[part],format:"xlsx"});
        if (version!==id) return;
        blob=output.blob;
        preview(part);
        info+=" · Vista de hasta 50 filas";
      }
    }
    result.value=text;
    $("info").textContent=info || text.length+" caracteres";
    converted=blob || new Blob([format==="CSV"?"\ufeff":"",text],{type:({JSON:"application/json",XML:"application/xml",CSV:"text/csv"})[format]});
    $("download").disabled=false;
    $("copy").disabled=!!blob;
    status($("records").hidden?"Listo para descargar.":"Se exporta solo la rama elegida en «Filas de». Puedes cambiarla antes de descargar.");
  } catch (e) { if (id===version) status(e.message); }
}
$("convert").onclick=convert;
$("download").onclick=()=>{
  const a=document.createElement("a");
  a.href=URL.createObjectURL(converted);
  a.download=base+"."+to.value.toLowerCase();
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
};
$("copy").onclick=async()=>{
  try {await navigator.clipboard.writeText(result.value);status("Resultado copiado.");}
  catch { result.select();status("Seleccioné el resultado para que lo copies manualmente."); }
};
$("swap").onclick=async()=>{
  if (!converted && source.value) return status("Convierte los datos antes de intercambiar.");
  const previous=from.value, next=to.value, value=result.value;
  if (converted && next==="XLSX") {
    await load([new File([converted],base+".xlsx")]);
    if (from.value!==next) return;
  } else {
    source.value=value;
    sheets=[];
    from.value=next;
    $("filename").textContent=value?"Resultado anterior":"";
  }
  to.value=previous;
  reset();
};
$("demo").onclick=()=>{
  if (source.value && !confirm("¿Reemplazar los datos actuales con el ejemplo?")) return;
  clear();
  from.value="JSON";to.value="CSV";
  source.value=JSON.stringify({pedidos:[{id:"001",cliente:{nombre:"Ana"},total:950},{id:"002",cliente:{nombre:"Luis"},total:480}]},null,2);
  $("filename").textContent="Ejemplo · Pedidos";
  reset();
  convert();
};
reset();
