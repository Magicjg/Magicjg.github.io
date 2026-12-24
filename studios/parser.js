import {marked} from "./vendor/marked.mjs";
onmessage=({data})=>{
  try { postMessage({tokens:marked.lexer(data,{gfm:true})}); }
  catch { postMessage({error:true}); }
};
