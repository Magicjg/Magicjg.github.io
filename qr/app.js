import qrcode from "./vendor/qrcode.mjs";

const $=id=>document.getElementById(id);
const buttons=[...document.querySelectorAll("[data-kind]")];
const encoder=new TextEncoder();
qrcode.stringToBytes=text=>Array.from(encoder.encode(text));
let kind="url", vector="", timer;
const fail=message=>{throw Error(message);};
const escapeWiFi=text=>text.replace(/[\\;,:"]/g,"\\$&");
const escapeCard=text=>text.trim().replace(/[\\;,]/g,"\\$&");

function payload() {
  if (kind==="url") {
    const value=$("address").value.trim();
    if (!value) fail("Escribe la dirección que quieres compartir.");
    let url;
    try { url=new URL(value); } catch { fail("Usa una dirección completa, por ejemplo https://ejemplo.com"); }
    if (!["http:","https:"].includes(url.protocol) || url.username || url.password)
      fail("Usa un enlace HTTP o HTTPS sin credenciales.");
    return url.href;
  }
  if (kind==="text") {
    const value=$("message").value;
    if (!value.trim()) fail("Escribe un mensaje para ver el QR.");
    return value;
  }
  if (kind==="wifi") {
    const ssid=$("ssid").value, password=$("password").value, type=$("security").value;
    if (!ssid) fail("Escribe el nombre de la red.");
    if (type!=="nopass" && !password) fail("Escribe la contraseña de la red.");
    const key=type==="nopass"?"":"P:"+escapeWiFi(password)+";";
    const hidden=$("hiddenNetwork").checked?"H:true;":"";
    return "WIFI:T:"+type+";S:"+escapeWiFi(ssid)+";"+key+hidden+";";
  }
  const name=escapeCard($("person").value),phone=escapeCard($("phone").value);
  const email=escapeCard($("email").value),org=escapeCard($("org").value);
  if (!name || !(phone || email)) fail("Escribe un nombre y un teléfono o correo.");
  if (!$("email").validity.valid) fail("Revisa la dirección de correo.");
  const lines=["BEGIN:VCARD","VERSION:3.0","N:;"+name+";;;","FN:"+name];
  if (phone) lines.push("TEL;TYPE=CELL:"+phone);
  if (email) lines.push("EMAIL:"+email);
  if (org) lines.push("ORG:"+org);
  lines.push("END:VCARD","");
  return lines.join("\r\n");
}

function lightness(hex) {
  const [r,g,b]=hex.slice(1).match(/../g).map(pair=>{
    const n=parseInt(pair,16)/255;
    return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;
  });
  return .2126*r+.7152*g+.0722*b;
}

function draw() {
  const data=payload();
  const ink=$("ink").value,paper=$("paper").value;
  if ((lightness(paper)+.05)/(lightness(ink)+.05)<4.5)
    fail("Aumenta el contraste. Usa un código oscuro y un fondo claro.");
  const qr=qrcode(0,$("level").value);
  try {
    if (encoder.encode(data).length>2953) throw Error();
    qr.addData(data,"Byte");
    qr.make();
  } catch { fail("El contenido es demasiado largo. Acórtalo o reduce la corrección."); }
  const n=qr.getModuleCount(),size=Number($("size").value);
  const canvas=$("code");
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext("2d");
  ctx.fillStyle=paper;
  ctx.fillRect(0,0,size,size);
  ctx.fillStyle=ink;
  // Keep four clear modules on each side and use whole pixels for every PNG edge.
  const edge=i=>Math.round((i+4)*size/(n+8));
  let path="";
  for (let y=0;y<n;y++) {
    for (let x=0;x<n;) {
      if (!qr.isDark(y,x)) { x++; continue; }
      const start=x;
      while (x<n && qr.isDark(y,x)) x++;
      ctx.fillRect(edge(start),edge(y),edge(x)-edge(start),edge(y+1)-edge(y));
      path+="M"+(start+4)+" "+(y+4)+"h"+(x-start)+"v1H"+(start+4)+"z";
    }
  }
  vector='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+(n+8)+' '+(n+8)+'" width="'+size+'" height="'+size+'" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="'+paper+'"/><path fill="'+ink+'" d="'+path+'"/></svg>';
  $("caption").textContent=size+" × "+size+" px · PNG o SVG";
  canvas.hidden=false;
  for (const id of ["png","svg","copy"]) $(id).disabled=false;
}

function update(delay=0) {
  clearTimeout(timer);
  $("notice").textContent=$("feedback").textContent=$("caption").textContent="";
  $("code").hidden=true;
  $("code").width=1;
  vector="";
  for (const id of ["png","svg","copy"]) $(id).disabled=true;
  const open=$("security").value==="nopass";
  $("passwordField").hidden=$("warning").hidden=open;
  const render=()=>{try {draw();} catch(e) {$("notice").textContent=e.message;}};
  if (delay) timer=setTimeout(render,130);
  else render();
}

for (const button of buttons) button.onclick=()=>{
  kind=button.dataset.kind;
  for (const b of buttons) {
    b.setAttribute("aria-pressed",String(b===button));
    $(b.dataset.kind).hidden=b!==button;
  }
  update();
};
$("wifi").onsubmit=e=>e.preventDefault();
$("settings").oninput=()=>update(130);
$("clear").onclick=()=>{
  for (const input of document.querySelectorAll("#fields input,#fields textarea")) {
    if (input.type==="checkbox") input.checked=false;
    else input.value="";
  }
  $("security").value="WPA";
  update();
};
$("reset").onclick=()=>{
  for (const id of ["ink","paper"]) $(id).value=$(id).defaultValue;
  $("size").value="1024";
  $("level").value="M";
  update();
};
$("theme").onclick=()=>{ $("theme").textContent=document.body.classList.toggle("light")?"☾":"☀"; };

function png() {
  return new Promise((resolve,reject)=>$("code").toBlob(blob=>blob?resolve(blob):reject(Error("No se pudo crear la imagen.")),"image/png"));
}
function download(blob,ext) {
  const link=document.createElement("a");
  link.href=URL.createObjectURL(blob);
  link.download="QRStudio-"+kind+"."+ext;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}
$("png").onclick=async()=>{
  try { download(await png(),"png"); } catch(e) { $("feedback").textContent=e.message; }
};
$("svg").onclick=()=>download(new Blob([vector],{type:"image/svg+xml"}),"svg");
$("copy").onclick=async()=>{
  try {
    await navigator.clipboard.write([new ClipboardItem({"image/png":png()})]);
    $("feedback").textContent="Imagen copiada.";
  } catch { $("feedback").textContent="El navegador no permitió copiar. Descarga el PNG."; }
};
update();
