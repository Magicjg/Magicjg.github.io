import {validate} from "./engine.js?v=rc1";
const $ = id => document.getElementById(id);
const picks = [...document.querySelectorAll(".pick")];
let mode = "xml", files = [[],[]], report = [];
const notice = message => $("status").textContent = message;
const extensions = i => mode === "json" ? ".json" : i ? ".xml" : ".xsd";
function render(root = "") {
  report = [];
  notice("");
  $("results").hidden = true;
  for (const type of ["xml","json"]) $(type).setAttribute("aria-pressed",String(mode === type));
  picks[0].lastElementChild.textContent = mode === "xml" ? "Arrastra XSD o un ZIP con esquemas" : "Arrastra archivos JSON Schema";
  picks[1].lastElementChild.textContent = "Arrastra uno o varios " + mode.toUpperCase();
  files.forEach((group,i) => {
    $("file"+i).accept = extensions(i) + (!i && mode === "xml" ? ",.zip" : "");
    $("list"+i).replaceChildren(...group.map((item,j) => {
      const li = document.createElement("li"), button = document.createElement("button");
      button.textContent = "×";
      button.setAttribute("aria-label","Quitar "+item.name);
      button.onclick = () => { group.splice(j,1); render($("root").value); };
      li.append(item.name,button);
      return li;
    }));
  });
  $("root").replaceChildren(new Option("Esquema principal automático",""),...files[0].map(s => new Option(s.name,s.name)));
  $("root").hidden = files[0].length < 2;
  if (files[0].some(f => f.name === root)) $("root").value = root;
  $("validate").disabled = !files.every(g => g.length);
  $("save").disabled = !files.some(g => g.length);
}
async function run(task) {
  if ($("workspace").disabled) return;
  $("workspace").disabled = true;
  try { await task(); }
  catch (e) { notice(e.message); }
  finally { $("workspace").disabled = false; }
}
async function add(input,i) {
  const added = [];
  for (const file of input) {
    if (!i && mode === "xml" && /\.zip$/i.test(file.name)) {
      const zip = await JSZip.loadAsync(file);
      for (const entry of Object.values(zip.files)) {
        if (!entry.dir && /\.xsd$/i.test(entry.name) && !entry.name.startsWith("__MACOSX/"))
          added.push({name:entry.name,text:await entry.async("string")});
      }
    } else if (file.name.toLowerCase().endsWith(extensions(i))) {
      added.push({name:file.name,text:await file.text()});
    } else throw Error("Formato incorrecto para " + file.name + ". Selecciona " + extensions(i));
  }
  if (!added.length) throw Error("No se encontraron archivos compatibles.");
  const combined = [...files[i],...added];
  if (new Set(combined.map(f => f.name)).size !== combined.length) throw Error("Hay nombres repetidos. Quita el archivo anterior antes de reemplazarlo.");
  files[i] = combined;
  render($("root").value);
}
picks.forEach((pick,i) => {
  const input = $("file"+i);
  pick.onclick = () => input.click();
  input.onchange = () => {
    const selected = [...input.files];
    input.value = "";
    run(() => add(selected,i));
  };
  pick.ondragover = e => { e.preventDefault(); pick.classList.add("over"); };
  pick.ondragleave = () => pick.classList.remove("over");
  pick.ondrop = e => {
    e.preventDefault();
    pick.classList.remove("over");
    const selected = [...e.dataTransfer.files];
    run(() => add(selected,i));
  };
});
document.ondragover = document.ondrop = e => e.preventDefault();

function canReplace() {
  return !files.some(g => g.length) || confirm("¿Reemplazar los archivos actuales?");
}
function reset(type) {
  if (!canReplace()) return;
  files = [[],[]];
  mode = type;
  render();
}
$("reset").onclick = () => reset(mode);
for (const type of ["xml","json"]) $(type).onclick = () => { if (type !== mode) reset(type); };
$("root").onchange = () => render($("root").value);
$("theme").onclick = () => { $("theme").textContent = document.body.classList.toggle("light") ? "☾" : "☀"; };

$("demo").onclick = () => {
  if (!canReplace()) return;
  files = mode === "xml" ? [
    [{name:"pedido.xsd",text:'<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"><xs:element name="cantidad" type="xs:positiveInteger"/></xs:schema>'}],
    [{name:"pedido-1.xml",text:"<cantidad>3</cantidad>"},{name:"pedido-2.xml",text:"<cantidad>-1</cantidad>"}]
  ] : [
    [{name:"pedido.schema.json",text:'{"type":"object","properties":{"cantidad":{"type":"integer","minimum":1}},"required":["cantidad"]}'}],
    [{name:"pedido-1.json",text:'{"cantidad":3}'},{name:"pedido-2.json",text:'{"cantidad":"tres"}'}]
  ];
  render();
  $("validate").click();
};

function display() {
  const valid = report.filter(r => !r.errors.length).length;
  notice("Documentos · "+report.length+"   |   Válidos · "+valid+"   |   Con errores · "+(report.length-valid));
  $("results").hidden = false;
  $("rows").replaceChildren(...report.map(r => {
    const row = document.createElement("details"), title = document.createElement("summary");
    const state = document.createElement("b"), content = document.createElement("pre");
    row.open = !!r.errors.length;
    row.classList.toggle("bad",row.open);
    state.textContent = row.open ? "Revisar" : "Válido";
    title.append(r.name,state);
    content.textContent = (r.schema ? "Esquema · "+r.schema+"\n" : "") + r.errors.join("\n");
    row.append(title,content);
    return row;
  }));
}
$("validate").onclick = () => run(async () => {
  report = [];
  $("results").hidden = true;
  for (const doc of files[1]) {
    notice("Validando " + doc.name);
    try { report.push({name:doc.name,...await validate(mode,files[0],$("root").value,doc)}); }
    catch (error) { report.push({name:doc.name,errors:[error.message || "No se pudo validar."]}); }
  }
  display();
  $("status").scrollIntoView({block:"start"});
});
function download(data,name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href),30000);
}
$("report").onclick = () => download(report,"reporte-xsdoc.json");
$("save").onclick = () => download({version:1,mode,files,root:$("root").value},"proyecto.web.xsvproj.json");
$("open").onclick = () => $("project").click();
$("project").onchange = () => run(async () => {
  const file = $("project").files[0];
  $("project").value = "";
  if (!file || !canReplace()) return;
  const data = JSON.parse(await file.text());
  if (data.version !== 1 || !["xml","json"].includes(data.mode) || !Array.isArray(data.files) ||
      data.files.length !== 2 || !data.files.every(group => Array.isArray(group) &&
        group.every(f => typeof f?.name === "string" && typeof f.text === "string")))
    throw Error("Elige un proyecto guardado en XSDocValidator web.");
  mode = data.mode;
  files = data.files;
  render(data.root);
});
render();
