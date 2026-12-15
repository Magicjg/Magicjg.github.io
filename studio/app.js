const $ = id => document.getElementById(id);
const key = "aj.codestudio.v1";
const example = [`<main>
  <p>MI PRIMER PROYECTO</p>
  <h1>¡Hola, mundo!</h1>
  <button id="color">Cambiar color ↗</button>
</main>`,
`body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: #102451;
  color: white;
  font-family: system-ui;
  text-align: center;
}
p { letter-spacing: .2em; font-size: .8rem; }
h1 { font-size: clamp(2rem, 9vw, 4rem); margin: 15px 0 28px; }
button {
  border: none;
  border-radius: 24px;
  padding: 14px 24px;
  font-weight: bold;
  background: #9ffce5;
  color: #102451;
  cursor: pointer;
}`,
`const colors = ["#563195", "#0b6157", "#102451"];
let index = 0;
document.querySelector("#color").onclick = () => {
  const color = colors[index++ % colors.length];
  document.body.style.background = color;
  console.log("Nuevo color", color);
};`];

const modes = ["htmlmixed","css","javascript"];
const labels = ["HTML · body","style.css","script.js"];
const tabs = [...$("tabs").children];
let docs, timer, frame, lines = 0;
const editor = CodeMirror($("editorHost"),{
  lineNumbers:true, lineWrapping:true, tabSize:2, indentUnit:2,
  matchBrackets:true, autoCloseBrackets:true, theme:"material-darker",
  extraKeys:{"Ctrl-Enter":run,"Cmd-Enter":run,"Ctrl-S":download,"Cmd-S":download}
});
function switchTab(i) {
  editor.swapDoc(docs[i]);
  tabs.forEach((tab,n) => tab.setAttribute("aria-pressed",n===i));
  $("context").textContent = labels[i];
  editor.getInputField().setAttribute("aria-label","Código "+tabs[i].textContent);
}
tabs.forEach((tab,i) => tab.onclick = () => { switchTab(i); editor.focus(); });
const sources = () => docs.map(doc => doc.getValue());
function save() {
  try {
    localStorage.setItem(key,JSON.stringify(sources()));
    $("saved").textContent = "Guardado local";
  } catch { $("saved").textContent = "Sin guardar · descarga el ZIP"; }
}
function load(values) {
  docs = modes.map((mode,i) => new CodeMirror.Doc(values[i],mode));
  switchTab(0);
  run();
}
function replace(values) {
  if (sources().some(Boolean) && !confirm("Se reemplazará el borrador actual. ¿Continuar?")) return;
  load(values);
  save();
}
$("blank").onclick = () => replace(["","",""]);
$("example").onclick = () => replace(example);
$("theme").onclick = () => {
  const light = document.body.classList.toggle("light");
  $("theme").textContent = light ? "☾" : "☀";
  editor.setOption("theme",light ? "default" : "material-darker");
};

// This function runs inside the sandbox. Only plain text crosses into the editor.
function capture() {
  let remaining = 100;
  function send(kind,args) {
    if (remaining--<=0) return;
    const text = args.map(value => {
      try { return typeof value==="object" && !(value instanceof Error) ? JSON.stringify(value) : String(value); }
      catch { return "[objeto]"; }
    }).join(" ").slice(0,1500);
    parent.postMessage({kind,text},"*");
  }
  for (const kind of ["log","info","warn","error"]) console[kind] = (...args) => send(kind,args);
  addEventListener("error",event => send("error",[event.message || "Error al cargar un recurso."]));
  addEventListener("unhandledrejection",event => send("error",[event.reason]));
}
window.addEventListener("message",event => {
  if (!frame || event.source!==frame.contentWindow || event.origin!=="null" || lines>=100) return;
  const {kind,text} = event.data || {};
  if (!["log","info","warn","error"].includes(kind) || typeof text!=="string") return;
  $("log").append(document.createTextNode(kind+" · "+text.slice(0,1500)+"\n"));
  $("count").textContent = ++lines;
  if (kind==="error") $("console").open = true;
  $("log").scrollTop = $("log").scrollHeight;
});

function page(preview) {
  const [html,css,js] = sources();
  const head = preview ? `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'; form-action 'none'">
<script>(${capture.toString()})();</script>
<style>${css.replace(/<\/style/gi,"<\\/style")}</style>` : '<link rel="stylesheet" href="./style.css">';
  const script = preview ? "<script>"+js.replace(/<\/script/gi,"<\\/script")+"\n</script>" : '<script src="./script.js"></script>';
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mi proyecto</title>
${head}
</head>
<body>
${html}
${script}
</body>
</html>`;
}

function run() {
  clearTimeout(timer);
  $("log").replaceChildren();
  $("count").textContent = lines = 0;
  frame = document.createElement("iframe");
  frame.title = "Resultado del código";
  frame.sandbox = "allow-scripts";
  frame.referrerPolicy = "no-referrer";
  frame.srcdoc = page(true);
  $("screen").replaceChildren(frame);
}
$("run").onclick = run;
$("live").onchange = () => { clearTimeout(timer); if ($("live").checked) run(); };
editor.on("changes",() => {
  save();
  clearTimeout(timer);
  if ($("live").checked) timer = setTimeout(run,450);
});

async function download() {
  const zip = new JSZip();
  const [,css,js] = sources();
  zip.file("index.html",page(false));
  zip.file("style.css",css);
  zip.file("script.js",js);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(await zip.generateAsync({type:"blob",compression:"DEFLATE"}));
  a.download = "CodeStudio.zip";
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
$("download").onclick = download;
let initial = example;
try {
  const saved = JSON.parse(localStorage.getItem(key));
  if (Array.isArray(saved) && saved.length===3 && saved.every(s=>typeof s==="string")) {
    initial = saved;
    $("saved").textContent = "Borrador recuperado";
  }
} catch {}
load(initial);
