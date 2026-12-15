const $ = id => document.getElementById(id);
const status = text => $("status").textContent = text;
const rate = 44100, maxFrames = rate*600;
const canvas = document.querySelector("canvas"), pen = canvas.getContext("2d");
const list = [];
let track, context, animation, worker, drag, sources = [], loading = false;
const frames = t => t.end-t.start;
const total = () => list.reduce((sum,t)=>sum+frames(t),0);
const seconds = n => +(n/rate).toFixed(3);
function clock(n) {
  const tenths = Math.floor(n*10/rate);
  return Math.floor(tenths/600)+":"+String(Math.floor(tenths/10)%60).padStart(2,"0")+"."+tenths%10;
}
function stop() {
  cancelAnimationFrame(animation);
  for (const node of sources) { node.onended = null; node.stop(); node.disconnect(); }
  sources = [];
  $("cursor").hidden = $("stop").disabled = true;
  $("clock").textContent = clock(0)+" / "+clock(total());
}

function draw() {
  if (!track) return;
  const w = canvas.width = canvas.clientWidth*2, h = canvas.height = canvas.clientHeight*2;
  const x = sample => sample*w/track.buffer.length;
  const a = x(track.start), b = x(track.end);
  pen.fillStyle="#32274f";
  pen.fillRect(a,0,b-a,h);
  const peaks = track.peaks;
  for (let i=0;i<w;i+=6) {
    const index = Math.floor(i*peaks.length/w);
    const height = Math.max(3,Math.min(.95,peaks[index]*track.gain)*h);
    pen.fillStyle = i<a || i>b ? "#615b78" : "#c9acff";
    pen.fillRect(i,(h-height)/2,4,height);
  }
  pen.fillStyle="#81f4c8";
  for (const edge of [a,b]) {
    pen.fillRect(edge-3,0,6,h);
    pen.fillRect(edge-8,h/2-20,16,40);
  }
}
function controls() {
  $("start").value = seconds(track.start);
  $("end").value = seconds(track.end);
  $("gain").value = Math.round(track.gain*100);
  $("level").textContent = $("gain").value+"%";
  $("clock").textContent = clock(0)+" / "+clock(total());
  draw();
}
function render() {
  stop();
  $("welcome").hidden = !!track;
  $("editor").hidden = !track;
  $("tracks").replaceChildren();
  if (!track) return;
  $("name").textContent = track.name;
  controls();
  list.forEach((t,i)=>{
    const li = document.createElement("li");
    function action(text,label,fn,disabled=false) {
      const button = document.createElement("button");
      button.textContent = text;
      button.setAttribute("aria-label",label+" "+t.name);
      button.disabled = disabled;
      button.onclick = () => { fn(); render(); status(""); };
      li.append(button);
      return button;
    }
    const title = action((i+1)+". "+t.name+" · "+clock(frames(t)),"Editar",()=>track=t);
    title.setAttribute("aria-pressed",t===track);
    const move = j => { [list[i],list[j]] = [list[j],list[i]]; };
    action("↑","Subir",()=>move(i-1),i===0);
    action("↓","Bajar",()=>move(i+1),i===list.length-1);
    action("×","Quitar",()=>{
      list.splice(i,1);
      if (track===t) track = list[i] || list.at(-1);
    });
    $("tracks").append(li);
  });
}

function add(name,buffer) {
  if (!buffer.length || buffer.numberOfChannels>2 ||
      list.reduce((sum,t)=>sum+t.buffer.length,buffer.length)>maxFrames) return false;
  const peaks = new Float32Array(600);
  for (let channel=0;channel<buffer.numberOfChannels;channel++) {
    const samples = buffer.getChannelData(channel);
    for (let i=0;i<samples.length;i++) {
      const j = Math.floor(i*peaks.length/samples.length);
      peaks[j] = Math.max(peaks[j],Math.abs(samples[i]));
    }
  }
  const item = {name,buffer,peaks,start:0,end:buffer.length,gain:1};
  list.push(item);
  track ??= item;
  return true;
}
async function load(files) {
  if (loading || worker || !files.length) return;
  loading = $("drop").inert = true;
  stop();
  const failed = [];
  try {
    const decoder = new OfflineAudioContext(2,1,rate);
    for (const file of files) {
      status("Leyendo "+file.name+"…");
      try {
        if (file.size>50000000 || !add(file.name,await decoder.decodeAudioData(await file.arrayBuffer())))
          failed.push(file.name);
      } catch { failed.push(file.name); }
    }
    status(failed.length ? "Revisa el formato, los límites y que el audio sea mono o estéreo. Se omitió "+failed.join(", ") : "");
  } catch { status("Este navegador no admite la edición de audio."); }
  finally { loading = $("drop").inert = false; render(); }
}
$("example").onclick = () => {
  for (const [name,notes] of [["Melodía",[330,392,494,587,659,587,494,392]],["Cierre",[440,494,392,330]]]) {
    const buffer = new AudioBuffer({length:rate*notes.length/2,sampleRate:rate,numberOfChannels:1});
    const samples = buffer.getChannelData(0);
    notes.forEach((frequency,index)=>{
      for (let i=0;i<rate/2;i++) {
        const t = i/rate;
        samples[index*rate/2+i] = .48*Math.sin(t*2*Math.PI*frequency)*Math.min(1,t*100)*Math.exp(-10*t);
      }
    });
    add(name,buffer);
  }
  render();
  status("");
};
$("choose").onclick = $("add").onclick = () => $("files").click();
$("files").onchange = e => { load([...e.target.files]); e.target.value=""; };
$("drop").ondragover = e => { e.preventDefault(); $("drop").classList.add("over"); };
$("drop").ondragleave = () => $("drop").classList.remove("over");
$("drop").ondrop = e => {
  e.preventDefault();
  $("drop").classList.remove("over");
  load([...e.dataTransfer.files]);
};
$("theme").onclick = () => { $("theme").textContent = document.body.classList.toggle("light") ? "☾" : "☀"; };

for (const id of ["start","end"]) $(id).onchange = () => {
  const n = $(id).valueAsNumber;
  const value = id==="end" && n===seconds(track.buffer.length) ? track.buffer.length : Math.round(n*rate);
  if (!Number.isFinite(n) || value<0 || value>track.buffer.length ||
      (id==="start" ? value>=track.end : value<=track.start)) {
    status("El inicio debe ser anterior al fin y estar dentro de la pista.");
    stop();
    controls();
    return;
  }
  track[id] = value;
  status("");
  render();
};
$("gain").oninput = () => {
  track.gain = $("gain").value/100;
  stop();
  controls();
  status(track.gain>1 ? "Un volumen alto puede saturar el audio." : "");
};
$("reset").onclick = () => { track.start=0; track.end=track.buffer.length; render(); status(""); };
function position(e) {
  const rect = canvas.getBoundingClientRect();
  return Math.max(0,Math.min(track.buffer.length,Math.round((e.clientX-rect.left)*track.buffer.length/rect.width)));
}
canvas.onpointerdown = e => {
  if (drag || e.button!==0) return;
  stop();
  canvas.setPointerCapture(e.pointerId);
  const at = position(e), tolerance = 14*track.buffer.length/canvas.clientWidth;
  const near = Math.abs(at-track.start)<Math.abs(at-track.end) ? track.start : track.end;
  drag = {id:e.pointerId,anchor:Math.abs(at-near)<tolerance ? (near===track.start ? track.end : track.start) : at};
};
canvas.onpointermove = e => {
  if (drag?.id!==e.pointerId) return;
  const at = position(e);
  if (Math.abs(at-drag.anchor)<rate/100) return;
  track.start = Math.min(at,drag.anchor);
  track.end = Math.max(at,drag.anchor);
  controls();
};
canvas.onlostpointercapture = () => { drag=null; render(); status(""); };
new ResizeObserver(draw).observe(canvas);

function play(items) {
  stop();
  try {
    context ??= new AudioContext();
    context.resume().catch(()=>status("No se pudo iniciar la reproducción."));
    const start = context.currentTime+.05;
    let length = 0, offset = -1;
    for (const t of items) {
      const source = context.createBufferSource(), gain = context.createGain();
      source.buffer = t.buffer;
      gain.gain.value = t.gain;
      source.connect(gain).connect(context.destination);
      source.start(start+length/rate,t.start/rate,frames(t)/rate);
      sources.push(source);
      if (track===t) offset = length;
      length += frames(t);
    }
    $("stop").disabled = false;
    sources.at(-1).onended = stop;
    function tick() {
      const n = Math.max(0,Math.min(length,(context.currentTime-start)*rate));
      $("clock").textContent = clock(n)+" / "+clock(length);
      $("cursor").hidden = n<offset || n>=offset+frames(track);
      $("cursor").style.left = (track.start+n-offset)/track.buffer.length*100+"%";
      animation = requestAnimationFrame(tick);
    }
    tick();
  } catch { stop(); status("No se pudo reproducir la selección."); }
}
$("listen").onclick = () => play([track]);
$("play").onclick = () => play(list);
$("stop").onclick = stop;

function finish(message) {
  worker?.terminate();
  worker = null;
  $("drop").inert = false;
  $("cancel").hidden = true;
  status(message);
}
$("cancel").onclick = () => finish("Exportación cancelada.");
$("save").onclick = () => {
  stop();
  const format = $("format").value, size = total();
  let index = 0, at = list[0].start, sent = 0;
  const fail = () => finish("No se pudo exportar. Prueba con menos audio u otro formato.");
  try {
    worker = new Worker(new URL("./encode.js",import.meta.url),{type:"module"});
    $("drop").inert = true;
    $("cancel").hidden = false;
    status("Preparando el audio…");
    worker.onerror = fail;
    worker.onmessage = ({data}) => {
      if (data.error) return fail();
      if (data.blob) {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(data.blob);
        link.download = "AudioStudio."+format;
        link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),60000);
        finish(data.clipped ? "Audio exportado con saturación. Baja el volumen para evitar distorsión." : "Audio exportado · "+link.download);
        return;
      }
      if (index===list.length) return worker.postMessage({done:true});
      const t = list[index], end = Math.min(t.end,at+1152*60);
      const left = t.buffer.getChannelData(0).slice(at,end);
      const right = t.buffer.numberOfChannels===2 ? t.buffer.getChannelData(1).slice(at,end) : left;
      worker.postMessage({left,right,gain:t.gain},left===right ? [left.buffer] : [left.buffer,right.buffer]);
      sent += end-at;
      status("Exportando · "+Math.floor(sent/size*100)+"%");
      at = end===t.end ? list[++index]?.start : end;
    };
    worker.postMessage({format,rate,frames:size});
  } catch { fail(); }
};
