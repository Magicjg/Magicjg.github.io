import {categories,absoluteZero,convert} from "./units.js";

const $ = id => document.getElementById(id);
const amount = $("amount"), from = $("from"), to = $("to");
let group, timer;
const memory = new Map();
const notes = {
  Almacenamiento:"1 GB = 1000 MB · 1 GiB = 1024 MiB",
  Transferencia:"8 bits = 1 byte · 8 Mbps = 1 MB/s"
};
const format = value => Number(value.toPrecision(12)).toString();

function parse(text) {
  const clean = text.trim().replace(",",".").replace("−","-");
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(clean)) return NaN;
  const value = Number(clean);
  if (value===0 && /[1-9]/.test(clean.split(/e/i)[0])) return NaN;
  return value;
}
function refresh() {
  const value = parse(amount.value);
  const source = from.value, target = to.value;
  const units = categories[group];
  const result = convert(group,value,source,target);
  let error = "";
  if (!Number.isFinite(value)) error = "Escribe un número sin separadores de miles. Puedes usar punto o coma decimal.";
  else if (group==="Temperatura" && value<absoluteZero[source])
    error = "El cero absoluto es "+absoluteZero[source]+" "+source+". Escribe una temperatura igual o mayor.";
  else if (!Number.isFinite(result) || Math.abs(value)>1e100 || (value!==0 && Math.abs(value)<1e-100))
    error = "La cantidad está fuera del rango admitido.";
  clearTimeout(timer);
  $("copy").textContent = "Copiar";
  $("copy").disabled = !!error;
  $("hint").textContent = error || notes[group] || "Puedes usar punto o coma decimal, sin separadores de miles.";
  amount.setAttribute("aria-invalid",!!error);
  $("result").textContent = error ? "—" : format(result);
  $("result").classList.toggle("long",$("result").textContent.length>10);
  $("others").hidden = !!error;
  $("matches").replaceChildren();
  if (error) return;
  for (const [symbol,[name]] of Object.entries(units)) {
    if (symbol===source || symbol===target) continue;
    const button = document.createElement("button");
    const label = document.createElement("span"), number = document.createElement("strong");
    label.textContent = name;
    number.textContent = format(convert(group,value,source,symbol))+" "+symbol;
    button.append(label,number);
    button.onclick = () => { to.value = symbol; refresh(); to.focus(); };
    $("matches").append(button);
  }
}

function choose(name) {
  if (group) memory.set(group,[amount.value,from.value,to.value]);
  group = name;
  for (const button of $("categories").children)
    button.setAttribute("aria-pressed",button.textContent===group);
  const units = Object.entries(categories[group]);
  for (const select of [from,to]) {
    select.replaceChildren();
    for (const [symbol,[label]] of units) select.add(new Option(label+" ("+symbol+")",symbol));
  }
  const defaults = {Temperatura:25,Transferencia:100,Velocidad:100,Ángulo:180};
  const [value,source,target] = memory.get(group) || [defaults[group] ?? 1,units[0][0],units[1][0]];
  amount.value = value;
  from.value = source;
  to.value = target;
  refresh();
}
for (const name of Object.keys(categories)) {
  const button = document.createElement("button");
  button.textContent = name;
  button.onclick = () => choose(name);
  $("categories").append(button);
}
amount.oninput = from.onchange = to.onchange = refresh;
$("sign").onclick = () => {
  const text = amount.value.trim();
  amount.value = /^[-−]/.test(text) ? text.slice(1) : "-"+text.replace(/^\+/,"");
  refresh();
  amount.focus();
};
$("swap").onclick = () => {
  [from.value,to.value] = [to.value,from.value];
  refresh();
};
$("copy").onclick = async () => {
  const value = $("result").textContent;
  try {
    await navigator.clipboard.writeText(value);
    $("copy").textContent = "Copiado";
    clearTimeout(timer);
    timer = setTimeout(() => $("copy").textContent = "Copiar",1500);
  } catch { window.prompt("Copia el resultado",value); }
};
$("theme").onclick = () => { $("theme").textContent = document.body.classList.toggle("light") ? "☾" : "☀"; };
choose("Longitud");
