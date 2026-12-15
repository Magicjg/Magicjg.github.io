import * as ort from "./vendor/ort.wasm.min.mjs";

ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = new URL("./vendor/",import.meta.url).href;
let session;
self.onmessage = async ({data}) => {
  try {
    session ??= await ort.InferenceSession.create(new URL("./vendor/u2netp.onnx",import.meta.url).href,
      {executionProviders:["wasm"]});
    postMessage({step:"Separando el sujeto del fondo…"});
    const n = 320*320, input = new Float32Array(n*3);
    const means = [.485,.456,.406], deviations = [.229,.224,.225];
    for (let c=0;c<3;c++) {
      for (let i=0;i<n;i++) input[c*n+i] = (data[i*4+c]/255-means[c])/deviations[c];
    }
    const output = session.outputNames[0];
    const result = await session.run({[session.inputNames[0]]:new ort.Tensor("float32",input,[1,3,320,320])},[output]);
    const values = result[output].data;
    let low = Infinity, high = -Infinity;
    for (const v of values) { low = Math.min(low,v); high = Math.max(high,v); }
    if (!(high-low>.01)) return postMessage({empty:true});
    const alpha = new Uint8ClampedArray(n);
    for (let i=0;i<n;i++) {
      const x = Math.min(1,Math.max(0,((values[i]-low)/(high-low)-.06)/.88));
      alpha[i] = 255*x*x*(3-2*x);
    }
    postMessage({alpha},[alpha.buffer]);
  } catch (error) {
    console.error(error);
    postMessage({error:true});
  }
};
