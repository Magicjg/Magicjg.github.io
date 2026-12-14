// Group nearby pixels before clustering to keep the workload bounded.
export function dominant(data) {
  const bins = new Map();
  for (let i=0;i<data.length;i+=4) {
    const weight = data[i+3]/255;
    if (!weight) continue;
    const key = (data[i]>>4)*256+(data[i+1]>>4)*16+(data[i+2]>>4);
    if (!bins.has(key)) bins.set(key,{value:[0,0,0],count:0});
    const bin = bins.get(key);
    bin.count += weight;
    for (let j=0;j<3;j++) bin.value[j] += data[i+j]*weight;
  }
  const pixels = [...bins.values()].sort((a,b) => b.count-a.count);
  if (!pixels.length) return [];
  for (const p of pixels) p.value = p.value.map(v => v/p.count);
  const centers = [pixels[0].value];
  const distance = (a,b) => (a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;
  while (centers.length<5) {
    let best = 0, next;
    for (const p of pixels) {
      const d = Math.min(...centers.map(c => distance(p.value,c)));
      const score = d*Math.sqrt(p.count);
      if (d>24**2 && score>best) { best = score; next = p.value; }
    }
    if (!next) break;
    centers.push(next);
  }
  let clusters;
  for (let pass=0;pass<10;pass++) {
    clusters = centers.map(() => ({sum:[0,0,0],count:0}));
    for (const p of pixels) {
      let best = Infinity, index = 0;
      centers.forEach((c,i) => {
        const d = distance(p.value,c);
        if (d<best) { best = d; index = i; }
      });
      const group = clusters[index];
      group.count += p.count;
      for (let j=0;j<3;j++) group.sum[j] += p.value[j]*p.count;
    }
    clusters.forEach(({sum,count},i) => {
      if (count) centers[i] = sum.map(v => v/count);
    });
  }
  return clusters.map((c,i) => ({count:c.count,value:centers[i]}))
    .filter(c => c.count).sort((a,b) => b.count-a.count).map(c => c.value);
}
