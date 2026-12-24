import {$,download,files} from "./common.js";

const demo="Mes,Visitas,Pedidos\nEne,120,12\nFeb,185,21\nMar,146,17\nAbr,260,32\nMay,215,28\nJun,312,43";
const colors=[["#8af1d2","#161126"],["#709dff","#081e36"],["#ff9769","#2b1428"],["#6841b6","#ffffff"]];
const fields=["x","y","title","ink","paper","font","palette"];
const types=Array.from($("types").children);
let kind=0,svg,sheets=[],task=0;
function requireThat(ok,message){if(!ok)throw Error(message);}
function check(rows){
  requireThat(rows.length>=2 && rows.length<=501,"Usa encabezados y entre 1 y 500 filas de datos.");
  requireThat(rows.every(r=>Array.isArray(r)&&r.length<=64)&&rows[0].length>=2,"Usa de 2 a 64 columnas.");
}
function draw(headers=false) {
  $("status").textContent="";
  types.forEach((b,i)=>b.setAttribute("aria-pressed",i===kind));
  try{
    const parsed=Papa.parse($("data").value,{skipEmptyLines:"greedy",delimitersToGuess:[",",";","\t","|"],preview:502});
    const rows=parsed.data;
    requireThat(!parsed.errors.length,"Revisa las comillas y el separador de columnas.");
    check(rows);
    const names=rows.shift();
    requireThat(rows.every(row=>row.length===names.length),"Las filas deben tener el mismo número de columnas.");
    if(headers) for(const id of ["x","y"]){
      const old=$(id).selectedIndex;
      $(id).replaceChildren(...names.map((n,i)=>new Option(n||"Columna "+(i+1),i)));
      $(id).selectedIndex=old>=0&&old<names.length?old:Number(id==="y");
    }
    if(headers && $("x").value===$("y").value) $("y").selectedIndex=$("x").selectedIndex===0?1:0;
    const x=+$("x").value,y=+$("y").value;
    const number=(v,i)=>{
      const raw=String(v??"").trim().replace(",",".");
      requireThat(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(raw)&&Number.isFinite(+raw)&&Math.abs(+raw)<=1e15,"Revisa el valor numérico en la fila "+(i+2)+".");
      return +raw;
    };
    const labels=rows.map((r,i)=>r[x]||String(i+1));
    requireThat(x!==y,"Selecciona dos columnas diferentes.");
    const values=rows.map((r,i)=>number(r[y],i));
    const n=values.length,ink=$("ink").value,paper=$("paper").value;
    const light=paper.match(/[\da-f]{2}/gi).reduce((a,v,i)=>a+parseInt(v,16)*[.299,.587,.114][i],0)>146;
    const text=light?"#161126":"#f6f3ff";
    const make=(tag,attrs,content)=>{
      const e=document.createElementNS("http://www.w3.org/2000/svg",tag);
      for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);
      if(content!=null)e.textContent=content;
      if(tag!=="svg")svg.append(e);
      return e;
    };
    const short=(s,m)=>s.length>m?s.slice(0,m-1)+"…":s;
    const caption=(x,y,s,size=17,anchor="middle")=>make("text",{x,y,fill:text,"font-size":size,"text-anchor":anchor},s);
    const line=(x1,y1,x2,y2,stroke=text,opacity=.22)=>make("line",{x1,y1,x2,y2,stroke,opacity,"stroke-width":1.5});
    const fmt=v=>Number(v.toPrecision(5)).toLocaleString("es-MX",{notation:Math.abs(v)>99999?"compact":"standard",maximumSignificantDigits:5});
    const title=$("title").value.trim()||names[y]||"Gráfica";
    svg=make("svg",{viewBox:"0 0 960 600",width:960,height:600,"font-family":$("font").value,role:"img","aria-label":title});
    make("rect",{width:960,height:600,fill:paper});
    caption(44,55,short(title,49),title.length>34?23:31,"start").setAttribute("font-weight","bold");
    caption(44,87,short((names[y]||"Y")+" · "+(names[x]||"X"),70),18,"start");
    const high=Math.max(0,...values),low=Math.min(0,...values);
    if(kind===3||kind===5){
      requireThat(n<=12&&n>=(kind===3?1:3)&&low===0&&high>0,"Usa "+(kind===3?"1":"3")+" a 12 filas sin negativos y con algún valor positivo.");
      const total=values.reduce((a,b)=>a+b,0);
      const point=(angle,r)=>[480+Math.sin(angle)*r,342-Math.cos(angle)*r];
      const tau=Math.PI*2;
      if(kind===3){
        let a=0;
        values.forEach((v,i)=>{
          const b=a+tau*v/total,fill=i?"hsl("+Math.round(i*137.5%360)+",70%,60%)":ink;
          const pos=t=>[277+Math.sin(t)*193,340-Math.cos(t)*193];
          if(v===total)make("circle",{cx:277,cy:340,r:193,fill});
          else if(v)make("path",{d:"M277 340 L"+pos(a)+" A193 193 0 "+Number(v>total/2)+" 1 "+pos(b)+" Z",fill,stroke:paper,"stroke-width":2});
          const cy=340+(i-(n-1)/2)*36;
          make("circle",{cx:537,cy,r:8,fill});
          caption(555,cy+6,short(labels[i],18),16,"start");
          caption(920,cy+6,fmt(v)+" · "+(v/total*100).toFixed(1)+"%",16,"end");
          a=b;
        });
      }else{
        const points=rs=>rs.map((r,i)=>point(tau*i/n,r)).join(" ");
        for(let j=1;j<=4;j++)make("polygon",{points:points(values.map(()=>j*43)),fill:"none",stroke:text,opacity:.25});
        values.forEach((v,i)=>{
          line(480,342,...point(tau*i/n,172));
          const [x,y]=point(tau*i/n,215);
          caption(x,y,short(labels[i],10)+" "+fmt(v),15);
        });
        make("polygon",{points:points(values.map(v=>172*v/high)),fill:ink,"fill-opacity":.25,stroke:ink,"stroke-width":4});
      }
    } else {
      const Y=v=>515-(v-low)/(high-low||1)*385;
      if(kind===4)requireThat(labels.every(s=>Number.isFinite(Number(s.replace(",",".")))),"Dispersión necesita una columna X numérica. Elige otra columna.");
      const xs=kind===4?rows.map((r,i)=>number(r[x],i)):rows.map((_,i)=>i);
      const min=Math.min(...xs),max=Math.max(...xs);
      const X=v=>kind===0?105+(v+.5)*810/n:max===min?515:125+(v-min)/(max-min)*770;
      for(let i=0;i<=5;i++){
        const y=515-i*77;
        line(105,y,925,y);
        caption(95,y+5,fmt(low+i*(high-low||1)/5),15,"end");
        if(kind===4&&(max!==min||i===0))caption(max===min?515:125+154*i,552,fmt(min+i*(max-min)/5),15);
      }
      line(105,Y(0),925,Y(0),text,.6);
      const path=values.map((v,i)=>[X(xs[i]),Y(v)]);
      if(kind===2)make("polygon",{points:[[path[0][0],Y(0)],...path,[path.at(-1)[0],Y(0)]].join(" "),fill:ink,opacity:.23});
      if(kind===1||kind===2)make("polyline",{points:path.join(" "),stroke:ink,"stroke-width":4,fill:"none"});
      path.forEach(([x,y],i)=>{
        const w=810/n*.66;
        const mark=kind===0?make("rect",{x:x-w/2,y:Math.min(y,Y(0)),width:w,height:Math.abs(y-Y(0)),rx:Math.min(6,w/4),fill:ink}):
          make("circle",{cx:x,cy:y,r:kind===4?6:n>60?2:5,fill:ink});
        const tip=document.createElementNS(svg.namespaceURI,"title");
        tip.textContent=labels[i]+" · "+values[i];mark.append(tip);
        if(kind!==4){
          if(i%Math.ceil(n/8)===0)caption(x,554,short(labels[i],9),16);
          if(n<=10)caption(x,y-10,fmt(values[i]),15);
        }
      });
    }
    $("plot").replaceChildren(svg);
    $("hint").textContent=n+(n===1?" fila":" filas")+" · "+(kind===4?"Dispersión usa números en ambos ejes.":"La gráfica usa las columnas seleccionadas.");
  }catch(e){
    svg=null;$("plot").replaceChildren();$("hint").textContent=e.message;
  }
  for(const b of $("exports").children)b.disabled=!svg;
}
$("zoom").onclick=()=>{
  const large=$("plot").classList.toggle("large");
  $("zoom").setAttribute("aria-pressed",large);
  $("zoom").textContent=large?"Ajustar gráfica":"Ampliar gráfica";
};
types.forEach((b,i)=>b.onclick=()=>{
  kind=i;
  if($("data").value===demo){
    $("x").selectedIndex=i===4?1:0;
    $("y").selectedIndex=i===4?2:1;
  }
  draw();
});
for(const id of fields)$(id).oninput=()=>draw();
$("palette").oninput=()=>{[$("ink").value,$("paper").value]=colors[$("palette").selectedIndex];draw();};
$("data").oninput=()=>{++task;draw(true);};
function table(matrix){
  check(matrix);
  requireThat(matrix.every(row=>row.length<=matrix[0].length),"Faltan encabezados en la primera fila.");
  const text=Papa.unparse(matrix.map(row=>Array.from({length:matrix[0].length},(_,i)=>row[i]??"")),{delimiter:"\t",newline:"\n"});
  requireThat(text.length<=1000000,"La tabla es demasiado grande.");
  $("data").value=text;draw(true);
}
function selectSheets(list){
  sheets=list;
  $("sheet").replaceChildren(...list.map((s,i)=>new Option(s.sheet,i)));
  $("sheets").hidden=list.length<2;
}
$("sheet").onchange=()=>{
  try{$("data").value="";draw(true);table(sheets[$("sheet").selectedIndex].matrix);}catch(e){$("status").textContent=e.message;}
};
function readBook(file){
  return new Promise((resolve,reject)=>{
    const worker=new Worker("./sheets/worker.js");
    const stop=()=>{worker.terminate();clearTimeout(timer);};
    const fail=()=>{stop();reject(Error("No se pudo leer el archivo. Verifica el formato y el tamaño."));};
    const timer=setTimeout(fail,20000);
    worker.onerror=fail;
    worker.onmessage=({data})=>{stop();if(data.sheets?.length)resolve(data.sheets);else fail();};
    worker.postMessage({files:[file]});
  });
}
files(async file=>{
  const ticket=++task;
  try{
    requireThat(file.size<=8*1024*1024,"El máximo es 8 MB.");
    $("status").textContent="Leyendo…";
    if(/\.json$/i.test(file.name)){
      const obj=JSON.parse(await file.text());
      if(ticket!==task)return;
      if(obj?.app==="ChartStudio" && typeof obj.data==="string"){
        selectSheets([]);$("data").value=obj.data;draw(true);
        for(const id of fields)if(typeof obj[id]==="string" && ($(id).tagName!=="SELECT" || Array.from($(id).options).some(o=>o.value===obj[id])))$(id).value=obj[id];
        kind=Number.isInteger(obj.kind)&&types[obj.kind]?obj.kind:0;draw();return;
      }
      requireThat(Array.isArray(obj)&&obj.length,"Usa una lista de objetos o una matriz con encabezados.");
      if(Array.isArray(obj[0]))table(obj);
      else{
        const keys=Object.keys(obj[0]);
        table([keys,...obj.map(r=>keys.map(k=>r[k]??""))]);
      }
      selectSheets([]);
    }else if(/\.tsv$/i.test(file.name)){
      const text=await file.text();if(ticket!==task)return;
      selectSheets([]);$("data").value=text;draw(true);
    }else{
      requireThat(/\.(xlsx|csv)$/i.test(file.name),"Admite XLSX, CSV, TSV o JSON.");
      const list=await readBook(file);if(ticket!==task)return;
      selectSheets(list);
      $("sheet").onchange();
    }
  }catch(e){if(ticket===task)$("status").textContent=e.message;}
});
$("save").onclick=()=>download("ChartStudio.json",JSON.stringify({app:"ChartStudio",kind,data:$("data").value,...Object.fromEntries(fields.map(id=>[id,$(id).value]))}),"application/json");
async function exportChart(type){
  if(!svg)return;
  const source=new XMLSerializer().serializeToString(svg);
  if(type==="SVG")return download("ChartStudio.svg",source,"image/svg+xml");
  const url=URL.createObjectURL(new Blob([source],{type:"image/svg+xml"}));
  try{
    const img=new Image();img.src=url;await img.decode();
    const canvas=document.createElement("canvas");
    canvas.width=1920;canvas.height=1200;canvas.getContext("2d").drawImage(img,0,0,1920,1200);
    const png=await new Promise(resolve=>canvas.toBlob(resolve));
    if(!png)throw Error();
    if(type==="PNG")return download("ChartStudio.png",png,"image/png");
    const doc=await PDFLib.PDFDocument.create();
    const pic=await doc.embedPng(await png.arrayBuffer());
    doc.addPage([960,600]).drawImage(pic,{x:0,y:0,width:960,height:600});
    download("ChartStudio.pdf",await doc.save(),"application/pdf");
  }catch{$("status").textContent="No se pudo exportar. Prueba SVG.";}
  finally{URL.revokeObjectURL(url);}
}
for(const b of $("exports").children)b.onclick=()=>exportChart(b.textContent);
$("example").onclick=()=>{if(confirm("¿Reemplazar los datos por el ejemplo?"))location.reload();};
$("data").value=demo;
draw(true);
