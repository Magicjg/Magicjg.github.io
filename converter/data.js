const object = v => v !== null && typeof v === "object" && !Array.isArray(v);
const fail = message => { throw Error(message); };

export function readXML(text) {
  if (/<!DOCTYPE/i.test(text)) fail("No se admiten declaraciones DOCTYPE.");
  const doc=new DOMParser().parseFromString(text,"application/xml");
  const error=doc.querySelector("parsererror");
  if (error) fail(error.textContent);
  function parse(node) {
    const data=Object.create(null);
    for (const attr of node.attributes) data["@"+attr.name]=attr.value;
    let text="";
    for (const child of node.childNodes) {
      if (child.nodeType===3 || child.nodeType===4) text+=child.nodeValue;
      if (child.nodeType!==1) continue;
      const name=child.nodeName,value=parse(child);
      if (!Object.hasOwn(data,name)) data[name]=value;
      else if (Array.isArray(data[name])) data[name].push(value);
      else data[name]=[data[name],value];
    }
    if (!Object.keys(data).length) return text;
    if (text.trim()) {
      if (node.children.length) fail("El elemento "+node.nodeName+" mezcla texto y etiquetas. Sepáralos para evitar perder el orden.");
      data["#text"]=text;
    }
    return data;
  }
  const root=doc.documentElement;
  return {[root.nodeName]:parse(root)};
}

export function toXML(value,root) {
  const escape=v=>String(v??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("\r","&#13;");
  const valid=name=>/^[\p{L}_][\p{L}\p{N}_.:-]*$/u.test(name);
  if (!valid(root) || root.includes(":")) fail("Elige una raíz XML válida, por ejemplo datos.");
  function tag(key,v,depth) {
    const space="  ".repeat(depth);
    let name=key,attrs="",text="",children=[];
    if (!valid(name)) {
      attrs=' nombre="'+escape(name)+'"';
      name="campo";
    }
    if (Array.isArray(v)) children=v.map(item=>tag("fila",item,depth+1));
    else if (object(v)) {
      for (const [k,item] of Object.entries(v)) {
        if (k.startsWith("@") && valid(k.slice(1)) && typeof item!=="object")
          attrs+=" "+k.slice(1)+'="'+escape(item).replaceAll("\n","&#10;").replaceAll("\t","&#9;")+'"';
        else if (k==="#text" && typeof item!=="object") text=escape(item);
        else if (Array.isArray(item) && item.length) {
          for (const child of item) children.push(tag(k,child,depth+1));
        } else children.push(tag(k,item,depth+1));
      }
    } else text=escape(v);
    const body=children.length ? text+"\n"+children.join("\n")+"\n"+space : text;
    return space+"<"+name+attrs+">"+body+"</"+name+">";
  }
  const xml='<?xml version="1.0" encoding="UTF-8"?>\n'+tag(root,value,0);
  if (new DOMParser().parseFromString(xml,"application/xml").querySelector("parsererror"))
    fail("El resultado XML contiene caracteres o prefijos no válidos. Revisa los campos.");
  return xml;
}

export function records(matrix) {
  if (!matrix.length) fail("La tabla está vacía.");
  const seen=new Set(), width=matrix.reduce((max,r)=>Math.max(max,r.length),0);
  const headers=Array.from({length:width},(_,i)=>{
    const base=String(matrix[0][i]??"").trim()||"columna_"+(i+1);
    let name=base,n=2;
    while (seen.has(name)) name=base+"_"+n++;
    seen.add(name);
    return name;
  });
  if (matrix.length===1) fail("La tabla necesita al menos una fila después del encabezado.");
  return matrix.slice(1).map(row=>Object.fromEntries(headers.map((h,i)=>[h,row[i]??""])));
}

export function lists(data) {
  const found=[];
  function visit(v,path) {
    if (Array.isArray(v)) found.push({path,rows:v});
    else if (object(v)) for (const [key,item] of Object.entries(v))
      visit(item,path+"["+JSON.stringify(key)+"]");
  }
  visit(data,"$");
  if (!Array.isArray(data)) found.push({path:"$ · Documento completo",rows:[data]});
  return found;
}

export function asTable(items) {
  if (!items.length) fail("La lista seleccionada no tiene filas.");
  const names=new Set();
  const flat=items.map(item=>{
    const row=new Map();
    function put(v,path) {
      if (object(v) && Object.keys(v).length) {
        for (const [k,value] of Object.entries(v)) put(value,[...path,k]);
      } else {
        const key=path.length ? path.map(k=>k.replaceAll("\\","\\\\").replaceAll(".","\\.")).join(".") : "valor";
        names.add(key);
        row.set(key,v!==null && typeof v==="object"?JSON.stringify(v):v??"");
      }
    }
    put(item,[]);
    return row;
  });
  const headers=[...names];
  if (items.length*headers.length>5000000) fail("La tabla supera los cinco millones de celdas. Elige una lista más pequeña.");
  return {headers,rows:flat.map(row=>headers.map(h=>row.get(h)??""))};
}
