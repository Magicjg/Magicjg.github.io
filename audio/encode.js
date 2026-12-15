// Encode in blocks so long tracks do not need another full floating-point copy.
let encoder, mp3, clipped = false;
const parts = [];

function header(rate,frames) {
  const bytes = new ArrayBuffer(44), view = new DataView(bytes);
  const text = (at,s) => [...s].forEach((c,i) => view.setUint8(at+i,c.charCodeAt(0)));
  const long = (at,n) => view.setUint32(at,n,true);
  const short = (at,n) => view.setUint16(at,n,true);
  text(0,"RIFF"); long(4,36+frames*4); text(8,"WAVEfmt ");
  long(16,16); short(20,1); short(22,2); long(24,rate);
  long(28,rate*4); short(32,4); short(34,16);
  text(36,"data"); long(40,frames*4);
  return bytes;
}
function pcm(n) {
  if (Math.abs(n)>1) clipped = true;
  return Math.round(Math.max(-1,Math.min(1,n))*(n<0 ? 32768 : 32767));
}
self.onmessage = async ({data}) => {
  try {
    if (data.format) {
      mp3 = data.format==="mp3";
      if (mp3) {
        const {Mp3Encoder} = await import("./vendor/lamejs.js");
        encoder = new Mp3Encoder(2,data.rate,192);
      } else parts.push(header(data.rate,data.frames));
    } else if (data.done) {
      if (mp3) parts.push(encoder.flush());
      postMessage({blob:new Blob(parts,{type:mp3 ? "audio/mpeg" : "audio/wav"}),clipped});
      return;
    } else {
      const {left,right,gain} = data;
      if (mp3) {
        const a = Int16Array.from(left,n=>pcm(n*gain)), b = Int16Array.from(right,n=>pcm(n*gain));
        for (let i=0;i<a.length;i+=1152) {
          const bytes = encoder.encodeBuffer(a.subarray(i,i+1152),b.subarray(i,i+1152));
          if (bytes.length) parts.push(bytes);
        }
      } else {
        const block = new DataView(new ArrayBuffer(left.length*4));
        for (let i=0;i<left.length;i++) {
          block.setInt16(4*i,pcm(left[i]*gain),true);
          block.setInt16(4*i+2,pcm(right[i]*gain),true);
        }
        parts.push(block.buffer);
      }
    }
    postMessage({next:true});
  } catch { postMessage({error:true}); }
};
