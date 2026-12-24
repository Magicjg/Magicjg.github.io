export const $=id=>document.getElementById(id);
export function download(name,content,type) {
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([content],{type}));
  a.download=name;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
export function files(read) {
  $("open").onclick=()=>$("file").click();
  $("file").onchange=()=>{
    if($("file").files.length) read($("file").files[0]);
    $("file").value="";
  };
  document.addEventListener("dragover",e=>{if(e.dataTransfer.types.includes("Files")) e.preventDefault();});
  document.addEventListener("drop",e=>{
    if(!e.dataTransfer.files.length) return;
    e.preventDefault(); read(e.dataTransfer.files[0]);
  });
}
$("theme").onclick=()=>{ $("theme").textContent=document.body.classList.toggle("light")?"☾":"☀"; };
