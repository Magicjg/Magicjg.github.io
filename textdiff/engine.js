"use strict";
// jsdiff 9.0.0. License in vendor/LICENSE.
importScripts("./vendor/diff.min.js");

function split(text, options) {
  if (!text) return [];
  const lines=[];
  text.split("\n").forEach((raw,i)=>{
    if (options.empty && !raw.trim()) return;
    let value=options.spaces ? raw.replace(/[ \t]+/g,"") : raw;
    if (options.lower) value=value.toLowerCase();
    lines.push({raw,number:i+1,value});
  });
  return lines;
}

function compare(values,options) {
  const [a,b]=values.map(v=>split(v,options));
  const chunks=Diff.diffArrays(a.map(l=>l.value),b.map(l=>l.value),{timeout:12000});
  if (!chunks) throw Error("Hay demasiadas diferencias. Compara fragmentos más pequeños.");
  const rows=[];
  let i=0,j=0;
  for (let c=0;c<chunks.length;) {
    const chunk=chunks[c];
    if (!chunk.added && !chunk.removed) {
      i+=chunk.count;
      j+=chunk.count;
      c++;
      continue;
    }
    const left=i, right=j;
    while (c<chunks.length && (chunks[c].added || chunks[c].removed)) {
      const edit=chunks[c++];
      if (edit.removed) i+=edit.count;
      else j+=edit.count;
    }
    for (let k=0;k<Math.max(i-left,j-right);k++) {
      const old=left+k<i?a[left+k]:null;
      const next=right+k<j?b[right+k]:null;
      const type=!old?"agregado":!next?"eliminado":"cambio";
      rows.push({type,a:old?.number??null,b:next?.number??null,before:old?.raw??null,after:next?.raw??null});
    }
  }
  return rows;
}

self.onmessage=({data})=>{
  try {
    if (data.values) {
      self.postMessage({rows:compare(data.values,data.options)});
    } else {
      const highlights=data.batch.map(r=>{
        if (r.type!=="cambio" || r.before.length+r.after.length>8000) return null;
        return Diff.diffChars(r.before,r.after,{timeout:15,maxEditLength:400});
      });
      self.postMessage({highlights,id:data.id});
    }
  } catch(e) { self.postMessage({error:e.message}); }
};
