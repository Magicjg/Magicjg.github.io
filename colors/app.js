import { dominant } from "./extract.js";

const $ = id => document.getElementById(id);
const status = message => $("status").textContent = message;
const hex = rgb => "#" + rgb.map(v => Math.round(v).toString(16).padStart(2,"0")).join("").toUpperCase();
const rgb = color => color.slice(1).match(/../g).map(n => parseInt(n,16));
let palette = ["#9462FF","#FF70AC","#FF946D","#FFDB76","#61E2C0"];
const pins = new Set();

function hsl(color) {
  const [r,g,b] = rgb(color).map(v => v/255);
  const hi = Math.max(r,g,b), lo = Math.min(r,g,b), d = hi-lo, l = (hi+lo)/2;
  if (!d) return [0,0,l*100];
  const h = hi===r ? (g-b)/d : hi===g ? (b-r)/d+2 : (r-g)/d+4;
  return [(h*60+360)%360,100*d/(1-Math.abs(2*l-1)),100*l];
}

function fromHsl(h,s,l) {
  const a = s/100*Math.min(l,100-l);
  return hex([0,8,4].map(n => {
    const k = (n+h/30+12)%12;
    return 2.55*(l-a*Math.max(-1,Math.min(k-3,9-k,1)));
  }));
}

function format(color) {
  if ($("format").value==="RGB") return "rgb("+rgb(color).join(", ")+")";
  if ($("format").value==="HSL") {
    const [h,s,l] = hsl(color).map(Math.round);
    return "hsl("+h+", "+s+"%, "+l+"%)";
  }
  return color;
}

async function copy(value) {
  try {
    await navigator.clipboard.writeText(value);
    status(value.includes("\n") ? "Paleta copiada." : "Copiado · "+value);
  } catch {
    window.prompt("Copia el valor seleccionado", value);
  }
}

function render() {
  $("palette").replaceChildren();
  palette.forEach((color,i) => {
    const box = document.createElement("div");
    box.className = "swatch";
    box.innerHTML = '<button class="chip"></button><div class="row"><input type="color"><button class="pin">Fijar</button></div>';
    const chip = box.firstChild, picker = box.querySelector("input"), pin = box.querySelector(".pin");
    function paint() {
      const value = palette[i];
      chip.style.backgroundColor = value;
      const lum = rgb(value).reduce((sum,v,j) => {
        const c = v/255;
        return sum + [.2126,.7152,.0722][j]*(c<=.04045 ? c/12.92 : ((c+.055)/1.055)**2.4);
      },0);
      chip.style.color = lum>.179 ? "#000" : "#fff";
      chip.textContent = format(value);
      chip.title = "Copiar "+format(value);
      pin.setAttribute("aria-pressed",pins.has(i));
      pin.textContent = pins.has(i) ? "Soltar" : "Fijar";
      pin.setAttribute("aria-label",pin.textContent+" color "+(i+1));
    }
    picker.setAttribute("aria-label","Editar color "+(i+1));
    picker.value = color;
    picker.oninput = () => { palette[i] = picker.value.toUpperCase(); paint(); };
    chip.onclick = () => copy(format(palette[i]));
    pin.onclick = () => { if (pins.has(i)) pins.delete(i); else pins.add(i); paint(); };
    paint();
    $("palette").append(box);
  });
}

function generate(base) {
  if (pins.size===5) return status("Suelta un color para cambiarlo.");
  $("base").value = base;
  $("hex").value = base.toUpperCase();
  const [h,s,l] = hsl(base), mode = $("mode").selectedIndex;
  const angles = [[0,45,95,155,230],[0,18,36,54,72],[0,0,180,180,180],[0,120,240,120,240],[0,0,0,0,0]][mode];
  const levels = [14,31,49,67,86].filter(n => Math.abs(n-l)>8);
  let j = 0;
  palette = angles.map((_,i) => {
    if (pins.has(i)) return palette[i];
    const slot = j++;
    if (!slot) return base.toUpperCase();
    const tone = mode===4 ? levels[slot-1] : [0,72,50,82,62][slot];
    return fromHsl(h+angles[slot]+(mode===0 ? Math.random()*35 : 0),s,tone);
  });
  render();
  status("Paleta generada. Toca un color para copiarlo.");
}
$("generate").onclick = () => generate(fromHsl(Math.random()*360,65+Math.random()*30,45+Math.random()*25));
$("mode").onchange = $("base").oninput = () => generate($("base").value);
$("hex").onchange = () => {
  let value = $("hex").value.trim().replace(/^#/,"");
  if (/^[a-f0-9]{3}$/i.test(value)) value = [...value].map(c => c+c).join("");
  if (/^[a-f0-9]{6}$/i.test(value)) generate("#"+value);
  else status("Escribe un color hexadecimal válido, por ejemplo #9462FF.");
};
$("hex").onkeydown = e => { if (e.key==="Enter") e.target.blur(); };
$("format").onchange = render;
$("copy").onclick = () => copy(palette.map(format).join("\n"));
$("theme").onclick = () => { $("theme").textContent = document.body.classList.toggle("light") ? "☾" : "☀"; };
render();

function download(blob,ext) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "ColorStudio."+ext;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href),30000);
}
$("save").onclick = () => {
  const ext = $("filetype").value.toLowerCase();
  if (ext==="png") {
    const canvas = document.createElement("canvas");
    canvas.width = 1500;
    canvas.height = 800;
    const ctx = canvas.getContext("2d"), width = 1500/palette.length;
    ctx.fillStyle = "#171524";
    ctx.fillRect(0,0,1500,800);
    ctx.font = "bold 38px monospace";
    ctx.textAlign = "center";
    palette.forEach((c,i) => {
      ctx.fillStyle = c;
      ctx.fillRect(width*i,0,width,670);
      ctx.fillStyle = "white";
      ctx.fillText(c,width*(i+.5),745);
    });
    canvas.toBlob(blob => download(blob,ext));
  } else {
    const data = ext==="json" ? JSON.stringify(palette,null,2) :
      ":root {\n"+palette.map((c,i) => "  --color-"+(i+1)+": "+c+";").join("\n")+"\n}\n";
    download(new Blob([data],{type:ext==="json"?"application/json":"text/css"}),ext);
  }
};

const preview = $("preview");
let request = 0;
async function extract(file) {
  const id = ++request;
  let image;
  try {
    if (file && !/^image\/(png|jpeg|webp|avif|gif)$/.test(file.type)) throw Error();
    image = await createImageBitmap(file || document.querySelector(".intro img"));
    if (id!==request) return;
    const sample = document.createElement("canvas");
    const scale = Math.min(1,320/Math.max(image.width,image.height));
    sample.width = Math.max(1,Math.round(image.width*scale));
    sample.height = Math.max(1,Math.round(image.height*scale));
    const ctx = sample.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image,0,0,sample.width,sample.height);
    const colors = dominant(ctx.getImageData(0,0,sample.width,sample.height).data).map(hex);
    if (!colors.length) return status("La imagen es transparente. Prueba con otra.");
    const ratio = Math.min(1,1200/Math.max(image.width,image.height));
    preview.width = Math.max(1,Math.round(image.width*ratio));
    preview.height = Math.max(1,Math.round(image.height*ratio));
    preview.getContext("2d").drawImage(image,0,0,preview.width,preview.height);
    preview.hidden = false;
    let n = 0;
    if (pins.size===5) return status("Suelta un color y vuelve a elegir la imagen.");
    const next = [], locked = [];
    for (let i=0;i<5;i++) {
      if (pins.has(i)) {
        locked.push(next.length);
        next.push(palette[i]);
      } else if (n<colors.length) next.push(colors[n++]);
    }
    pins.clear();
    locked.forEach(i => pins.add(i));
    palette = next;
    render();
    status("Paleta extraída. Toca la imagen para copiar un color de la vista previa.");
  } catch {
    if (id===request) status("No pude abrir la imagen. Prueba con PNG, JPG o WebP.");
  } finally { image?.close(); }
}
$("sample").onclick = () => extract();
$("open").onclick = () => $("file").click();
$("file").onchange = e => {
  const file = e.target.files[0];
  if (file) extract(file);
  e.target.value = "";
};
$("drop").ondragover = e => { e.preventDefault(); $("drop").classList.add("over"); };
$("drop").ondragleave = () => $("drop").classList.remove("over");
$("drop").ondrop = e => {
  e.preventDefault();
  $("drop").classList.remove("over");
  if (e.dataTransfer.files.length) extract(e.dataTransfer.files[0]);
};
preview.onclick = e => {
  const box = preview.getBoundingClientRect();
  const pixel = preview.getContext("2d").getImageData((e.clientX-box.left)*preview.width/box.width,(e.clientY-box.top)*preview.height/box.height,1,1).data;
  if (!pixel[3]) return status("Ese punto es transparente.");
  copy(format(hex([...pixel.slice(0,3)])));
};
