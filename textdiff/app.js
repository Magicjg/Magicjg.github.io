const $ = id => document.getElementById(id);
const inputs = [$("text0"),$("text1")];
const kinds = {todos:"Todos",cambio:"Cambios",agregado:"Agregados",eliminado:"Eliminados"};
let worker, results=[], visible=[], filter="todos", shown=0;
const notice = msg => $("status").textContent=msg;
function stop() {
  pending.clear();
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
    if (id===version[i]) {
      if (text.includes("\0")) return notice("Elige un archivo de texto UTF-8.");
      setInput(i,text,file.name);
    }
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
  setInput(0,'const precio = 950;\nconst envio = 50;\nconst total = precio + envio;\nconsole.log(total);',"antes.js");
  setInput(1,'const precio = 820;\nconst envio = 50;\nconst descuento = 20;\nconst total = precio + envio - descuento;\nconsole.log(total);',"después.js");
  compare();
};
$("theme").onclick=()=>{ $("theme").textContent=document.body.classList.toggle("light")?"☾":"☀"; };
$("cancel").onclick=()=>{ stop(); notice("Comparación cancelada."); };

let batchId=0;
const pending=new Map();
const options=["spaces","lower","empty"];
for (const id of options) $(id).onchange=reset;
function compare() {
  reset();
  const values=inputs.map(input=>input.value);
  if (values.every(v=>v==="")) return notice("Agrega texto en al menos un panel.");
  notice("Comparando…");
  worker=new Worker("./textdiff/engine.js");
  $("cancel").hidden=false;
  $("compare").disabled=true;
  worker.onerror=()=>{stop();notice("No se pudo completar la comparación.");};
  worker.onmessage=({data})=>{
    if (data.error) {stop();notice(data.error);return;}
    if (data.highlights) {
      const boxes=pending.get(data.id);
      pending.delete(data.id);
      if (boxes) data.highlights.forEach((parts,i)=>{
        if (!parts) return;
        for (const [side,pre] of boxes[i].entries()) {
          const nodes=[];
          for (const part of parts) {
            if (side ? part.removed : part.added) continue;
            nodes.push(part.added||part.removed ? element("mark",part.value) : document.createTextNode(part.value));
          }
          if (nodes.length) pre.replaceChildren(...nodes);
        }
      });
      return;
    }
    $("cancel").hidden=true;
    $("compare").disabled=false;
    results=data.rows;
    if (!results.length) {
      stop();
      notice(options.some(id=>$(id).checked)?"Sin diferencias con las opciones seleccionadas.":"Los textos coinciden.");
    } else {
      notice("Líneas con diferencias · "+results.length);
      $("results").hidden=false;
      $("search").value="";
      filter="todos";
      renderFilters();
      apply();
    }
    $("status").scrollIntoView({block:"start"});
  };
  worker.postMessage({values,options:Object.fromEntries(options.map(id=>[id,$(id).checked]))});
}
$("compare").onclick=compare;
for (const input of inputs) input.onkeydown=e=>{
  if ((e.ctrlKey||e.metaKey) && e.key==="Enter") { e.preventDefault();compare(); }
};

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
    button.onclick=()=>{ filter=key;renderFilters();apply(); };
    return button;
  }));
}
function apply() {
  const q=$("search").value.trim().toLowerCase();
  visible=results.filter(r=>(filter==="todos" || filter===r.type) &&
    (!q || [r.a,r.b,r.before,r.after].some(v=>v!==null && String(v).toLowerCase().includes(q))));
  $("rows").replaceChildren();
  pending.clear();
  shown=0;
  more();
}
function more() {
  const batch=visible.slice(shown,shown+60),boxes=[];
  for (const r of batch) {
    const article=element("article","",r.type);
    article.append(element("strong",({cambio:"Cambio",agregado:"Agregado",eliminado:"Eliminado"})[r.type]));
    const values=element("div","","values"),pair=[];
    for (const [label,num,value] of [["Antes",r.a,r.before],["Después",r.b,r.after]]) {
      const box=element("div","");
      const pre=element("pre",value===null?"—":value===""?"↵":value);
      pair.push(pre);
      box.append(element("small",label+(num===null?"":" · Línea "+num)),pre);
      values.append(box);
    }
    boxes.push(pair);
    article.append(values);
    $("rows").append(article);
    shown++;
  }
  if (batch.length && worker) {
    pending.set(++batchId,boxes);
    worker.postMessage({batch,id:batchId});
  }
  $("more").hidden=shown>=visible.length;
  $("summary").textContent="Mostrando "+shown+" de "+visible.length+" · Se exportan todas las diferencias filtradas.";
  $("export").disabled=!visible.length;
}
$("more").onclick=more;
$("search").oninput=apply;
$("export").onclick=()=>{
  const format=$("format").value;
  let data=JSON.stringify(visible,null,2);
  if (format==="TXT") data=visible.map(r=>[
    r.type,"A "+(r.a??"—")+" | "+(r.before??""),"B "+(r.b??"—")+" | "+(r.after??"")
  ].join("\n")).join("\n\n");
  if (format==="CSV") {
    const quote=v=>{
      let value=String(v??"");
      if (/^\s*[=+@\-\t\r\n]/.test(value)) value="'"+value;
      return '"'+value.replaceAll('"','""')+'"';
    };
    data="\ufeffTipo,Línea A,Línea B,Antes,Después\r\n"+visible.map(r=>[r.type,r.a,r.b,r.before,r.after].map(quote).join(",")).join("\r\n");
  }
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([data],{type:"text/plain;charset=utf-8"}));
  a.download="TextDiffStudio."+format.toLowerCase();
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
};
