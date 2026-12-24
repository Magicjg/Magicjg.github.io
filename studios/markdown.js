import {$,download,files} from "./common.js";
const input=$("source"), preview=$("preview");
const demo=["# Bitácora de viaje","","## Tres días en Oaxaca","","Un plan para caminar sin prisa, probar **sabores locales** y hacer fotos.","","> Salir temprano para ver la ciudad despertar.","","| Día | Recorrido |","| --- | --- |","| Viernes | Centro histórico |","| Sábado | Monte Albán |","| Domingo | Mercado de Tlacolula |","","## Antes de salir","","- [x] Reservar hospedaje","- [ ] Cargar la cámara","- [ ] Descargar el mapa"].join("\n");
let dirty=false,timer,worker,filename="Documento";
function append(parent,tag,text) {
  const e=document.createElement(tag);
  if(text!=null)e.textContent=text;
  parent.append(e);
  return e;
}
// Create only known elements. User HTML is always displayed as text.
function render(parent,tokens){
  for(const t of tokens){
    const container=tag=>render(append(parent,tag),t.tokens||[]);
    switch(t.type){
      case "space":case "def":break;
      case "heading":container("h"+t.depth);break;
      case "paragraph":container("p");break;
      case "blockquote":case "strong":case "em":case "del":container(t.type);break;
      case "hr":case "br":append(parent,t.type);break;
      case "code":append(append(parent,"pre"),"code",t.text);break;
      case "codespan":append(parent,"code",t.text);break;
      case "list":{
        const list=append(parent,t.ordered?"ol":"ul");
        if(t.ordered)list.start=t.start;
        for(const item of t.items)render(append(list,"li"),item.tokens);
        break;
      }
      case "checkbox":parent.append(t.checked?"☑ ":"☐ ");break;
      case "table":{
        const table=append(parent,"table");
        const head=append(append(table,"thead"),"tr"),body=append(table,"tbody");
        for(const cell of t.header)render(append(head,"th"),cell.tokens);
        for(const row of t.rows){
          const tr=append(body,"tr");
          for(const cell of row)render(append(tr,"td"),cell.tokens);
        }
        break;
      }
      case "link":{
        if(/^https?:\/\//i.test(t.href)){
          const a=append(parent,"a");
          a.href=t.href;a.target="_blank";a.rel="noopener noreferrer";render(a,t.tokens);
        }else render(parent,t.tokens);
        break;
      }
      case "image":parent.append("[Imagen: "+(t.text||"sin descripción")+"]");break;
      case "html":parent.append(t.raw);break;
      default:if(t.tokens)render(parent,t.tokens);else parent.append(t.text??t.raw);
    }
  }
}
function update(){
  clearTimeout(timer);worker?.terminate();
  $("html").disabled=$("print").disabled=true;
  $("count").textContent=(input.value.match(/\S+/g)||[]).length+" palabras · "+input.value.length+" caracteres";
  $("status").textContent="";
  const fail=()=>{
    clearTimeout(timer);worker?.terminate();
    preview.textContent="No se pudo generar la vista previa. Puedes guardar el texto en Markdown.";
  };
  if(input.value.length>200000){fail();$("status").textContent="La vista previa admite hasta 200 000 caracteres.";return;}
  timer=setTimeout(()=>{
    const job=worker=new Worker("./studios/parser.js",{type:"module"});
    timer=setTimeout(fail,5000);
    job.onerror=fail;
    job.onmessage=({data})=>{
      if(job!==worker)return;
      clearTimeout(timer);job.terminate();
      if(data.error)return fail();
      try{
        const fragment=document.createDocumentFragment();
        render(fragment,data.tokens);
        preview.replaceChildren(fragment);
        $("html").disabled=$("print").disabled=false;
      }catch{fail();}
    };
    job.postMessage(input.value);
  },150);
}
function setText(text,name="Documento"){
  if(dirty&&!confirm("¿Reemplazar el texto sin guardar?"))return;
  filename=name;input.value=text;dirty=false;update();
}
input.oninput=()=>{dirty=true;update();};
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=true;}};
$("new").onclick=()=>{setText("");input.focus();};
$("example").onclick=()=>setText(demo);
files(async file=>{
  try{
    if(file.size>200000||!/[.](md|markdown|txt)$/i.test(file.name))throw Error();
    const text=new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());
    setText(text,file.name.replace(/\.[^.]+$/,""));
  }catch{$("status").textContent="Abre un archivo MD, Markdown o TXT en UTF-8 de hasta 200 kB.";}
});
const tools=[["## ","","Título"],["**","**","negrita"],["*","*","cursiva"],["- ","","tarea"],["[","](https://example.com)","enlace"],["`","`","código"],["\n","","| A | B |\n| --- | --- |\n| 1 | 2 |\n"]];
Array.from($("tools").children).forEach((btn,i)=>btn.onclick=()=>{
  const [left,right,hint]=tools[i];
  const a=input.selectionStart,b=input.selectionEnd;
  const text=input.value.slice(a,b)||hint;
  const prefix=([0,3,6].includes(i)&&a&&input.value[a-1]!=="\n"?"\n":"")+left;
  input.setRangeText(prefix+text+right,a,b,"end");
  input.focus();input.setSelectionRange(a+prefix.length,a+prefix.length+text.length);
  input.oninput();
});
$("md").onclick=()=>{
  download(filename+".md",input.value,"text/markdown;charset=utf-8");
  dirty=false;$("status").textContent="Descarga iniciada. Comprueba el archivo antes de cerrar.";
};
$("html").onclick=()=>{
  const header='<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Documento</title><style>body{max-width:760px;margin:3rem auto;padding:1rem;font:17px/1.65 system-ui;overflow-wrap:anywhere}pre,blockquote{background:#f4f3f9;padding:1em;white-space:pre-wrap}table{border-collapse:collapse}th,td{border:1px solid #ccc;padding:.6em}</style></head><body>';
  download(filename+".html",header+preview.innerHTML+"</body></html>","text/html;charset=utf-8");
};
$("print").onclick=()=>window.print();
setText(demo);
