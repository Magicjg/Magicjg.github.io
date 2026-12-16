// Some browsers encode an opaque canvas as RGBA. Apple icons need RGB PNG.
function pngChunk(type, bytes) {
  const chunk = new Uint8Array(bytes.length + 12);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, bytes.length);
  chunk.set(new TextEncoder().encode(type), 4);
  chunk.set(bytes, 8);
  let crc = 0xffffffff;
  for (let i = 4; i < chunk.length - 4; i++) {
    crc ^= chunk[i];
    for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  view.setUint32(chunk.length - 4, ~crc);
  return chunk;
}

async function applePng(canvas) {
  const n = canvas.width;
  const rgba = canvas.getContext("2d").getImageData(0, 0, n, n).data;
  const rows = new Uint8Array(n * (3 * n + 1));
  let source = 0, dest = 0;
  for (let y = 0; y < n; y++) {
    dest++; // PNG filter 0
    for (let x = 0; x < n; x++) {
      rows[dest++] = rgba[source++];
      rows[dest++] = rgba[source++];
      rows[dest++] = rgba[source++];
      source++;
    }
  }
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, n);
  view.setUint32(4, n);
  header.set([8, 2], 8);
  const compressed = new Blob([rows]).stream().pipeThrough(new CompressionStream("deflate"));
  const pixels = new Uint8Array(await new Response(compressed).arrayBuffer());
  return new Blob([
    new Uint8Array([137,80,78,71,13,10,26,10]),
    pngChunk("IHDR", header), pngChunk("IDAT", pixels), pngChunk("IEND", new Uint8Array())
  ], {type:"image/png"});
}

// ICO uses little-endian directory entries followed by individual PNG images.
async function windows(png,sizes) {
  const entries = await Promise.all(sizes.map(n=>png(n)));
  const header = new DataView(new ArrayBuffer(6+16*sizes.length));
  header.setUint16(2,1,true);
  header.setUint16(4,sizes.length,true);
  let offset = header.byteLength;
  entries.forEach((image,i)=>{
    const p = 6+i*16;
    header.setUint8(p,sizes[i]%256);
    header.setUint8(p+1,sizes[i]%256);
    header.setUint16(p+4,1,true);
    header.setUint16(p+6,32,true);
    header.setUint32(p+8,image.size,true);
    header.setUint32(p+12,offset,true);
    offset += image.size;
  });
  return new Blob([header,...entries],{type:"image/x-icon"});
}

// ICNS chunk lengths include the eight-byte header and use big-endian order.
async function mac(png) {
  const sizes = {icp4:16,icp5:32,icp6:64,ic07:128,ic08:256,ic09:512,ic10:1024,ic11:32,ic12:64,ic13:256,ic14:512};
  function chunk(type,data) {
    const length = new DataView(new ArrayBuffer(4));
    length.setUint32(0,data.size+8);
    return new Blob([type,length,data]);
  }
  const parts = [];
  for (const [type,n] of Object.entries(sizes)) parts.push(chunk(type,await png(n)));
  return chunk("icns",new Blob(parts));
}

export async function build(format,size,render) {
  const cache = new Map();
  function png(n,opaque=false) {
    const key = n+"-"+opaque;
    if (!cache.has(key)) cache.set(key,new Promise((resolve,reject)=>{
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = n;
      render(canvas,opaque);
      if (opaque) return resolve(applePng(canvas));
      canvas.toBlob(blob=>blob ? resolve(blob) : reject(Error("PNG")));
    }));
    return cache.get(key);
  }
  const ico = () => windows(png,[16,24,32,48,64,128,256]);
  if (format==="ico") return ico();
  if (format==="icns") return mac(png);
  if (format==="png") return png(size);
  const zip = new JSZip();
  if (format==="all" || format==="web") {
    const web = zip.folder("web");
    web.file("favicon.ico",await windows(png,[16,32,48]));
    for (const n of [16,32,48,192,512]) web.file("icon-"+n+".png",await png(n));
    web.file("apple-touch-icon.png",await png(180,true));
    web.file("site.webmanifest",JSON.stringify({icons:[192,512].map(n=>({
      src:"icon-"+n+".png",sizes:n+"x"+n,type:"image/png"
    }))},null,2));
    web.file("head.txt",[
      '<link rel="icon" href="./favicon.ico" sizes="16x16 32x32 48x48">',
      '<link rel="icon" href="./icon-32.png" sizes="32x32" type="image/png">',
      '<link rel="apple-touch-icon" href="./apple-touch-icon.png">',
      '<link rel="manifest" href="./site.webmanifest">'
    ].join("\n"));
  }
  if (format==="all" || format==="desktop") {
    zip.file("desktop/Windows.ico",await ico());
    zip.file("desktop/macOS.icns",await mac(png));
    for (const n of [16,24,32,48,64,128,256,512,1024]) zip.file("desktop/png/icon-"+n+".png",await png(n));
  }
  if (format==="all" || format==="mobile") {
    const densities = {mdpi:48,hdpi:72,xhdpi:96,xxhdpi:144,xxxhdpi:192};
    for (const [density,n] of Object.entries(densities))
      zip.file("android/res/mipmap-"+density+"/ic_launcher.png",await png(n));
    zip.file("android/play-store.png",await png(512));
    const ios = zip.folder("ios/AppIcon.appiconset");
    ios.file("AppIcon.png",await png(1024,true));
    ios.file("Contents.json",JSON.stringify({
      images:[{filename:"AppIcon.png",idiom:"universal",platform:"ios",size:"1024x1024"}],
      info:{author:"xcode",version:1}
    },null,2));
  }
  return zip.generateAsync({type:"blob"});
}
