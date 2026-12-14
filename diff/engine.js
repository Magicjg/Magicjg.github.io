// Align unchanged sequence members in order. An insertion should not shift all later comparisons.
function signature(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(signature).join(",") + "]";
  return "{" + Object.keys(value).sort().map(k => JSON.stringify(k)+":"+signature(value[k])).join(",") + "}";
}
function anchors(a,b) {
  const left = a.map(signature), right = b.map(signature);
  let start = 0, endA = a.length, endB = b.length;
  while (start < endA && start < endB && left[start] === right[start]) start++;
  while (endA > start && endB > start && left[endA-1] === right[endB-1]) { endA--; endB--; }
  const indices = new Map();
  for (let j=start;j<endB;j++) {
    if (!indices.has(right[j])) indices.set(right[j],[]);
    indices.get(right[j]).push(j);
  }
  // Longest increasing subsequence of matching positions, bounded for highly repetitive data.
  const tails = [];
  let budget = 200000 + a.length + b.length;
  for (let i=start;i<endA;i++) {
    const matches = indices.get(left[i]);
    if (!matches) continue;
    const first = budget >= matches.length ? 0 : matches.length-1;
    budget -= matches.length;
    for (let k=matches.length-1;k>=first;k--) {
      const j = matches[k];
      let lo=0, hi=tails.length;
      while (lo<hi) {
        const mid = (lo+hi)>>>1;
        if (tails[mid].j < j) lo=mid+1;
        else hi=mid;
      }
      tails[lo] = {i,j,prev:tails[lo-1]};
    }
  }
  const pairs = [[endA,endB]];
  for (let node=tails.at(-1);node;node=node.prev) pairs.push([node.i,node.j]);
  return {start,pairs:pairs.reverse()};
}

const kind = v => v === null ? "null" : Array.isArray(v) ? "array" : typeof v;
const display = v => v === undefined ? "" : JSON.stringify(v,null,2);
function compare(left,right,xml) {
  const rows = [];
  function emit(type,path,a,b) {
    rows.push({type,path,before:display(a),after:display(b)});
  }
  function walk(a,b,path) {
    if (a === b) return;
    if (kind(a) !== kind(b)) return emit("tipo",path,a,b);
    if (Array.isArray(a)) {
      const {start,pairs} = anchors(a,b);
      let i=start,j=start;
      for (const [x,y] of pairs) {
        while (i<x && j<y) {
          walk(a[i],b[j],path+"["+j+"]");
          i++; j++;
        }
        while (i<x) { emit("eliminado",path+"["+i+"]",a[i],undefined); i++; }
        while (j<y) { emit("agregado",path+"["+j+"]",undefined,b[j]); j++; }
        i=x+1; j=y+1;
      }
    } else if (kind(a)==="object") {
      if (xml && typeof a.nombre === "string" && Object.hasOwn(a,"contenido") && a.nombre===b.nombre) path += "/" + a.nombre;
      for (const key of new Set([...Object.keys(a),...Object.keys(b)])) {
        const next = path + (/^[\w$]+$/.test(key) ? "."+key : "["+JSON.stringify(key)+"]");
        if (!Object.hasOwn(a,key)) emit("agregado",next,undefined,b[key]);
        else if (!Object.hasOwn(b,key)) emit("eliminado",next,a[key],undefined);
        else walk(a[key],b[key],next);
      }
    } else emit("cambio",path,a,b);
  }
  walk(left,right,"$");
  return rows;
}

self.onmessage = ({data:{values,xml}}) => {
  try {
    const parsed = xml ? values : values.map((text,i) => {
      try {
        return JSON.parse(text,(_,v) => {
          if (typeof v==="number" && (!Number.isFinite(v) || (Number.isInteger(v) && !Number.isSafeInteger(v))))
            throw Error("Número fuera del rango de precisión segura. Usa una cadena para identificadores largos.");
          return v;
        });
      } catch(e) { throw Error((i ? "B" : "A")+" · "+e.message); }
    });
    self.postMessage({rows:compare(parsed[0],parsed[1],xml)});
  } catch(error) { self.postMessage({error:error.message}); }
};
