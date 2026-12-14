const $ = id => document.getElementById(id);
const inputs = [$("text0"),$("text1")];
const kinds = {todos:"Todos",cambio:"Cambios",agregado:"Agregados",eliminado:"Eliminados",tipo:"Tipos"};
let worker, results=[], visible=[], filter="todos", shown=0;
const notice = msg => $("status").textContent=msg;
function stop() {
  worker?.terminate();
  worker=null;
  $("cancel").hidden=true;
  $("compare").disabled=false;
}
function reset() {
  stop();
  notice("");
  results=visible=[];
  $("results").hidden=true;
  $("rows").replaceChildren();
}
const version=[0,0];
function setInput(i,text,name) {
  version[i]++;
  inputs[i].value=text;
  $("name"+i).textContent=name;
  reset();
}
async function load(i,files) {
  if (files.length!==1) return notice("Elige un archivo por panel.");
  const id=++version[i];
  reset();
  try {
    const file=files[0];
    const text=new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());
    if (id===version[i]) setInput(i,text,file.name);
  } catch { notice("No se pudo leer el archivo. Usa texto UTF-8."); }
}
inputs.forEach((input,i)=>{
  const file=$("file"+i), panel=input.closest(".panel");
  $("load"+i).onclick=()=>file.click();
  file.onchange=()=>{ if (file.files.length) load(i,[...file.files]); file.value=""; };
  input.oninput=()=>{ version[i]++; $("name"+i).textContent=""; reset(); };
  panel.ondragover=e=>{ e.preventDefault(); panel.classList.add("over"); };
  panel.ondragleave=()=>panel.classList.remove("over");
  panel.ondrop=e=>{
    e.preventDefault();
    panel.classList.remove("over");
    load(i,[...e.dataTransfer.files]);
  };
});
document.ondragover=document.ondrop=e=>e.preventDefault();
$("swap").onclick=()=>{
  const a=inputs[0].value, name=$("name0").textContent;
  setInput(0,inputs[1].value,$("name1").textContent);
  setInput(1,a,name);
};
function replace() { return !inputs.some(el=>el.value) || confirm("¿Reemplazar el contenido de ambos paneles?"); }
$("clear").onclick=()=>{ if (replace()) inputs.forEach((_,i)=>setInput(i,"","")); };
$("demo").onclick=()=>{
  if (!replace()) return;
  setInput(0,'<pedido id="42">\n  <total>120</total>\n  <envio>Local</envio>\n</pedido>',"pedido-original.xml");
  setInput(1,'<pedido id="42">\n  <total>140</total>\n  <envio>Local</envio>\n  <moneda>MXN</moneda>\n</pedido>',"pedido-nuevo.xml");
  compare();
};
$("theme").onclick=()=>{ $("theme").textContent=document.body.classList.toggle("light")?"☾":"☀"; };
$("cancel").onclick=()=>{ stop(); notice("Comparación cancelada."); };

const qualified = node => (node.namespaceURI ? "{"+node.namespaceURI+"}" : "") + node.localName;
function normalize(el) {
  const attrs=[...el.attributes].filter(a=>a.namespaceURI!=="http://www.w3.org/2000/xmlns/");
  const contenido=[];
  let text="";
  function flush() {
    if (text.trim()) contenido.push(text.trim());
    text="";
  }
  for (const child of el.childNodes) {
    if (child.nodeType===1) { flush(); contenido.push(normalize(child)); }
    if (child.nodeType===3 || child.nodeType===4) text+=child.nodeValue;
  }
  flush();
  return {nombre:qualified(el),atributos:Object.fromEntries(attrs.map(a=>[qualified(a),a.value])),contenido};
}
function parseXML(text,i) {
  const prefix=(i?"B":"A")+" · ";
  if (/<!DOCTYPE/i.test(text)) throw Error(prefix+"No se admiten declaraciones DOCTYPE.");
  const doc=new DOMParser().parseFromString(text,"application/xml");
  const error=[...doc.getElementsByTagNameNS("*","parsererror")].find(node=>
    node.namespaceURI==="http://www.w3.org/1999/xhtml" || node.namespaceURI==="http://www.mozilla.org/newlayout/xml/parsererror.xml");
  if (error) throw Error(prefix+error.textContent);
  return normalize(doc.documentElement);
}
function compare() {
  reset();
  const values=inputs.map(input=>input.value.trim());
  if (values.some(v=>!v)) return notice("Agrega un documento en cada panel.");
  const xml=values[0].startsWith("<");
  if (xml!==values[1].startsWith("<")) return notice("Compara dos XML o dos JSON.");
  notice("Comparando…");
  function fail(message) { stop(); notice(message); }
  try {
    const parsed=xml ? values.map(parseXML) : values;
    worker=new Worker("./diff/engine.js");
    $("cancel").hidden=false;
    $("compare").disabled=true;
    worker.onerror=()=>fail("No se pudo iniciar la comparación.");
    worker.onmessage=({data})=>{
      stop();
      if (data.error) return notice(data.error);
      results=data.rows;
      $("results").hidden=!results.length;
      notice((xml?"XML":"JSON")+" · "+(results.length ? "Diferencias encontradas: "+results.length : "Sin diferencias de estructura ni valores."));
      $("search").value="";
      filter="todos";
      renderFilters();
      apply();
      $("status").scrollIntoView({block:"nearest"});
    };
    worker.postMessage({values:parsed,xml});
  } catch(e) { fail(e.message); }
}
$("compare").onclick=compare;

function element(tag,text,cls="") {
  const el=document.createElement(tag);
  el.className=cls;
  el.textContent=text;
  return el;
}
function renderFilters() {
  $("filters").replaceChildren(...Object.entries(kinds).map(([key,label])=>{
    const n=key==="todos"?results.length:results.filter(r=>r.type===key).length;
    const button=element("button",label+" · "+n,key);
    button.setAttribute("aria-pressed",String(filter===key));
    button.onclick=()=>{ filter=key; renderFilters(); apply(); };
    return button;
  }));
}
function apply() {
  const q=$("search").value.trim().toLowerCase();
  visible=results.filter(r=>(filter==="todos" || filter===r.type) &&
    (!q || [r.path,r.before,r.after].some(v=>v.toLowerCase().includes(q))));
  $("rows").replaceChildren();
  shown=0;
  more();
}
function more() {
  for (const r of visible.slice(shown,shown+50)) {
    const article=element("article","",r.type);
    const title=element("div","","row"), values=element("div","","values");
    title.append(element("strong",({cambio:"Cambio",agregado:"Agregado",eliminado:"Eliminado",tipo:"Cambio de tipo"})[r.type]),element("code",r.path));
    for (const [label,value] of [["Antes",r.before],["Después",r.after]]) {
      const box=element("div","");
      box.append(element("small",label),element("pre",value || "—"));
      values.append(box);
    }
    article.append(title,values);
    $("rows").append(article);
    shown++;
  }
  $("more").hidden=shown>=visible.length;
  $("summary").textContent="Mostrando "+shown+" de "+visible.length+" · Se exportan los resultados filtrados.";
  $("export").disabled=!visible.length;
}
$("more").onclick=more;
$("search").oninput=apply;
$("export").onclick=()=>{
  const format=$("format").value;
  let data=JSON.stringify(visible,null,2);
  if (format==="TXT") data=visible.map(r=>[r.type+" · "+r.path,"Antes: "+r.before,"Después: "+r.after].join("\n")).join("\n\n");
  if (format==="CSV") {
    const quote=v=>'"'+v.replaceAll('"','""')+'"';
    data="\ufeffTipo,Ruta,Antes,Después\r\n"+visible.map(r=>[r.type,r.path,r.before,r.after].map(quote).join(",")).join("\r\n");
  }
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([data],{type:"text/plain;charset=utf-8"}));
  a.download="diferencias."+format.toLowerCase();
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
};
