const $ = id => document.getElementById(id);
const message = text => $("status").textContent = text;
let file, unlock = false, worker;

function hidePasswords() {
  $("settings").reset();
  $("password").type = $("confirm").type = "password";
}
function configure(mode) {
  unlock = mode;
  hidePasswords();
  message("");
  $("lock").setAttribute("aria-pressed",!unlock);
  $("unlock").setAttribute("aria-pressed",unlock);
  $("title").textContent = unlock ? "Quita la contraseña de tu PDF" : "Protege tu PDF con contraseña";
  $("hint").textContent = unlock ? "Usa la contraseña actual para guardar una copia sin cifrado." :
    "Arrastra un PDF para crear una copia cifrada con AES de 256 bits.";
  $("repeat").hidden = $("confirm").disabled = unlock;
  $("prompt").textContent = unlock ? "Contraseña actual" : "Nueva contraseña";
  $("submit").textContent = unlock ? "Desbloquear y descargar" : "Proteger y descargar";
  $("help").textContent = unlock ? "La copia podrá abrirse sin contraseña. Guárdala en un lugar seguro." :
    "Usa una frase larga y única. Guarda tu contraseña para poder abrir la copia.";
}
function select(next) {
  if (worker) return;
  file = null;
  hidePasswords();
  message("");
  if (next && (next.size>50000000 || !next.size || (!/\.pdf$/i.test(next.name) && next.type!=="application/pdf"))) {
    message("Elige un PDF de hasta 50 MB que no esté vacío.");
  } else file = next;
  $("settings").hidden = !file;
  $("filename").textContent = file?.name || "";
  $("size").textContent = file ? (file.size<1e6 ? Math.ceil(file.size/1000)+" KB" : (file.size/1e6).toFixed(2)+" MB") : "Hasta 50 MB";
  $("choose").textContent = file ? "Cambiar PDF" : "Elegir PDF";
  if (file) $("password").focus();
}
function finish(text) {
  worker?.terminate();
  worker = null;
  $("lock").disabled = $("unlock").disabled = $("welcome").hidden = false;
  $("settings").hidden = !file;
  $("busy").hidden = true;
  hidePasswords();
  message(text);
}
$("settings").onsubmit = e => {
  e.preventDefault();
  const password = $("password").value;
  if (!file || worker) return;
  if (!unlock && !password.trim()) return message("Escribe una contraseña con algo más que espacios.");
  if (!unlock && password!==$("confirm").value) return message("Las contraseñas no coinciden.");
  if (!unlock && new TextEncoder().encode(password).length>127)
    return message("La contraseña supera los 127 bytes del formato PDF. Usa una frase más corta.");
  message("");
  $("lock").disabled = $("unlock").disabled = $("welcome").hidden = $("settings").hidden = true;
  $("busy").hidden = false;
  const fail = () => finish("No se pudo iniciar el procesamiento local. Recarga la página e inténtalo de nuevo.");
  try {
    worker = new Worker("./shield/worker.js");
    worker.onerror = fail;
    worker.onmessage = ({data}) => {
      if (data.error) return finish(data.error);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([data.result],{type:"application/pdf"}));
      link.download = file.name.replace(/\.pdf$/i,"")+(unlock ? "-sin-clave.pdf" : "-protegido.pdf");
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),60000);
      finish(data.warning ? "Copia creada con advertencias. Revisa el contenido antes de usarla." :
        "Copia creada · "+link.download);
    };
    worker.postMessage({file,password,unlock});
    hidePasswords();
  } catch { fail(); }
};
$("cancel").onclick = () => finish("Operación cancelada.");
$("lock").onclick = () => configure(false);
$("unlock").onclick = () => configure(true);
$("theme").onclick = () => { $("theme").textContent = document.body.classList.toggle("light") ? "☾" : "☀"; };
$("show").onchange = e => { $("password").type = $("confirm").type = e.target.checked ? "text" : "password"; };
$("choose").onclick = () => $("file").click();
$("clear").onclick = () => select(null);
$("file").onchange = e => { if (e.target.files.length) select(e.target.files[0]); e.target.value = ""; };
$("drop").ondragover = e => { e.preventDefault(); $("drop").classList.add("over"); };
$("drop").ondragleave = () => $("drop").classList.remove("over");
$("drop").ondrop = e => {
  e.preventDefault();
  $("drop").classList.remove("over");
  if (e.dataTransfer.files.length===1) select(e.dataTransfer.files[0]);
  else message("Elige un solo PDF por operación.");
};
configure(false);
