import {validateXML} from "./vendor/index-browser.mjs";
const XS = "http://www.w3.org/2001/XMLSchema";

function parse(text) {
  if (/<!DOCTYPE/i.test(text)) throw Error("No se admiten declaraciones DOCTYPE.");
  const xml = new DOMParser().parseFromString(text,"application/xml");
  const error = xml.querySelector("parsererror");
  if (error) throw Error(error.textContent);
  return xml.documentElement;
}

function resolve(items,base,path) {
  const url = new URL(path,new URL(base,"https://local.invalid/"));
  const target = decodeURIComponent(url.pathname.slice(1));
  const exact = items.find(item => item.name === target);
  if (exact) return exact;
  const matches = items.filter(item => item.name.split("/").pop() === target.split("/").pop());
  if (matches.length !== 1) throw Error("Falta una referencia local única para " + path);
  return matches[0];
}

// Use flat synthetic names in the Wasm filesystem, retaining ZIP paths for resolution.
function prepareXML(schemas) {
  const items = schemas.map(({name,text},i) => {
    const root = parse(text);
    if (root.namespaceURI !== XS || root.localName !== "schema") throw Error(name + " no es un XSD.");
    return {root,name,fileName:"schema"+i+".xsd",ns:root.getAttribute("targetNamespace") || ""};
  });
  for (const item of items) {
    for (const node of item.root.children) {
      if (node.namespaceURI !== XS || !["include","import","redefine"].includes(node.localName)) continue;
      const path = node.getAttribute("schemaLocation");
      const ns = node.getAttribute("namespace");
      const dep = path ? resolve(items,item.name,path) : items.find(other => other !== item && other.ns === ns);
      if (dep) {
        dep.referenced = true;
        node.setAttribute("schemaLocation",dep.fileName);
      }
    }
    item.contents = new XMLSerializer().serializeToString(item.root);
  }
  return items;
}

async function checkXML(items,main,document) {
  const files = items.map(({fileName,contents}) => ({fileName,contents}));
  const result = await validateXML({
    xml:[{fileName:"input.xml",contents:document}],
    schema:files.filter(f => f.fileName === main.fileName),
    preload:files.filter(f => f.fileName !== main.fileName),
    modifyArguments:args => ["--nonet",...args]
  });
  if (!result.valid && !result.errors.length) throw Error("No se pudo validar el XML.");
  return result.errors.map(e => e.loc ? (e.loc.fileName === "input.xml" ? "Línea "+e.loc.lineNumber :
    (items.find(i => i.fileName === e.loc.fileName)?.name || e.loc.fileName)+" · "+e.loc.lineNumber) + " · " + e.message : e.message);
}

function checkJSON(schemas,main,document) {
  const worker = new Worker(new URL("./json.js?v=rc1",import.meta.url),{type:"module"});
  let timer;
  return new Promise((resolve,reject) => {
    timer = setTimeout(() => reject(Error("El esquema superó los 15 segundos de validación.")),15000);
    worker.onmessage = ({data}) => data.failure ? reject(Error(data.failure)) : resolve(data.errors);
    worker.onerror = e => reject(Error(e.message || "No se pudo iniciar el validador JSON."));
    worker.postMessage({schemas,main:main.name,document});
  }).finally(() => { clearTimeout(timer); worker.terminate(); });
}

export async function validate(mode,schemas,root,doc) {
  const xml = mode === "xml";
  let candidates, items;
  if (xml) {
    const element = parse(doc.text);
    items = prepareXML(schemas);
    const rank = item => Number(!item.referenced) + 2*Number(item.ns === (element.namespaceURI || "")) +
      4*Number([...item.root.children].some(n => n.localName === "element" && n.getAttribute("name") === element.localName));
    candidates = [...items].sort((a,b) => rank(b)-rank(a));
  } else {
    JSON.parse(doc.text);
    const deps = new Set();
    for (const schema of schemas) {
      JSON.parse(schema.text,(key,value) => {
        if (key === "$ref" && typeof value === "string" && !value.startsWith("#")) {
          const path = value.split("#")[0];
          const ref = schemas.find(s => JSON.parse(s.text)?.$id === path);
          try { deps.add(ref || resolve(schemas,schema.name,path)); } catch { /* Ajv reports unresolved references. */ }
        }
        return value;
      });
    }
    candidates = schemas.filter(s => !deps.has(s));
    if (!candidates.length) candidates = schemas;
    items = schemas;
  }
  if (root) candidates = items.filter(i => i.name === root);
  else if (xml && candidates.some(i => !i.referenced)) candidates = candidates.filter(i => !i.referenced);
  let best, failure;
  for (const candidate of candidates) {
    try {
      const errors = xml ? await checkXML(items,candidate,doc.text) : await checkJSON(schemas,candidate,doc.text);
      if (!best || errors.length < best.errors.length) best = {schema:candidate.name,errors};
      if (!errors.length) break;
    } catch (error) { failure ??= error; }
  }
  if (!best) throw failure || Error("Selecciona el esquema principal.");
  return best;
}
