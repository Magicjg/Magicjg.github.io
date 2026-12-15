importScripts("../merge/vendor/jszip.min.js");

let archive;
const limit = 200000000;
const crcTable = Uint32Array.from({length:256}, (_,n) => {
  for (let i=0;i<8;i++) n = n&1 ? (n>>>1)^0xedb88320 : n>>>1;
  return n;
});

function extract(entry) {
  if (entry._data instanceof Promise) return entry.async("blob");
  // Check the actual decoded length and checksum before offering any file.
  return new Promise((resolve,reject) => {
    const chunks = [];
    let size = 0, crc = -1;
    const stream = entry.internalStream("uint8array");
    stream.on("data",chunk => {
      size += chunk.length;
      if (size>entry._data.uncompressedSize || size>limit) {
        stream.pause();
        reject(Error("Tamaño incorrecto."));
        return;
      }
      for (const b of chunk) crc = (crc>>>8)^crcTable[(crc^b)&255];
      chunks.push(chunk);
    }).on("error",reject).on("end",() => {
      if (size!==entry._data.uncompressedSize || (crc^-1)!==entry._data.crc32) reject(Error("Archivo dañado."));
      else resolve(new Blob(chunks));
    }).resume();
  });
}

onmessage = async ({data}) => {
  try {
    if (data.action==="pack") {
      const zip = new JSZip();
      for (const {path,file} of data.entries) zip.file(path,file,{date:new Date(file.lastModified)});
      let last = -1;
      const blob = await zip.generateAsync({
        type:"blob",compression:data.level ? "DEFLATE" : "STORE",
        compressionOptions:{level:data.level}
      },({percent}) => {
        if (Math.floor(percent)!==last) postMessage({progress:last=Math.floor(percent)});
      });
      postMessage({blob});
    } else if (data.action==="open") {
      const zip = await JSZip.loadAsync(data.file);
      const entries = [];
      let total = 0;
      for (const entry of Object.values(zip.files)) {
        if (entry.dir) continue;
        const path = entry.name, size = entry._data instanceof Promise ? 0 : entry._data.uncompressedSize;
        if (path!==entry.unsafeOriginalName || path.includes("\\") || path.includes(":") ||
            path.split("/").some(part => !part || part==="." || part==="..") || /[\x00-\x1f]/.test(path))
          return postMessage({error:"El ZIP contiene rutas no válidas."});
        total += size;
        if (!Number.isSafeInteger(size) || size<0 || total>limit || entries.length>=2000)
          return postMessage({error:"El contenido supera los 200 MB o los 2,000 archivos."});
        entries.push({path,size});
      }
      archive = zip;
      postMessage({entries});
    } else {
      postMessage({blob:await extract(archive.file(data.path))});
    }
  } catch {
    postMessage({error:data.action==="pack" ? "No se pudo crear el ZIP. Prueba con menos archivos." :
      "No se pudo leer el archivo. Comprueba que sea un ZIP válido, sin contraseña y sin daños."});
  }
};
