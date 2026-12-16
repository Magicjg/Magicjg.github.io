"use strict";
importScripts("vendor/exceljs.min.js?v=rc1","vendor/papaparse.min.js","../merge/vendor/jszip.min.js");

function scalar(v) {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().replace("T00:00:00.000Z","");
  if (typeof v !== "object") return v;
  if (v.richText) return v.richText.map(part=>part.text).join("");
  if (v.formula || v.sharedFormula) {
    if (v.result == null) throw Error("Una fórmula no tiene resultado guardado. Recalcula y guarda el libro en Excel.");
    return scalar(v.result);
  }
  return v.text ?? v.error ?? "";
}

async function read(file) {
  const bytes=await file.arrayBuffer();
  if (/\.csv$/i.test(file.name)) {
    let text;
    try { text=new TextDecoder("utf-8",{fatal:true}).decode(bytes); }
    catch { text=new TextDecoder("windows-1252").decode(bytes); }
    const parsed=Papa.parse(text,{skipEmptyLines:"greedy",delimitersToGuess:[",",";","\t","|"]});
    const error=parsed.errors.find(e=>e.code!=="UndetectableDelimiter");
    if (error) throw Error(error.message);
    return [{sheet:"CSV",matrix:parsed.data}];
  }
  const book=new ExcelJS.Workbook();
  await book.xlsx.load(bytes);
  return book.worksheets.map(ws=>{
    const matrix=[];
    ws.eachRow(row=>{
      const cells=[];
      row.eachCell((cell,n)=>{ cells[n-1]=scalar(cell.value); });
      if (cells.some(v=>v!=="")) matrix.push(cells);
    });
    return {sheet:ws.name,matrix};
  }).filter(item=>item.matrix.length);
}

async function encode({headers,rows},format) {
  if (format==="csv") {
    const guard=v=>typeof v==="string" && /^[\s]*[=+@\-\t\r\n]/.test(v) ? "'"+v : v;
    return "\ufeff"+Papa.unparse([headers,...rows].map(row=>row.map(guard)));
  }
  if (headers.length>16384 || rows.length>1048575) throw Error("La tabla supera el límite de Excel. Exporta en CSV.");
  const book=new ExcelJS.Workbook();
  const ws=book.addWorksheet("Master",{views:[{state:"frozen",ySplit:1}]});
  ws.addRow(headers);
  ws.addRows(rows);
  ws.getRow(1).font={bold:true,color:{argb:"FFFFFFFF"}};
  ws.getRow(1).fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF145448"}};
  ws.columns.forEach((column,i)=>column.width=Math.min(55,Math.max(14,headers[i].length+4)));
  return book.xlsx.writeBuffer();
}

self.onmessage=async ({data})=>{
  try {
    if (data.files) {
      const sheets=[], errors=[];
      for (const file of data.files) {
        try {
          const entries=await read(file);
          if (!entries.length || !entries[0].matrix.length) throw Error("Archivo vacío.");
          for (const entry of entries) sheets.push({...entry,file:file.name});
        } catch (e) { errors.push(file.name+" · "+e.message); }
      }
      postMessage({sheets,errors});
    } else {
      const {parts,format}=data;
      if (parts.length===1) return postMessage({blob:new Blob([await encode(parts[0],format)]),ext:format});
      const zip=new JSZip();
      for (const part of parts) zip.file(part.name+"."+format,await encode(part,format));
      postMessage({blob:await zip.generateAsync({type:"blob"}),ext:"zip"});
    }
  } catch (e) { postMessage({error:e.message}); }
};
